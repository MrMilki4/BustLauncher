import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import AdmZip from 'adm-zip';
import { downloadFile, fileMatches, mapLimit } from './http';
import { getVersionJson, VersionJson, VersionLibrary } from './manifest';

export type InstallPhase = 'version' | 'client' | 'libraries' | 'natives' | 'assets' | 'logging' | 'done';

export interface InstallProgress {
  version: string;
  phase: InstallPhase;
  task: string;
  /** Overall progress 0..100 */
  percent: number;
}

export const OS_NAME = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux';
export const OS_ARCH = process.arch === 'ia32' ? 'x86' : process.arch === 'arm64' ? 'arm64' : 'x64';

const INSTALL_FEATURES: Record<string, boolean> = {
  is_demo_user: false,
  has_custom_resolution: true,
  has_quick_plays_support: false,
  is_quick_play_singleplayer: false,
  is_quick_play_multiplayer: false,
  is_quick_play_realms: false,
};

/** Evaluate Mojang argument/library rules (os + features). */
export function ruleAllows(rules: any[] | undefined, features: Record<string, boolean> = INSTALL_FEATURES): boolean {
  if (!rules || rules.length === 0) return true;
  let allowed = false;
  for (const rule of rules) {
    let applies = true;
    if (rule.os) {
      if (rule.os.name && rule.os.name !== OS_NAME) applies = false;
      if (rule.os.arch && rule.os.arch !== OS_ARCH) applies = false;
      if (rule.os.version) {
        try {
          applies = applies && new RegExp(rule.os.version).test(os.release());
        } catch {
          applies = false;
        }
      }
    }
    if (rule.features) {
      for (const [key, value] of Object.entries(rule.features)) {
        if (features[key] !== value) {
          applies = false;
          break;
        }
      }
    }
    if (applies) allowed = rule.action === 'allow';
  }
  return allowed;
}

export function mavenPath(name: string): string {
  const parts = name.split(':');
  const [group, artifact, version, classifier] = parts;
  const dir = group.replace(/\./g, '/');
  const file = `${artifact}-${version}${classifier ? '-' + classifier : ''}.jar`;
  return `${dir}/${artifact}/${version}/${file}`;
}

export interface LibraryPlan {
  artifact?: { path: string; url: string; sha1?: string; size?: number };
  native?: { path: string; url: string; sha1?: string; size?: number };
}

/** Decide which artifact / native classifier of a library applies to this OS. */
export function planLibrary(lib: VersionLibrary): LibraryPlan | null {
  if (!ruleAllows(lib.rules)) return null;
  const plan: LibraryPlan = {};
  const downloads = lib.downloads;
  if (downloads?.artifact && downloads.artifact.path) {
    plan.artifact = downloads.artifact;
  } else if (lib.name) {
    const rel = mavenPath(lib.name);
    const base = (lib.url || 'https://libraries.minecraft.net/').replace(/\/$/, '');
    plan.artifact = { path: rel, url: `${base}/${rel}` };
  }

  const classifiers = downloads?.classifiers;
  if (classifiers) {
    let key: string | undefined;
    if (lib.natives && lib.natives[OS_NAME]) {
      key = lib.natives[OS_NAME].replace('${arch}', OS_ARCH === 'x86' ? '32' : '64');
    }
    const candidate =
      (key && classifiers[key]) ||
      classifiers[`natives-${OS_NAME}`] ||
      classifiers[`natives-${OS_NAME}-${OS_ARCH}`];
    if (candidate && candidate.path) plan.native = candidate;
  }

  if (!plan.artifact && !plan.native) return null;
  return plan;
}

export function isVersionInstalled(gameDir: string, id: string): boolean {
  return (
    fs.existsSync(path.join(gameDir, 'versions', id, `${id}.json`)) &&
    fs.existsSync(path.join(gameDir, 'versions', id, `${id}.jar`))
  );
}

export function getInstalledVersions(gameDir: string): string[] {
  const dir = path.join(gameDir, 'versions');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && isVersionInstalled(gameDir, e.name))
    .map((e) => e.name);
}

export function uninstallVersion(gameDir: string, id: string): void {
  fs.rmSync(path.join(gameDir, 'versions', id), { recursive: true, force: true });
  fs.rmSync(path.join(gameDir, 'natives', id), { recursive: true, force: true });
}

interface AssetObject {
  hash: string;
  size: number;
}

/** Throttled progress emitter so we do not flood IPC. */
function makeEmitter(version: string, onProgress: (p: InstallProgress) => void) {
  let last = 0;
  let lastPhase: InstallPhase | '' = '';
  return (phase: InstallPhase, task: string, percent: number, force = false) => {
    const now = Date.now();
    if (!force && phase === lastPhase && now - last < 100 && percent < 100) return;
    last = now;
    lastPhase = phase;
    onProgress({ version, phase, task, percent: Math.min(100, Math.max(0, Math.round(percent))) });
  };
}

/**
 * Install a vanilla version: client jar, libraries, natives, assets and logging config.
 * Files already present with matching size/sha1 are skipped, so re-installs are cheap.
 */
