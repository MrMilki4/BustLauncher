import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import AdmZip from 'adm-zip';
import { downloadFile, fetchJson, mapLimit } from './http';

export interface JavaInfo {
  path: string;
  major: number;
  version: string;
}

export type JavaProgress = (phase: 'detect' | 'download' | 'extract', percent: number, task: string) => void;

const JAVA_EXE = process.platform === 'win32' ? 'java.exe' : 'java';

/** Parse the output of `java -version` into a major version number. */
export function parseJavaVersion(output: string): { major: number; version: string } | null {
  const m = output.match(/version "([^"]+)"/);
  if (!m) return null;
  const version = m[1];
  const parts = version.split(/[._\-+]/);
  let major = parseInt(parts[0], 10);
  if (major === 1 && parts.length > 1) major = parseInt(parts[1], 10);
  if (!Number.isFinite(major)) return null;
  return { major, version };
}

export function runJavaVersion(javaPath: string, timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(javaPath, ['-version'], { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      const out = `${stderr || ''}\n${stdout || ''}`;
      if (out.includes('version')) resolve(out);
      else reject(err || new Error(`No version output from ${javaPath}`));
    });
  });
}

function candidateJavaDirs(): string[] {
  const dirs: string[] = [];
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const javaHome = process.env.JAVA_HOME;
  if (javaHome) dirs.push(javaHome);

  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const vendors = [
      'Java',
      'Eclipse Adoptium',
      'Eclipse Foundation',
      'Temurin',
      'Microsoft',
      'Zulu',
      'Amazon Corretto',
      'BellSoft',
      'Semeru',
      'SapMachine',
      'AdoptOpenJDK',
    ];
    for (const base of [pf, pf86]) {
      for (const vendor of vendors) dirs.push(path.join(base, vendor));
    }
    dirs.push(path.join(local, 'Programs', 'Eclipse Adoptium'));
    // Scoop / chocolatey style locations
    dirs.push(path.join(home, 'scoop', 'apps'));
    // PATH entries
    for (const p of (process.env.PATH || '').split(path.delimiter)) {
      if (p && /java|jdk|jre|temurin|zulu|corretto/i.test(p)) dirs.push(p);
    }
  } else if (process.platform === 'darwin') {
    dirs.push('/Library/Java/JavaVirtualMachines');
    dirs.push('/System/Library/Java/JavaVirtualMachines');
    dirs.push(path.join(home, 'Library', 'Java', 'JavaVirtualMachines'));
    dirs.push('/opt/homebrew/opt');
    dirs.push('/usr/local/opt');
  } else {
    dirs.push('/usr/lib/jvm');
    dirs.push('/usr/java');
    dirs.push('/opt/java');
    dirs.push('/opt');
    dirs.push(path.join(home, '.jdks'));
    dirs.push(path.join(home, '.sdkman', 'candidates', 'java'));
  }
  return dirs;
}

function findJavaExecutables(): string[] {
  const found = new Set<string>();
  const addIfFile = (p: string) => {
    try {
      if (fs.existsSync(p) && fs.statSync(p).isFile()) found.add(p);
    } catch { /* ignore */ }
  };

  for (const dir of candidateJavaDirs()) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    // dir itself may be a JAVA_HOME or a bin dir
    addIfFile(path.join(dir, 'bin', JAVA_EXE));
    addIfFile(path.join(dir, JAVA_EXE));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const sub = path.join(dir, entry.name);
      addIfFile(path.join(sub, 'bin', JAVA_EXE));
      addIfFile(path.join(sub, 'Contents', 'Home', 'bin', JAVA_EXE));
      // one more level for nested layouts (e.g. scoop/apps/java/current)
      try {
        for (const inner of fs.readdirSync(sub, { withFileTypes: true })) {
          if (inner.isDirectory()) addIfFile(path.join(sub, inner.name, 'bin', JAVA_EXE));
        }
      } catch { /* ignore */ }
    }
  }

  // `where java` / `which java` as a last resort
  return [...found];
}

/** Detect installed Java runtimes. */
export async function detectJavas(runtimeDir?: string): Promise<JavaInfo[]> {
  const candidates = findJavaExecutables();
  if (runtimeDir && fs.existsSync(runtimeDir)) {
    for (const entry of fs.readdirSync(runtimeDir, { withFileTypes: true })) {
      if (entry.isDirectory()) candidates.push(path.join(runtimeDir, entry.name, 'bin', JAVA_EXE));
    }
  }
  const unique = [...new Set(candidates.map((c) => path.resolve(c)))];
  const results: JavaInfo[] = [];
  await mapLimit(unique, 4, async (javaPath) => {
    try {
      const out = await runJavaVersion(javaPath);
      const parsed = parseJavaVersion(out);
      if (parsed) results.push({ path: javaPath, ...parsed });
    } catch {
      // not a working java — skip
    }
  });
  // Prefer shorter paths (real installs over shims), stable order
  results.sort((a, b) => a.major - b.major || a.path.length - b.path.length);
  return results;
}

