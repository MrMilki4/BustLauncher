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
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const manifest_1 = require("./core/manifest");
const installer_1 = require("./core/installer");
const java_1 = require("./core/java");
const auth_1 = require("./core/auth");
const authlib_1 = require("./core/authlib");
const launcher_1 = require("./core/launcher");
const DEFAULT_GAME_DIR = path.join(os.homedir(), '.bustlauncher');
const IS_DEV = process.env.NODE_ENV === 'development';
let mainWindow = null;
let currentGame = null;
let currentGameVersion = null;
let launchInProgress = false;
function cacheDir() {
    const dir = path.join(electron_1.app.getPath('userData'), 'cache');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}
function send(channel, payload) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, payload);
    }
}
function createWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 960,
        minHeight: 620,
        frame: false,
        backgroundColor: '#1a1a2e',
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: false,
        },
    });
    electron_1.Menu.setApplicationMenu(null);
    if (IS_DEV) {
        mainWindow.loadURL('http://localhost:5173');
    }
    else {
        mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    }
    mainWindow.once('ready-to-show', () => {
        // In smoke mode keep the window hidden so captures are unobstructed.
        if (process.env.BUST_SMOKE !== '1')
            mainWindow?.show();
        // Optional automated smoke check (BUST_SMOKE=1): verify the renderer mounted.
        if (process.env.BUST_SMOKE === '1') {
            setTimeout(async () => {
                try {
                    const info = await mainWindow?.webContents.executeJavaScript(`({ rootChildren: document.getElementById('root') ? document.getElementById('root').children.length : -1, sidebar: !!document.querySelector('aside'), nav: document.querySelectorAll('nav a').length, title: document.title })`);
                    console.log('SMOKE_RENDER ' + JSON.stringify(info));
                    const pickerTab = process.env.BUST_SMOKE_PICKER;
                    if (pickerTab && mainWindow) {
                        await mainWindow.webContents.executeJavaScript(`document.querySelector('[data-testid="open-version-picker"]')?.click();`);
                        await new Promise((r) => setTimeout(r, 400));
                        await mainWindow.webContents.executeJavaScript(`document.querySelector('[data-tab="${pickerTab}"]')?.click();`);
                        await new Promise((r) => setTimeout(r, 3500));
                        const pInfo = await mainWindow.webContents.executeJavaScript(`(() => { const d = document.querySelector('[role="dialog"]'); const sc = d?.querySelector('.overflow-y-auto'); const r = d?.getBoundingClientRect(); const cr = sc?.getBoundingClientRect(); return { dialogOpen: !!d, normalCount: document.querySelector('[data-tab="normal"] span:last-child')?.textContent, insideWindow: !!(r && cr && cr.bottom <= r.bottom + 1), clientH: Math.round(cr?.height || 0), scrollH: Math.round(sc?.scrollHeight || 0) }; })()`);
                        console.log('SMOKE_PICKER ' + JSON.stringify(pInfo));
                    }
                    if (mainWindow) {
                        const image = await Promise.race([
                            mainWindow.webContents.capturePage(),
                            new Promise((_, reject) => setTimeout(() => reject(new Error('capture timeout')), 4000)),
                        ]);
                        const shotPath = electron_1.app.isPackaged
                            ? path.join(electron_1.app.getPath('userData'), 'screenshot.png')
                            : path.join(__dirname, '..', 'screenshot.png');
                        fs.writeFileSync(shotPath, image.toPNG());
                        console.log('SMOKE_SCREENSHOT saved');
                    }
                }
                catch (err) {
                    console.log('SMOKE_RENDER_ERROR ' + (err && err.message));
                }
                setTimeout(() => electron_1.app.quit(), 500);
            }, 5000);
        }
    });
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
    // Open external links in the system browser, never inside the app.
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://') || url.startsWith('http://')) {
            electron_1.shell.openExternal(url);
        }
        return { action: 'deny' };
    });
    // Surface renderer warnings/errors and load failures in the main console
    // so problems are visible when running from a terminal.
    mainWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
        if (level >= 2)
            console.log(`[renderer] ${message} (${sourceId}:${line})`);
    });
    mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
        console.error(`[did-fail-load] ${code} ${desc} ${url}`);
    });
    mainWindow.webContents.on('render-process-gone', (_e, details) => {
        console.error('[render-process-gone]', details.reason);
    });
}
const gotLock = electron_1.app.requestSingleInstanceLock();
if (!gotLock) {
    electron_1.app.quit();
}
else {
    electron_1.app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized())
                mainWindow.restore();
            mainWindow.focus();
        }
    });
    electron_1.app.whenReady().then(() => {
        createWindow();
        electron_1.app.on('activate', () => {
            if (electron_1.BrowserWindow.getAllWindows().length === 0)
                createWindow();
        });
    });
}
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin')
        electron_1.app.quit();
});
/* ----------------------------- window controls ----------------------------- */
electron_1.ipcMain.handle('window-minimize', () => mainWindow?.minimize());
electron_1.ipcMain.handle('window-maximize', () => {
    if (mainWindow?.isMaximized())
        mainWindow.unmaximize();
    else
        mainWindow?.maximize();
});
electron_1.ipcMain.handle('window-close', () => mainWindow?.close());
electron_1.ipcMain.handle('window-is-maximized', () => mainWindow?.isMaximized() ?? false);
/* --------------------------------- helpers --------------------------------- */
electron_1.ipcMain.handle('get-default-game-dir', () => DEFAULT_GAME_DIR);
electron_1.ipcMain.handle('get-app-version', () => electron_1.app.getVersion());
electron_1.ipcMain.handle('select-java-path', async () => {
    if (!mainWindow)
        return null;
    const result = await electron_1.dialog.showOpenDialog(mainWindow, {
        title: 'Select Java executable',
        filters: process.platform === 'win32'
            ? [{ name: 'Java executable', extensions: ['exe'] }, { name: 'All files', extensions: ['*'] }]
            : [{ name: 'All files', extensions: ['*'] }],
        properties: ['openFile'],
    });
    return !result.canceled && result.filePaths.length > 0 ? result.filePaths[0] : null;
});
electron_1.ipcMain.handle('select-game-dir', async () => {
    if (!mainWindow)
        return null;
    const result = await electron_1.dialog.showOpenDialog(mainWindow, {
        title: 'Select game directory',
        properties: ['openDirectory', 'createDirectory'],
    });
    return !result.canceled && result.filePaths.length > 0 ? result.filePaths[0] : null;
});
electron_1.ipcMain.handle('open-path', async (_e, target) => {
    if (!target || !fs.existsSync(target))
        return 'Path does not exist';
    return electron_1.shell.openPath(target);
});
/* ----------------------------------- java ---------------------------------- */
electron_1.ipcMain.handle('detect-javas', async (_e, gameDir) => {
    return (0, java_1.detectJavas)(path.join(gameDir || DEFAULT_GAME_DIR, 'runtime'));
});
electron_1.ipcMain.handle('test-java', async (_e, javaPath) => {
    try {
        if (!javaPath || !fs.existsSync(javaPath))
            return { ok: false, error: 'File does not exist' };
        const out = await (0, java_1.runJavaVersion)(javaPath);
        const parsed = (0, java_1.parseJavaVersion)(out);
        if (!parsed)
            return { ok: false, error: 'Could not parse Java version' };
        return { ok: true, version: parsed.version, major: parsed.major };
    }
    catch (err) {
        return { ok: false, error: err?.message || 'Failed to run Java' };
    }
});
/* --------------------------------- versions -------------------------------- */
electron_1.ipcMain.handle('get-installed-versions', (_e, gameDir) => {
    return (0, installer_1.getInstalledVersions)(gameDir || DEFAULT_GAME_DIR);
});
electron_1.ipcMain.handle('install-version', async (_e, opts) => {
    const gameDir = opts.gameDir || DEFAULT_GAME_DIR;
    try {
        await (0, installer_1.installVersion)(gameDir, opts.version, (p) => send('install-progress', p));
        return { success: true };
    }
    catch (err) {
        return { success: false, error: err?.message || String(err) };
    }
});
electron_1.ipcMain.handle('uninstall-version', (_e, opts) => {
    try {
        (0, installer_1.uninstallVersion)(opts.gameDir || DEFAULT_GAME_DIR, opts.version);
        return { success: true };
    }
    catch (err) {
        return { success: false, error: err?.message || String(err) };
    }
});
electron_1.ipcMain.handle('install-quilt-version', async (_e, opts) => {
    const gameDir = opts.gameDir || DEFAULT_GAME_DIR;
    try {
        const installedId = await (0, installer_1.installQuiltVersion)(gameDir, opts.version, opts.quiltVersion, (p) => send('install-progress', p));
        const check = (0, installer_1.verifyQuiltInstallation)(gameDir, installedId);
        if (!check.ok)
            return { success: false, error: check.error || 'Quilt verification failed' };
        return { success: true, version: installedId, loader: check.loader, mainClass: check.mainClass };
    }
    catch (err) {
        return { success: false, error: err?.message || String(err) };
    }
});
electron_1.ipcMain.handle('get-version-details', async (_e, opts) => {
    try {
        const gameDir = opts.gameDir || DEFAULT_GAME_DIR;
        const entry = await (0, manifest_1.findVersion)(opts.version).catch(() => null);
        const json = await (0, manifest_1.getVersionJson)(opts.version, gameDir);
        return {
            success: true,
            details: {
                id: json.id,
                type: json.type,
                releaseTime: entry?.releaseTime ?? json.releaseTime ?? '',
                mainClass: json.mainClass,
                javaMajor: json.javaVersion?.majorVersion ?? 8,
                javaComponent: json.javaVersion?.component ?? 'jre-legacy',
                assets: json.assets,
                assetIndexSize: json.assetIndex?.totalSize ?? 0,
                clientSize: json.downloads?.client?.size ?? 0,
                librariesCount: json.libraries?.length ?? 0,
                installed: (0, installer_1.isVersionInstalled)(gameDir, opts.version),
            },
        };
    }
    catch (err) {
        return { success: false, error: err?.message || String(err) };
    }
});
electron_1.ipcMain.handle('refresh-manifest', async () => {
    try {
        const manifest = await (0, manifest_1.getManifest)(true);
        return { success: true, latest: manifest.latest };
    }
    catch (err) {
        return { success: false, error: err?.message || String(err) };
    }
});
/** All official Mojang release versions (no snapshots, pre-releases or RC builds). */
electron_1.ipcMain.handle('get-release-versions', async (_e, force) => {
    try {
        const manifest = await (0, manifest_1.getManifest)(!!force);
        const versions = manifest.versions
            .filter((v) => v.type === 'release' && !/(?:pre|rc)\d/i.test(v.id))
            .map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime }));
        return { success: true, versions };
    }
    catch (err) {
        return { success: false, error: err?.message || String(err) };
    }
});
/* ----------------------------------- auth ---------------------------------- */
electron_1.ipcMain.handle('auth-offline', (_e, username) => {
    const trimmed = (username || '').trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(trimmed)) {
        return { success: false, error: 'Username must be 3-16 characters: letters, digits, underscore.' };
    }
    const uuid = (0, auth_1.offlineUuid)(trimmed);
    return {
        success: true,
        profile: { id: uuid, username: trimmed, uuid, accessToken: '0', type: 'offline' },
    };
});
electron_1.ipcMain.handle('auth-ely', async (_e, opts) => {
    try {
        const password = opts.totp ? `${opts.password}:${opts.totp}` : opts.password;
        const session = await (0, auth_1.elyAuthenticate)(opts.username.trim(), password, opts.clientToken);
        return { success: true, session };
    }
    catch (err) {
        if (err instanceof auth_1.ElyAuthError)
            return { success: false, error: err.message, code: err.code };
        return { success: false, error: err?.message || String(err), code: 'ELY_ERROR' };
    }
});
electron_1.ipcMain.handle('auth-ely-refresh', async (_e, opts) => {
    try {
        const session = await (0, auth_1.elyRefresh)(opts.accessToken, opts.clientToken);
        return { success: true, session };
    }
    catch (err) {
        if (err instanceof auth_1.ElyAuthError)
            return { success: false, error: err.message, code: err.code };
        return { success: false, error: err?.message || String(err), code: 'ELY_ERROR' };
    }
});
electron_1.ipcMain.handle('launch-game', async (_e, options) => {
    if (launchInProgress)
        return { success: false, error: 'A launch is already in progress.' };
    if (currentGame)
        return { success: false, error: 'The game is already running.' };
    launchInProgress = true;
    const gameDir = options.gameDir || DEFAULT_GAME_DIR;
    let versionId = options.version;
    const progress = (phase, task, percent) => send('launch-progress', { phase, task, percent, version: versionId });
    try {
        progress('prepare', 'Preparing', 0);
        // 1. Install game files if needed (0-60%). Cheats entries always run with Quilt.
        if (options.category === 'cheats') {
            if (!((0, installer_1.isQuiltVersionId)(versionId) && (0, installer_1.isVersionInstalled)(gameDir, versionId))) {
                const mcVersion = (0, installer_1.getQuiltMinecraftVersion)(gameDir, versionId);
                versionId = await (0, installer_1.installQuiltVersion)(gameDir, mcVersion, undefined, (p) => {
                    send('install-progress', p);
                    progress('install', p.task, p.percent * 0.6);
                });
            }
        }
        else if (!(0, installer_1.isVersionInstalled)(gameDir, versionId)) {
            await (0, installer_1.installVersion)(gameDir, versionId, (p) => {
                send('install-progress', p);
                progress('install', p.task, p.percent * 0.6);
            });
        }
        const versionJson = await (0, manifest_1.getVersionJson)(versionId, gameDir);
        progress('prepare', 'Game files ready', 60);
        // 2. Java (60-75%)
        const requiredMajor = versionJson.javaVersion?.majorVersion ?? 8;
        const java = await (0, java_1.ensureJava)({
            gameDir,
            cacheDir: cacheDir(),
            requiredMajor,
            preferredPath: options.javaPath || undefined,
            onProgress: (phase, percent, task) => progress('java', `${task}`, 60 + percent * 0.15),
        });
        progress('java', `Java ${java.version} ready`, 75);
        // 3. Ely.by session + authlib-injector (75-90%)
        let profile = { ...options.profile };
        let authlibJar = null;
        if (profile.type === 'elyby') {
            const clientToken = profile.clientToken || '';
            let valid = await (0, auth_1.elyValidate)(profile.accessToken, clientToken);
            if (!valid && clientToken) {
                try {
                    const refreshed = await (0, auth_1.elyRefresh)(profile.accessToken, clientToken);
                    profile = { ...profile, accessToken: refreshed.accessToken, uuid: refreshed.uuid, username: refreshed.username };
                    send('profile-updated', { uuid: refreshed.uuid, accessToken: refreshed.accessToken, username: refreshed.username });
                    valid = true;
                }
                catch {
                    valid = false;
                }
            }
            if (!valid) {
                throw Object.assign(new Error('Ely.by session expired. Please sign in again.'), { code: 'ELY_RELOGIN' });
            }
            authlibJar = await (0, authlib_1.ensureAuthlibInjector)(cacheDir(), (percent, task) => progress('authlib', `Downloading ${task}`, 75 + percent * 0.15));
        }
        progress('prepare', 'Launching', 90);
        // 4. Spawn (shared root for libraries/assets, per-instance dir for saves/config)
        const instanceDir = options.instanceGameDir || gameDir;
        const config = {
            gameDir,
            instanceDir,
            versionId,
            versionJson,
            profile: {
                type: profile.type,
                username: profile.username,
                uuid: profile.uuid,
                accessToken: profile.accessToken,
            },
            javaPath: java.path,
            memory: options.memory || { min: 1024, max: 4096 },
            jvmArgs: (options.jvmArgs || '').split(/\s+/).filter(Boolean),
            resolution: options.resolution ?? { width: 854, height: 480 },
            fullscreen: !!options.fullscreen,
            authlibJar,
            launcherName: 'BustLauncher',
            launcherVersion: electron_1.app.getVersion(),
        };
        currentGame = (0, launcher_1.spawnGame)(config, {
            onLog: (line) => send('game-log', line),
            onExit: (code) => {
                currentGame = null;
                currentGameVersion = null;
                send('game-exit', { code, version: versionId });
            },
        });
        currentGameVersion = versionId;
        send('game-start', { pid: currentGame.pid, version: versionId });
        progress('running', 'Game running', 100);
        return { success: true, pid: currentGame.pid };
    }
    catch (err) {
        const message = err?.message || String(err);
        progress('error', message, 0);
        return { success: false, error: message, code: err?.code };
    }
    finally {
        launchInProgress = false;
    }
});
electron_1.ipcMain.handle('stop-game', () => {
    if (currentGame) {
        currentGame.kill();
        return { success: true };
    }
    return { success: false, error: 'No game is running.' };
});
electron_1.ipcMain.handle('is-game-running', () => ({
    running: !!currentGame,
    version: currentGameVersion,
    pid: currentGame?.pid ?? null,
}));
//# sourceMappingURL=main.js.map