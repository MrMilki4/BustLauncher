"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OS_ARCH = exports.OS_NAME = void 0;
exports.ruleAllows = ruleAllows;
exports.mavenPath = mavenPath;
exports.planLibrary = planLibrary;
exports.isVersionInstalled = isVersionInstalled;
exports.getInstalledVersions = getInstalledVersions;
exports.uninstallVersion = uninstallVersion;
exports.installVersion = installVersion;
exports.installQuiltVersion = installQuiltVersion;
exports.isQuiltVersionId = isQuiltVersionId;
exports.getQuiltMinecraftVersion = getQuiltMinecraftVersion;
exports.verifyQuiltInstallation = verifyQuiltInstallation;
exports.loggingArgument = loggingArgument;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const adm_zip_1 = __importDefault(require("adm-zip"));
const http_1 = require("./http");
const manifest_1 = require("./manifest");
const java_1 = require("./java");
const child_process_1 = require("child_process");
exports.OS_NAME = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux';
exports.OS_ARCH = process.arch === 'ia32' ? 'x86' : process.arch === 'arm64' ? 'arm64' : 'x64';
const INSTALL_FEATURES = {
    is_demo_user: false,
    has_custom_resolution: true,
    has_quick_plays_support: false,
    is_quick_play_singleplayer: false,
    is_quick_play_multiplayer: false,
    is_quick_play_realms: false,
};
/** Evaluate Mojang argument/library rules (os + features). */
function ruleAllows(rules, features = INSTALL_FEATURES) {
    if (!rules || rules.length === 0)
        return true;
    let allowed = false;
    for (const rule of rules) {
        let applies = true;
        if (rule.os) {
            if (rule.os.name && rule.os.name !== exports.OS_NAME)
                applies = false;
            if (rule.os.arch && rule.os.arch !== exports.OS_ARCH)
                applies = false;
            if (rule.os.version) {
                try {
                    applies = applies && new RegExp(rule.os.version).test(os.release());
                }
                catch {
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
        if (applies)
            allowed = rule.action === 'allow';
    }
    return allowed;
}
function mavenPath(name) {
    const parts = name.split(':');
    const [group, artifact, version, classifier] = parts;
    const dir = group.replace(/\./g, '/');
    const file = `${artifact}-${version}${classifier ? '-' + classifier : ''}.jar`;
    return `${dir}/${artifact}/${version}/${file}`;
}
/** Decide which artifact / native classifier of a library applies to this OS. */
function planLibrary(lib) {
    if (!ruleAllows(lib.rules))
        return null;
    const plan = {};
    const downloads = lib.downloads;
    if (downloads?.artifact && downloads.artifact.path) {
        plan.artifact = downloads.artifact;
    }
    else if (lib.name) {
        const rel = mavenPath(lib.name);
        const base = (lib.url || 'https://libraries.minecraft.net/').replace(/\/$/, '');
        plan.artifact = { path: rel, url: `${base}/${rel}` };
    }
    const classifiers = downloads?.classifiers;
    if (classifiers) {
        let key;
        if (lib.natives && lib.natives[exports.OS_NAME]) {
            key = lib.natives[exports.OS_NAME].replace('${arch}', exports.OS_ARCH === 'x86' ? '32' : '64');
        }
        const candidate = (key && classifiers[key]) ||
            classifiers[`natives-${exports.OS_NAME}`] ||
            classifiers[`natives-${exports.OS_NAME}-${exports.OS_ARCH}`];
        if (candidate && candidate.path)
            plan.native = candidate;
    }
    if (!plan.artifact && !plan.native)
        return null;
    return plan;
}
function isVersionInstalled(gameDir, id) {
    const versionDir = path.join(gameDir, 'versions', id);
    const jsonPath = path.join(versionDir, `${id}.json`);
    const jarPath = path.join(versionDir, `${id}.jar`);
    if (!fs.existsSync(jsonPath) || !fs.existsSync(jarPath))
        return false;
    try {
        if (fs.statSync(jarPath).size === 0)
            return false;
        const json = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
        if (isQuiltVersionId(id) || String(json.mainClass || '').includes('quilt')) {
            return verifyQuiltInstallation(gameDir, id).ok;
        }
        return true;
    }
    catch {
        return false;
    }
}
function getInstalledVersions(gameDir) {
    const dir = path.join(gameDir, 'versions');
    if (!fs.existsSync(dir))
        return [];
    return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && isVersionInstalled(gameDir, e.name))
        .map((e) => e.name);
}
function uninstallVersion(gameDir, id) {
    fs.rmSync(path.join(gameDir, 'versions', id), { recursive: true, force: true });
    fs.rmSync(path.join(gameDir, 'natives', id), { recursive: true, force: true });
}
/** Throttled progress emitter so we do not flood IPC. */
function makeEmitter(version, onProgress) {
    let last = 0;
    let lastPhase = '';
    return (phase, task, percent, force = false) => {
        const now = Date.now();
        if (!force && phase === lastPhase && now - last < 100 && percent < 100)
            return;
        last = now;
        lastPhase = phase;
        onProgress({ version, phase, task, percent: Math.min(100, Math.max(0, Math.round(percent))) });
    };
}
/**
 * Install a vanilla version: client jar, libraries, natives, assets and logging config.
 * Files already present with matching size/sha1 are skipped, so re-installs are cheap.
 */
async function installVersion(gameDir, versionId, onProgress) {
    const emit = makeEmitter(versionId, onProgress);
    emit('version', 'Fetching version metadata', 0, true);
    const json = await (0, manifest_1.getVersionJson)(versionId, gameDir);
    emit('version', 'Version metadata ready', 2, true);
    // --- Client jar (2% -> 18%) ---
    const client = json.downloads.client;
    const clientDest = path.join(gameDir, 'versions', versionId, `${versionId}.jar`);
    emit('client', 'Downloading client', 2, true);
    await (0, http_1.downloadFile)(client.url, clientDest, {
        sha1: client.sha1,
        size: client.size,
        onProgress: (r, t) => emit('client', 'Downloading client', 2 + (t ? (r / t) * 16 : 8)),
    });
    emit('client', 'Client ready', 18, true);
    // --- Libraries (18% -> 38%) ---
    const plans = [];
    for (const lib of json.libraries || []) {
        const plan = planLibrary(lib);
        if (plan)
            plans.push(plan);
    }
    const artifacts = plans.filter((p) => p.artifact).map((p) => p.artifact);
    const seen = new Set();
    const uniqueArtifacts = artifacts.filter((a) => (seen.has(a.path) ? false : (seen.add(a.path), true)));
    let libDone = 0;
    emit('libraries', `Downloading libraries (0/${uniqueArtifacts.length})`, 18, true);
    await (0, http_1.mapLimit)(uniqueArtifacts, 8, async (artifact) => {
        const dest = path.join(gameDir, 'libraries', artifact.path);
        await (0, http_1.downloadFile)(artifact.url, dest, { sha1: artifact.sha1, size: artifact.size });
        libDone++;
        emit('libraries', `Downloading libraries (${libDone}/${uniqueArtifacts.length})`, 18 + (libDone / Math.max(1, uniqueArtifacts.length)) * 20);
    });
    emit('libraries', 'Libraries ready', 38, true);
    // --- Natives (38% -> 42%) ---
    const nativesDir = path.join(gameDir, 'natives', versionId);
    fs.rmSync(nativesDir, { recursive: true, force: true });
    fs.mkdirSync(nativesDir, { recursive: true });
    const natives = plans.filter((p) => p.native).map((p) => p.native);
    let nativeDone = 0;
    for (const native of natives) {
        const dest = path.join(gameDir, 'libraries', native.path);
        await (0, http_1.downloadFile)(native.url, dest, { sha1: native.sha1, size: native.size });
        const zip = new adm_zip_1.default(dest);
        for (const entry of zip.getEntries()) {
            if (entry.isDirectory)
                continue;
            const name = entry.entryName;
            if (name.startsWith('META-INF/') || name.startsWith('META-INF\\'))
                continue;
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
    await (0, http_1.downloadFile)(assetIndex.url, indexDest, { sha1: assetIndex.sha1, size: assetIndex.size });
    const index = JSON.parse(fs.readFileSync(indexDest, 'utf-8'));
    const objects = Object.values(index.objects);
    const totalBytes = objects.reduce((sum, o) => sum + o.size, 0);
    let completedBytes = 0;
    let doneCount = 0;
    const missing = [];
    for (const obj of objects) {
        const dest = path.join(gameDir, 'assets', 'objects', obj.hash.slice(0, 2), obj.hash);
        if ((0, http_1.fileMatches)(dest, { size: obj.size })) {
            completedBytes += obj.size;
            doneCount++;
        }
        else {
            missing.push(obj);
        }
    }
    emit('assets', `Downloading assets (${doneCount}/${objects.length})`, 42 + (totalBytes ? (completedBytes / totalBytes) * 55 : 0), true);
    await (0, http_1.mapLimit)(missing, 16, async (obj) => {
        const dest = path.join(gameDir, 'assets', 'objects', obj.hash.slice(0, 2), obj.hash);
        await (0, http_1.downloadFile)(`https://resources.download.minecraft.net/${obj.hash.slice(0, 2)}/${obj.hash}`, dest, {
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
        await (0, http_1.downloadFile)(logging.file.url, dest, { sha1: logging.file.sha1, size: logging.file.size });
    }
    emit('done', 'Installed', 100, true);
}
/** Resolve the logging config argument (with ${path} substituted), if present. */
function loggingArgument(json, gameDir) {
    const logging = json.logging?.client;
    if (!logging?.file)
        return null;
    const file = path.join(gameDir, 'assets', 'log_configs', logging.file.id);
    if (!fs.existsSync(file))
        return null;
    return logging.argument.replace('${path}', file);
}
/* ----------------------------- Quilt mod loader ----------------------------- */
const QUILT_META_INSTALLERS_URL = 'https://meta.quiltmc.org/v3/versions/installer';
const QUILT_MAVEN = 'https://maven.quiltmc.org/repository/release';
const QUILT_MAIN_CLASS = 'org.quiltmc.loader.impl.launch.knot.KnotClient';
const FALLBACK_QUILT_INSTALLER_VERSION = '0.15.1';

function isQuiltVersionId(id) {
    return /^quilt-loader-/.test(id) || /-quilt(?:\.|$)/.test(id) || /^Bhack /.test(id);
}

function getQuiltMinecraftVersion(gameDir, versionId) {
    const jsonPath = path.join(gameDir, 'versions', versionId, `${versionId}.json`);
    if (fs.existsSync(jsonPath)) {
        try {
            const json = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
            if (json.bustMinecraftVersion)
                return json.bustMinecraftVersion;
            if (json.inheritsFrom)
                return json.inheritsFrom;
        }
        catch { /* fall through to id parsing */ }
    }
    const legacy = versionId.match(/^(.+)-quilt(?:\.|$)/);
    if (legacy)
        return legacy[1];
    const official = versionId.match(/^quilt-loader-[^-]+-(.+)$/);
    if (official)
        return official[1];
    const bhack = versionId.match(/^Bhack (.+)$/);
    return bhack ? bhack[1] : versionId;
}

/** Resolve the official Quilt installer descriptor (URL, SHA-1, size). */
async function resolveQuiltInstaller(quiltVersion) {
    try {
        const list = await (0, http_1.fetchJson)(QUILT_META_INSTALLERS_URL);
        if (Array.isArray(list) && list.length > 0) {
            const chosen = quiltVersion
                ? list.find((item) => item.version === quiltVersion) || list[0]
                : list[0];
            if (chosen?.url && chosen?.version) {
                return {
                    version: chosen.version,
                    url: chosen.url,
                    sha1: chosen.hashes?.sha1,
                    size: chosen.file_size,
                };
            }
        }
    }
    catch { /* use Maven fallback below */ }
    const version = quiltVersion || FALLBACK_QUILT_INSTALLER_VERSION;
    return {
        version,
        url: `${QUILT_MAVEN}/org/quiltmc/quilt-installer/${version}/quilt-installer-${version}.jar`,
    };
}

function runQuiltInstaller(javaPath, jarPath, minecraftVersion, onProgress) {
    return new Promise((resolve, reject) => {
        const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'bust-quilt-'));
        // Relative --install-dir=. works even when the game path contains spaces.
        const cp = (0, child_process_1.spawn)(javaPath, [
            '-jar', jarPath, 'install', 'client', minecraftVersion,
            '--install-dir=.', '--no-profile',
        ], { cwd, windowsHide: true });
        let output = '';
        let settled = false;
        const finish = (err, result) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            try { fs.rmSync(cwd, { recursive: true, force: true }); } catch { /* temp cleanup */ }
            if (err)
                reject(err);
            else
                resolve(result);
        };
        const timer = setTimeout(() => {
            try { cp.kill(); } catch { /* ignore */ }
            finish(new Error('Quilt installer timed out after 5 minutes.'));
        }, 5 * 60 * 1000);
        const onData = (chunk) => {
            const text = chunk.toString('utf8');
            output = (output + text).slice(-64000);
            const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            if (lines.length)
                onProgress?.(lines[lines.length - 1]);
        };
        cp.stdout.on('data', onData);
        cp.stderr.on('data', onData);
        cp.on('close', (code) => {
            if (code !== 0) {
                finish(new Error(`Quilt installer exited with code ${code}: ${output.trim() || 'no output'}`));
                return;
            }
            // Quilt installer can exit with code 0 on bad arguments; verify a real profile exists.
            const versionsDir = path.join(cwd, 'versions');
            const candidates = fs.existsSync(versionsDir)
                ? fs.readdirSync(versionsDir, { withFileTypes: true }).filter((e) => e.isDirectory())
                : [];
            for (const entry of candidates) {
                const jsonFile = path.join(cwd, 'versions', entry.name, `${entry.name}.json`);
                if (!fs.existsSync(jsonFile))
                    continue;
                try {
                    const json = JSON.parse(fs.readFileSync(jsonFile, 'utf-8'));
                    if (json.inheritsFrom === minecraftVersion && json.mainClass === QUILT_MAIN_CLASS) {
                        finish(null, { profile: json, output });
                        return;
                    }
                }
                catch { /* try next candidate */ }
            }
            finish(new Error(`Quilt installer did not create a profile for ${minecraftVersion}: ${output.trim() || 'no output'}`));
        });
        cp.on('error', (err) => finish(err));
    });
}

function mergeLibraries(primary, secondary) {
    const merged = [];
    const seen = new Set();
    for (const lib of [...(primary || []), ...(secondary || [])]) {
        // Apply OS rules before deduplicating: 1.16.5 lists LWJGL 3.2.1 (osx) and 3.2.2 (other).
        if (!ruleAllows(lib.rules))
            continue;
        const parts = String(lib.name || '').split(':');
        const artifactPath = lib.downloads?.artifact?.path || '';
        const classifier = parts[3] || '';
        // Native variants (group:artifact:version:natives-windows) are distinct libraries.
        const isNative = classifier.startsWith('natives-') || artifactPath.includes('-natives-');
        const key = isNative
            ? `native:${artifactPath || lib.name}`
            : parts.length >= 2 ? `lib:${parts[0]}:${parts[1]}` : `other:${lib.name || JSON.stringify(lib)}`;
        if (seen.has(key))
            continue;
        seen.add(key);
        merged.push(lib);
    }
    return merged;
}

function mergeQuiltJson(minecraftVersion, versionId, vanillaJson, quiltProfile) {
    const vanillaArgs = vanillaJson.arguments || {};
    const quiltArgs = quiltProfile.arguments || {};
    const merged = {
        ...vanillaJson,
        ...quiltProfile,
        id: versionId,
        // Self-contained profile: launcher.js and getVersionJson work without inheritsFrom resolution.
        type: vanillaJson.type || quiltProfile.type || 'release',
        mainClass: QUILT_MAIN_CLASS,
        downloads: vanillaJson.downloads,
        assetIndex: vanillaJson.assetIndex,
        assets: vanillaJson.assets,
        javaVersion: vanillaJson.javaVersion,
        logging: vanillaJson.logging,
        libraries: mergeLibraries(quiltProfile.libraries, vanillaJson.libraries),
        bustMinecraftVersion: minecraftVersion,
        bustQuiltLoader: (quiltProfile.libraries || [])
            .map((lib) => String(lib.name || ''))
            .find((name) => name.startsWith('org.quiltmc:quilt-loader:'))?.split(':')[2] || 'unknown',
    };
    delete merged.inheritsFrom;
    merged.arguments = {
        ...vanillaArgs,
        ...quiltArgs,
        jvm: [...(vanillaArgs.jvm || []), ...(quiltArgs.jvm || [])],
        game: [...(vanillaArgs.game || []), ...(quiltArgs.game || [])],
    };
    if (vanillaJson.minecraftArguments && !merged.minecraftArguments)
        merged.minecraftArguments = vanillaJson.minecraftArguments;
    return merged;
}

function downloadQuiltArtifactPlans(plans, gameDir, onFile) {
    const artifacts = [];
    const seen = new Set();
    for (const plan of plans) {
        const artifact = plan?.artifact;
        if (artifact?.path && !seen.has(artifact.path)) {
            seen.add(artifact.path);
            artifacts.push(artifact);
        }
    }
    return (0, http_1.mapLimit)(artifacts, 6, async (artifact, index) => {
        await (0, http_1.downloadFile)(artifact.url, path.join(gameDir, 'libraries', artifact.path), {
            sha1: artifact.sha1,
            size: artifact.size,
        });
        onFile?.(index + 1, artifacts.length);
    });
}

function verifyQuiltInstallation(gameDir, versionId) {
    const versionDir = path.join(gameDir, 'versions', versionId);
    const jsonPath = path.join(versionDir, `${versionId}.json`);
    const jarPath = path.join(versionDir, `${versionId}.jar`);
    if (!fs.existsSync(jsonPath))
        return { ok: false, error: 'Missing version JSON' };
    try {
        const json = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
        if (json.mainClass !== QUILT_MAIN_CLASS)
            return { ok: false, error: `Invalid Quilt main class: ${json.mainClass}` };
        if (!fs.existsSync(jarPath) || fs.statSync(jarPath).size === 0)
            return { ok: false, error: 'Missing or empty client jar' };
        const loaderLib = (json.libraries || []).find((lib) => String(lib.name || '').startsWith('org.quiltmc:quilt-loader:'));
        if (!loaderLib)
            return { ok: false, error: 'Missing Quilt Loader library entry' };
        const plan = planLibrary(loaderLib);
        if (!plan?.artifact?.path)
            return { ok: false, error: 'Cannot resolve Quilt Loader artifact' };
        const loaderJar = path.join(gameDir, 'libraries', plan.artifact.path);
        if (!fs.existsSync(loaderJar) || fs.statSync(loaderJar).size === 0)
            return { ok: false, error: `Missing Quilt Loader jar: ${loaderJar}` };
        const presentPaths = new Set();
        for (const lib of json.libraries || []) {
            const p = planLibrary(lib);
            if (p?.artifact?.path) {
                presentPaths.add(p.artifact.path);
                const file = path.join(gameDir, 'libraries', p.artifact.path);
                if (!fs.existsSync(file) || fs.statSync(file).size === 0)
                    return { ok: false, error: `Missing library: ${lib.name}` };
            }
        }
        const mcVersion = json.bustMinecraftVersion || getQuiltMinecraftVersion(gameDir, versionId);
        const vanillaJsonPath = path.join(gameDir, 'versions', mcVersion, `${mcVersion}.json`);
        if (fs.existsSync(vanillaJsonPath)) {
            const vanillaJson = JSON.parse(fs.readFileSync(vanillaJsonPath, 'utf-8'));
            for (const lib of vanillaJson.libraries || []) {
                const p = planLibrary(lib);
                if (p?.artifact?.path && !presentPaths.has(p.artifact.path))
                    return { ok: false, error: `Missing vanilla library from Quilt profile: ${lib.name}` };
            }
        }
        return { ok: true, version: versionId, loader: json.bustQuiltLoader, mainClass: json.mainClass };
    }
    catch (err) {
        return { ok: false, error: err?.message || String(err) };
    }
}

/** Copy the bundled Bhack mod jar into the per-version mods folder so each build keeps its own mod. */
function installBhackMod(gameDir, versionId, minecraftVersion) {
    const modName = `bhack-${minecraftVersion}-1.0.0.jar`;
    const sourceMod = path.join(__dirname, 'bhack-mods', modName);
    // Store mods inside the version folder so different Bhack builds never share a mods dir.
    const versionModsDir = path.join(gameDir, 'versions', versionId, 'mods');
    fs.mkdirSync(versionModsDir, { recursive: true });
    const destMod = path.join(versionModsDir, modName);
    if (fs.existsSync(sourceMod)) {
        fs.cpSync(sourceMod, destMod, { force: true });
    }
    return destMod;
}

async function installQuiltVersion(gameDir, minecraftVersion, quiltVersion, onProgress) {
    minecraftVersion = getQuiltMinecraftVersion(gameDir, minecraftVersion);
    const emit = (phase, task, percent) => onProgress?.({
        version: minecraftVersion,
        phase,
        task,
        percent: Math.min(100, Math.max(0, Math.round(percent))),
    });
    emit('version', 'Checking Quilt installer', 0);

    // 1. Resolve and download official Quilt installer with integrity verification.
    const installerInfo = await resolveQuiltInstaller(quiltVersion);
    const cacheDir = path.join(gameDir, 'cache', 'quilt');
    const installerJar = path.join(cacheDir, `quilt-installer-${installerInfo.version}.jar`);
    await (0, http_1.downloadFile)(installerInfo.url, installerJar, {
        sha1: installerInfo.sha1,
        size: installerInfo.size,
        onProgress: (r, t) => emit('download', 'Downloading Quilt installer', t ? (r / t) * 5 : 2),
    });

    // 2. Install vanilla base so client, libraries, natives and assets are complete.
    emit('version', `Installing Minecraft ${minecraftVersion}`, 5);
    await installVersion(gameDir, minecraftVersion, (p) => {
        emit('vanilla', p.task, 5 + (p.percent || 0) * 0.4);
    });
    const vanillaJson = await (0, manifest_1.getVersionJson)(minecraftVersion, gameDir);

    // 3. Run official installer (requires Java 17+, independent of MC 1.16.5's Java 8).
    emit('install', 'Running official Quilt installer', 52);
    const installerMajor = Math.max(17, vanillaJson.javaVersion?.majorVersion || 17);
    const java = await (0, java_1.ensureJava)({
        gameDir,
        cacheDir: path.join(gameDir, 'cache', 'java'),
        requiredMajor: installerMajor,
        onProgress: (_phase, percent, task) => emit('java', task || 'Preparing Java for Quilt', 45 + (percent || 0) * 0.07),
    });
    const { profile } = await runQuiltInstaller(java.path, installerJar, minecraftVersion, (line) => {
        emit('install', line, 55);
    });
    const versionId = 'Bhack ' + minecraftVersion;

    emit('libraries', 'Downloading Quilt libraries', 60);
    const quiltPlans = (profile.libraries || []).map((lib) => planLibrary(lib)).filter(Boolean);
    await downloadQuiltArtifactPlans(quiltPlans, gameDir, (done, total) => {
        emit('libraries', `Downloading Quilt libraries (${done}/${total})`, 60 + (done / Math.max(1, total)) * 18);
    });

    emit('install', 'Creating Quilt profile', 80);
    const versionDir = path.join(gameDir, 'versions', versionId);
    fs.mkdirSync(versionDir, { recursive: true });
    const merged = mergeQuiltJson(minecraftVersion, versionId, vanillaJson, profile);
    fs.writeFileSync(path.join(versionDir, `${versionId}.json`), JSON.stringify(merged, null, 2));
    // Use the real vanilla client jar (Quilt's 0-byte marker jar is not runnable here).
    await (0, http_1.downloadFile)(vanillaJson.downloads.client.url, path.join(versionDir, `${versionId}.jar`), {
        sha1: vanillaJson.downloads.client.sha1,
        size: vanillaJson.downloads.client.size,
    });

    // Native libraries must live under the Quilt version id expected by launcher.js.
    const srcNatives = path.join(gameDir, 'natives', minecraftVersion);
    const dstNatives = path.join(gameDir, 'natives', versionId);
    fs.mkdirSync(dstNatives, { recursive: true });
    for (const entry of fs.readdirSync(srcNatives)) {
        fs.cpSync(path.join(srcNatives, entry), path.join(dstNatives, entry), { recursive: true, force: true });
    }

    emit('verify', 'Verifying Quilt installation', 95);
    const verified = verifyQuiltInstallation(gameDir, versionId);
    if (!verified.ok)
        throw new Error(`Quilt verification failed: ${verified.error}`);
    const bhackMod = installBhackMod(gameDir, versionId, minecraftVersion);
    emit('done', `Bhack ${minecraftVersion} installed with mod ${bhackMod}`, 100);
    return versionId;
}
//# sourceMappingURL=installer.js.map