/** Pick the best installed Java for a required major version. */
export function selectJava(javas: JavaInfo[], requiredMajor: number): JavaInfo | null {
  const exact = javas.filter((j) => j.major === requiredMajor);
  if (exact.length > 0) return exact[0];
  const newer = javas.filter((j) => j.major > requiredMajor).sort((a, b) => a.major - b.major);
  // Modern Minecraft (17+) generally runs on newer JVMs; old versions are picky,
  // so for Java 8 era we only accept up to 17 as a fallback.
  if (newer.length > 0 && (requiredMajor >= 17 || newer[0].major <= 17)) return newer[0];
  return null;
}

function findJavaInDir(dir: string): string | null {
  const direct = path.join(dir, 'bin', JAVA_EXE);
  if (fs.existsSync(direct)) return direct;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const nested = path.join(dir, entry.name, 'bin', JAVA_EXE);
      if (fs.existsSync(nested)) return nested;
      const mac = path.join(dir, entry.name, 'Contents', 'Home', 'bin', JAVA_EXE);
      if (fs.existsSync(mac)) return mac;
    }
  } catch { /* ignore */ }
  return null;
}

/** Download a Temurin JRE from Adoptium and extract it into <gameDir>/runtime. */
export async function downloadJava(
  gameDir: string,
  cacheDir: string,
  major: number,
  onProgress?: JavaProgress
): Promise<JavaInfo> {
  const osName = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  const apiUrl = (imageType: string) =>
    `https://api.adoptium.net/v3/assets/latest/${major}/hotspot?architecture=${arch}&image_type=${imageType}&os=${osName}&vendor=eclipse`;

  onProgress?.('detect', 0, `Looking for Java ${major} (Adoptium)`);
  let list = await fetchJson<any[]>(apiUrl('jre'));
  if (!Array.isArray(list) || list.length === 0) list = await fetchJson<any[]>(apiUrl('jdk'));
  const pkg = list?.[0]?.binary?.package;
  if (!pkg?.link) throw new Error(`No Java ${major} build available for ${osName}/${arch}.`);

  const zipDest = path.join(cacheDir, `jre-${major}.zip`);
  onProgress?.('download', 0, pkg.name);
  await downloadFile(pkg.link, zipDest, {
    size: pkg.size,
    onProgress: (r, t) => onProgress?.('download', t ? (r / t) * 100 : 0, pkg.name),
  });

  onProgress?.('extract', 0, 'Extracting Java runtime');
  const target = path.join(gameDir, 'runtime', `jre-${major}`);
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  new AdmZip(zipDest).extractAllTo(target, true);
  fs.rmSync(zipDest, { force: true });

  const javaPath = findJavaInDir(target);
  if (!javaPath) throw new Error('Extracted Java runtime has no java executable.');
  const out = await runJavaVersion(javaPath);
  const parsed = parseJavaVersion(out);
  if (!parsed) throw new Error('Downloaded Java failed to report its version.');
  onProgress?.('extract', 100, `Java ${parsed.version} ready`);
  return { path: javaPath, ...parsed };
}

/**
 * Ensure a suitable Java exists: user override > installed match > auto-download.
 */
export async function ensureJava(opts: {
  gameDir: string;
  cacheDir: string;
  requiredMajor: number;
  preferredPath?: string;
  onProgress?: JavaProgress;
}): Promise<JavaInfo> {
  const { gameDir, cacheDir, requiredMajor, preferredPath, onProgress } = opts;
  if (preferredPath && fs.existsSync(preferredPath)) {
    const out = await runJavaVersion(preferredPath);
    const parsed = parseJavaVersion(out);
    if (parsed) return { path: preferredPath, ...parsed };
    throw new Error(`Configured Java path does not work: ${preferredPath}`);
  }
  onProgress?.('detect', 0, 'Detecting installed Java');
  const javas = await detectJavas(path.join(gameDir, 'runtime'));
  const selected = selectJava(javas, requiredMajor);
  if (selected) return selected;
  try {
    return await downloadJava(gameDir, cacheDir, requiredMajor, onProgress);
  } catch (err) {
    // Adoptium does not keep Java 16 binaries in latest anymore; Java 17 runs Java-16 targets (MC 1.17).
    if (requiredMajor === 16) return downloadJava(gameDir, cacheDir, 17, onProgress);
    throw err;
  }
}