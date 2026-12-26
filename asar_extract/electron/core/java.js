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
exports.parseJavaVersion = parseJavaVersion;
exports.runJavaVersion = runJavaVersion;
exports.detectJavas = detectJavas;
exports.selectJava = selectJava;
exports.downloadJava = downloadJava;
exports.ensureJava = ensureJava;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const child_process_1 = require("child_process");
const adm_zip_1 = __importDefault(require("adm-zip"));
const http_1 = require("./http");
const JAVA_EXE = process.platform === 'win32' ? 'java.exe' : 'java';
/** Parse the output of `java -version` into a major version number. */
function parseJavaVersion(output) {
    const m = output.match(/version "([^"]+)"/);
    if (!m)
        return null;
    const version = m[1];
    const parts = version.split(/[._\-+]/);
    let major = parseInt(parts[0], 10);
    if (major === 1 && parts.length > 1)
        major = parseInt(parts[1], 10);
    if (!Number.isFinite(major))
        return null;
    return { major, version };
}
function runJavaVersion(javaPath, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        (0, child_process_1.execFile)(javaPath, ['-version'], { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
            const out = `${stderr || ''}\n${stdout || ''}`;
            if (out.includes('version'))
                resolve(out);
            else
                reject(err || new Error(`No version output from ${javaPath}`));
        });
    });
}
function candidateJavaDirs() {
    const dirs = [];
    const home = process.env.USERPROFILE || process.env.HOME || '';
    const javaHome = process.env.JAVA_HOME;
    if (javaHome)
        dirs.push(javaHome);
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
            for (const vendor of vendors)
                dirs.push(path.join(base, vendor));
        }
        dirs.push(path.join(local, 'Programs', 'Eclipse Adoptium'));
        dirs.push(path.join(home, '.bhg-tools'));
        // Scoop / chocolatey style locations
        dirs.push(path.join(home, 'scoop', 'apps'));
        // PATH entries
        for (const p of (process.env.PATH || '').split(path.delimiter)) {
            if (p && /java|jdk|jre|temurin|zulu|corretto/i.test(p))
                dirs.push(p);
        }
    }
    else if (process.platform === 'darwin') {
        dirs.push('/Library/Java/JavaVirtualMachines');
        dirs.push('/System/Library/Java/JavaVirtualMachines');
        dirs.push(path.join(home, 'Library', 'Java', 'JavaVirtualMachines'));
        dirs.push('/opt/homebrew/opt');
        dirs.push('/usr/local/opt');
    }
    else {
        dirs.push('/usr/lib/jvm');
        dirs.push('/usr/java');
        dirs.push('/opt/java');
        dirs.push('/opt');
        dirs.push(path.join(home, '.jdks'));
        dirs.push(path.join(home, '.sdkman', 'candidates', 'java'));
    }
    return dirs;
}
function findJavaExecutables() {
    const found = new Set();
    const addIfFile = (p) => {
        try {
            if (fs.existsSync(p) && fs.statSync(p).isFile())
                found.add(p);
        }
        catch { /* ignore */ }
    };
    for (const dir of candidateJavaDirs()) {
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            continue;
        }
        // dir itself may be a JAVA_HOME or a bin dir
        addIfFile(path.join(dir, 'bin', JAVA_EXE));
        addIfFile(path.join(dir, JAVA_EXE));
        for (const entry of entries) {
            if (!entry.isDirectory())
                continue;
            const sub = path.join(dir, entry.name);
            addIfFile(path.join(sub, 'bin', JAVA_EXE));
            addIfFile(path.join(sub, 'Contents', 'Home', 'bin', JAVA_EXE));
            // one more level for nested layouts (e.g. scoop/apps/java/current)
            try {
                for (const inner of fs.readdirSync(sub, { withFileTypes: true })) {
                    if (inner.isDirectory())
                        addIfFile(path.join(sub, inner.name, 'bin', JAVA_EXE));
                }
            }
            catch { /* ignore */ }
        }
    }
    // `where java` / `which java` as a last resort
    return [...found];
}
/** Detect installed Java runtimes. */
async function detectJavas(runtimeDir) {
    const candidates = findJavaExecutables();
    if (runtimeDir && fs.existsSync(runtimeDir)) {
        for (const entry of fs.readdirSync(runtimeDir, { withFileTypes: true })) {
            if (entry.isDirectory()) {
                const nested = findJavaInDir(path.join(runtimeDir, entry.name));
                if (nested)
                    candidates.push(nested);
            }
        }
    }
    const unique = [...new Set(candidates.map((c) => path.resolve(c)))];
    const results = [];
    await (0, http_1.mapLimit)(unique, 4, async (javaPath) => {
        try {
            const out = await runJavaVersion(javaPath);
            const parsed = parseJavaVersion(out);
            if (parsed)
                results.push({ path: javaPath, ...parsed });
        }
        catch {
            // not a working java — skip
        }
    });
    // Prefer shorter paths (real installs over shims), stable order
    results.sort((a, b) => a.major - b.major || a.path.length - b.path.length);
    return results;
}
/** Pick the best installed Java for a required major version. */
function selectJava(javas, requiredMajor) {
    const exact = javas.filter((j) => j.major === requiredMajor);
    if (exact.length > 0)
        return exact[0];
    const newer = javas.filter((j) => j.major > requiredMajor).sort((a, b) => a.major - b.major);
    // Modern Minecraft (17+) generally runs on newer JVMs; old versions are picky,
    // so for Java 8 era we only accept up to 17 as a fallback.
    if (newer.length > 0 && (requiredMajor >= 17 || newer[0].major <= 17))
        return newer[0];
    return null;
}
function findJavaInDir(dir) {
    const direct = path.join(dir, 'bin', JAVA_EXE);
    if (fs.existsSync(direct))
        return direct;
    try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!entry.isDirectory())
                continue;
            const nested = path.join(dir, entry.name, 'bin', JAVA_EXE);
            if (fs.existsSync(nested))
                return nested;
            const mac = path.join(dir, entry.name, 'Contents', 'Home', 'bin', JAVA_EXE);
            if (fs.existsSync(mac))
                return mac;
        }
    }
    catch { /* ignore */ }
    return null;
}
/** Download a Temurin JRE from Adoptium and extract it into <gameDir>/runtime. */
async function downloadJava(gameDir, cacheDir, major, onProgress) {
    const osName = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
    const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
    const apiUrl = (imageType) => `https://api.adoptium.net/v3/assets/latest/${major}/hotspot?architecture=${arch}&image_type=${imageType}&os=${osName}&vendor=eclipse`;
    onProgress?.('detect', 0, `Looking for Java ${major} (Adoptium)`);
    let list = await (0, http_1.fetchJson)(apiUrl('jre'));
    if (!Array.isArray(list) || list.length === 0)
        list = await (0, http_1.fetchJson)(apiUrl('jdk'));
    const pkg = list?.[0]?.binary?.package;
    if (!pkg?.link)
        throw new Error(`No Java ${major} build available for ${osName}/${arch}.`);
    const zipDest = path.join(cacheDir, `jre-${major}.zip`);
    onProgress?.('download', 0, pkg.name);
    await (0, http_1.downloadFile)(pkg.link, zipDest, {
        size: pkg.size,
        onProgress: (r, t) => onProgress?.('download', t ? (r / t) * 100 : 0, pkg.name),
    });
    onProgress?.('extract', 0, 'Extracting Java runtime');
    const target = path.join(gameDir, 'runtime', `jre-${major}`);
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    new adm_zip_1.default(zipDest).extractAllTo(target, true);
    fs.rmSync(zipDest, { force: true });
    const javaPath = findJavaInDir(target);
    if (!javaPath)
        throw new Error('Extracted Java runtime has no java executable.');
    const out = await runJavaVersion(javaPath);
    const parsed = parseJavaVersion(out);
    if (!parsed)
        throw new Error('Downloaded Java failed to report its version.');
    onProgress?.('extract', 100, `Java ${parsed.version} ready`);
    return { path: javaPath, ...parsed };
}
/**
 * Ensure a suitable Java exists: user override > installed match > auto-download.
 */
async function ensureJava(opts) {
    const { gameDir, cacheDir, requiredMajor, preferredPath, onProgress } = opts;
    if (preferredPath && fs.existsSync(preferredPath)) {
        const out = await runJavaVersion(preferredPath);
        const parsed = parseJavaVersion(out);
        if (parsed)
            return { path: preferredPath, ...parsed };
        throw new Error(`Configured Java path does not work: ${preferredPath}`);
    }
    onProgress?.('detect', 0, 'Detecting installed Java');
    const javas = await detectJavas(path.join(gameDir, 'runtime'));
    const selected = selectJava(javas, requiredMajor);
    if (selected)
        return selected;
    try {
        return await downloadJava(gameDir, cacheDir, requiredMajor, onProgress);
    }
    catch (err) {
        // Adoptium does not keep Java 16 binaries in latest anymore; Java 17 runs Java-16 targets (MC 1.17).
        if (requiredMajor === 16)
            return downloadJava(gameDir, cacheDir, 17, onProgress);
        throw err;
    }
}
//# sourceMappingURL=java.js.map