export async function installVersion(
  gameDir: string,
  versionId: string,
  onProgress: (p: InstallProgress) => void
): Promise<void> {
  const emit = makeEmitter(versionId, onProgress);

  emit('version', 'Fetching version metadata', 0, true);
  const json: VersionJson = await getVersionJson(versionId, gameDir);
  emit('version', 'Version metadata ready', 2, true);

  // --- Client jar (2% -> 18%) ---
  const client = json.downloads.client;
  const clientDest = path.join(gameDir, 'versions', versionId, `${versionId}.jar`);
  emit('client', 'Downloading client', 2, true);
  await downloadFile(client.url, clientDest, {
    sha1: client.sha1,
    size: client.size,
    onProgress: (r, t) => emit('client', 'Downloading client', 2 + (t ? (r / t) * 16 : 8)),
  });
  emit('client', 'Client ready', 18, true);

  // --- Libraries (18% -> 38%) ---
  const plans: LibraryPlan[] = [];
  for (const lib of json.libraries || []) {
    const plan = planLibrary(lib);
    if (plan) plans.push(plan);
  }
  const artifacts = plans.filter((p) => p.artifact).map((p) => p.artifact!);
  const seen = new Set<string>();
  const uniqueArtifacts = artifacts.filter((a) => (seen.has(a.path) ? false : (seen.add(a.path), true)));
  let libDone = 0;
  emit('libraries', `Downloading libraries (0/${uniqueArtifacts.length})`, 18, true);
  await mapLimit(uniqueArtifacts, 8, async (artifact) => {
    const dest = path.join(gameDir, 'libraries', artifact.path);
    await downloadFile(artifact.url, dest, { sha1: artifact.sha1, size: artifact.size });
    libDone++;
    emit('libraries', `Downloading libraries (${libDone}/${uniqueArtifacts.length})`, 18 + (libDone / Math.max(1, uniqueArtifacts.length)) * 20);
  });
  emit('libraries', 'Libraries ready', 38, true);

  // --- Natives (38% -> 42%) ---
  const nativesDir = path.join(gameDir, 'natives', versionId);
  fs.rmSync(nativesDir, { recursive: true, force: true });
  fs.mkdirSync(nativesDir, { recursive: true });
  const natives = plans.filter((p) => p.native).map((p) => p.native!);
  let nativeDone = 0;
  for (const native of natives) {
    const dest = path.join(gameDir, 'libraries', native.path);
    await downloadFile(native.url, dest, { sha1: native.sha1, size: native.size });
    const zip = new AdmZip(dest);
    for (const entry of zip.getEntries()) {
      if (entry.isDirectory) continue;
      const name = entry.entryName;
      if (name.startsWith('META-INF/') || name.startsWith('META-INF\\')) continue;
      const target = path.join(nativesDir, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, entry.getData());
    }
    nativeDone++;
    emit('natives', `Extracting natives (${nativeDone}/${natives.length})`, 38 + (nativeDone / Math.max(1, natives.length)) * 4);
  }
  emit('natives', 'Natives ready', 42, true);

  // --- Assets (42% -> 97%) ---
  const assetIndex = json.assetIndex;
  const indexDest = path.join(gameDir, 'assets', 'indexes', `${assetIndex.id}.json`);
  await downloadFile(assetIndex.url, indexDest, { sha1: assetIndex.sha1, size: assetIndex.size });
  const index = JSON.parse(fs.readFileSync(indexDest, 'utf-8')) as { objects: Record<string, AssetObject> };
  const objects = Object.values(index.objects);
  const totalBytes = objects.reduce((sum, o) => sum + o.size, 0);
  let completedBytes = 0;
  let doneCount = 0;
  const missing: AssetObject[] = [];
  for (const obj of objects) {
    const dest = path.join(gameDir, 'assets', 'objects', obj.hash.slice(0, 2), obj.hash);
    if (fileMatches(dest, { size: obj.size })) {
      completedBytes += obj.size;
      doneCount++;
    } else {
      missing.push(obj);
    }
  }
  emit('assets', `Downloading assets (${doneCount}/${objects.length})`, 42 + (totalBytes ? (completedBytes / totalBytes) * 55 : 0), true);
  await mapLimit(missing, 16, async (obj) => {
    const dest = path.join(gameDir, 'assets', 'objects', obj.hash.slice(0, 2), obj.hash);
    await downloadFile(`https://resources.download.minecraft.net/${obj.hash.slice(0, 2)}/${obj.hash}`, dest, {
      size: obj.size,
      onProgress: (r) => {
        // count partial bytes of in-flight files for smooth progress
        emit('assets', `Downloading assets (${doneCount}/${objects.length})`, 42 + (totalBytes ? ((completedBytes + r) / totalBytes) * 55 : 0));
      },
    });
    completedBytes += obj.size;
    doneCount++;
    emit('assets', `Downloading assets (${doneCount}/${objects.length})`, 42 + (totalBytes ? (completedBytes / totalBytes) * 55 : 0));
  });
  emit('assets', 'Assets ready', 97, true);

  // --- Logging config (97% -> 100%) ---
  const logging = json.logging?.client;
  if (logging?.file) {
    const dest = path.join(gameDir, 'assets', 'log_configs', logging.file.id);
    await downloadFile(logging.file.url, dest, { sha1: logging.file.sha1, size: logging.file.size });
  }
  emit('done', 'Installed', 100, true);
}

/** Resolve the logging config argument (with ${path} substituted), if present. */
export function loggingArgument(json: VersionJson, gameDir: string): string | null {
  const logging = json.logging?.client;
  if (!logging?.file) return null;
  const file = path.join(gameDir, 'assets', 'log_configs', logging.file.id);
  if (!fs.existsSync(file)) return null;
  return logging.argument.replace('${path}', file);
}