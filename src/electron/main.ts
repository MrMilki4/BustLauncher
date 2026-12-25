import { app, BrowserWindow, ipcMain, dialog, shell, Menu } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

import { getManifest, findVersion, getVersionJson } from './core/manifest';
import {
  installVersion,
  isVersionInstalled,
  getInstalledVersions,
  uninstallVersion,
  InstallProgress,
} from './core/installer';
import { ensureJava, detectJavas, runJavaVersion, parseJavaVersion, JavaInfo } from './core/java';
import { offlineUuid, elyAuthenticate, elyRefresh, elyValidate, ElyAuthError, ElySession } from './core/auth';
import { ensureAuthlibInjector } from './core/authlib';
import { spawnGame, GameHandle, LaunchConfig } from './core/launcher';

const DEFAULT_GAME_DIR = path.join(os.homedir(), '.bustlauncher');
const IS_DEV = process.env.NODE_ENV === 'development';

let mainWindow: BrowserWindow | null = null;
let currentGame: GameHandle | null = null;
let currentGameVersion: string | null = null;
let launchInProgress = false;

function cacheDir(): string {
  const dir = path.join(app.getPath('userData'), 'cache');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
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

  Menu.setApplicationMenu(null);

  if (IS_DEV) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    // In smoke mode keep the window hidden so captures are unobstructed.
    if (process.env.BUST_SMOKE !== '1') mainWindow?.show();
    // Optional automated smoke check (BUST_SMOKE=1): verify the renderer mounted.
    if (process.env.BUST_SMOKE === '1') {
      setTimeout(async () => {
        try {
          const info = await mainWindow?.webContents.executeJavaScript(
            `({ rootChildren: document.getElementById('root') ? document.getElementById('root').children.length : -1, sidebar: !!document.querySelector('aside'), nav: document.querySelectorAll('nav a').length, title: document.title })`
          );
          console.log('SMOKE_RENDER ' + JSON.stringify(info));
          const pickerTab = process.env.BUST_SMOKE_PICKER;
          if (pickerTab && mainWindow) {
            await mainWindow.webContents.executeJavaScript(`document.querySelector('[data-testid="open-version-picker"]')?.click();`);
            await new Promise((r) => setTimeout(r, 400));
            await mainWindow.webContents.executeJavaScript(`document.querySelector('[data-tab="${pickerTab}"]')?.click();`);
            await new Promise((r) => setTimeout(r, 3500));
            const pInfo = await mainWindow.webContents.executeJavaScript(
              `(() => { const d = document.querySelector('[role="dialog"]'); const sc = d?.querySelector('.overflow-y-auto'); const r = d?.getBoundingClientRect(); const cr = sc?.getBoundingClientRect(); return { dialogOpen: !!d, normalCount: document.querySelector('[data-tab="normal"] span:last-child')?.textContent, insideWindow: !!(r && cr && cr.bottom <= r.bottom + 1), clientH: Math.round(cr?.height || 0), scrollH: Math.round(sc?.scrollHeight || 0) }; })()`
            );
            console.log('SMOKE_PICKER ' + JSON.stringify(pInfo));
          }
          if (mainWindow) {
            const image = await Promise.race([
              mainWindow.webContents.capturePage(),
              new Promise<never>((_, reject) => setTimeout(() => reject(new Error('capture timeout')), 4000)),
            ]);
            const shotPath = app.isPackaged
              ? path.join(app.getPath('userData'), 'screenshot.png')
              : path.join(__dirname, '..', 'screenshot.png');
            fs.writeFileSync(shotPath, image.toPNG());
            console.log('SMOKE_SCREENSHOT saved');
          }
        } catch (err: any) {
          console.log('SMOKE_RENDER_ERROR ' + (err && err.message));
        }
        setTimeout(() => app.quit(), 500);
      }, 5000);
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Open external links in the system browser, never inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Surface renderer warnings/errors and load failures in the main console
  // so problems are visible when running from a terminal.
  mainWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    if (level >= 2) console.log(`[renderer] ${message} (${sourceId}:${line})`);
  });
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[did-fail-load] ${code} ${desc} ${url}`);
  });
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('[render-process-gone]', details.reason);
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/* ----------------------------- window controls ----------------------------- */

ipcMain.handle('window-minimize', () => mainWindow?.minimize());
ipcMain.handle('window-maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize();
  else mainWindow?.maximize();
});
ipcMain.handle('window-close', () => mainWindow?.close());
ipcMain.handle('window-is-maximized', () => mainWindow?.isMaximized() ?? false);

/* --------------------------------- helpers --------------------------------- */

ipcMain.handle('get-default-game-dir', () => DEFAULT_GAME_DIR);
ipcMain.handle('get-app-version', () => app.getVersion());

ipcMain.handle('select-java-path', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Java executable',
    filters:
      process.platform === 'win32'
        ? [{ name: 'Java executable', extensions: ['exe'] }, { name: 'All files', extensions: ['*'] }]
        : [{ name: 'All files', extensions: ['*'] }],
    properties: ['openFile'],
  });
  return !result.canceled && result.filePaths.length > 0 ? result.filePaths[0] : null;
});

ipcMain.handle('select-game-dir', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select game directory',
    properties: ['openDirectory', 'createDirectory'],
  });
  return !result.canceled && result.filePaths.length > 0 ? result.filePaths[0] : null;
});

ipcMain.handle('open-path', async (_e, target: string) => {
  if (!target || !fs.existsSync(target)) return 'Path does not exist';
  return shell.openPath(target);
});

/* ----------------------------------- java ---------------------------------- */

ipcMain.handle('detect-javas', async (_e, gameDir?: string): Promise<JavaInfo[]> => {
  return detectJavas(path.join(gameDir || DEFAULT_GAME_DIR, 'runtime'));
});

ipcMain.handle('test-java', async (_e, javaPath: string) => {
  try {
    if (!javaPath || !fs.existsSync(javaPath)) return { ok: false, error: 'File does not exist' };
    const out = await runJavaVersion(javaPath);
    const parsed = parseJavaVersion(out);
    if (!parsed) return { ok: false, error: 'Could not parse Java version' };
    return { ok: true, version: parsed.version, major: parsed.major };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to run Java' };
  }
});

/* --------------------------------- versions -------------------------------- */

ipcMain.handle('get-installed-versions', (_e, gameDir?: string) => {
  return getInstalledVersions(gameDir || DEFAULT_GAME_DIR);
});

ipcMain.handle('install-version', async (_e, opts: { gameDir?: string; version: string }) => {
  const gameDir = opts.gameDir || DEFAULT_GAME_DIR;
  try {
    await installVersion(gameDir, opts.version, (p: InstallProgress) => send('install-progress', p));
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
});

ipcMain.handle('uninstall-version', (_e, opts: { gameDir?: string; version: string }) => {
  try {
    uninstallVersion(opts.gameDir || DEFAULT_GAME_DIR, opts.version);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
});

ipcMain.handle('get-version-details', async (_e, opts: { gameDir?: string; version: string }) => {
  try {
    const gameDir = opts.gameDir || DEFAULT_GAME_DIR;
    const entry = await findVersion(opts.version).catch(() => null);
    const json = await getVersionJson(opts.version, gameDir);
    return {
      success: true,
      details: {
        id: json.id,
        type: json.type,
        releaseTime: entry?.releaseTime ?? (json as any).releaseTime ?? '',
        mainClass: json.mainClass,
        javaMajor: json.javaVersion?.majorVersion ?? 8,
        javaComponent: json.javaVersion?.component ?? 'jre-legacy',
        assets: json.assets,
        assetIndexSize: json.assetIndex?.totalSize ?? 0,
        clientSize: json.downloads?.client?.size ?? 0,
        librariesCount: json.libraries?.length ?? 0,
        installed: isVersionInstalled(gameDir, opts.version),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
});

ipcMain.handle('refresh-manifest', async () => {
  try {
    const manifest = await getManifest(true);
    return { success: true, latest: manifest.latest };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
});

/** All official Mojang release versions (no snapshots, pre-releases or RC builds). */
ipcMain.handle('get-release-versions', async (_e, force?: boolean) => {
  try {
    const manifest = await getManifest(!!force);
    const versions = manifest.versions
      .filter((v) => v.type === 'release' && !/(?:pre|rc)\d/i.test(v.id))
      .map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime }));
    return { success: true, versions };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
});

/* ----------------------------------- auth ---------------------------------- */

ipcMain.handle('auth-offline', (_e, username: string) => {
  const trimmed = (username || '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(trimmed)) {
    return { success: false, error: 'Username must be 3-16 characters: letters, digits, underscore.' };
  }
  const uuid = offlineUuid(trimmed);
  return {
    success: true,
    profile: { id: uuid, username: trimmed, uuid, accessToken: '0', type: 'offline' },
  };
});

ipcMain.handle(
  'auth-ely',
  async (_e, opts: { username: string; password: string; clientToken?: string; totp?: string }) => {
    try {
      const password = opts.totp ? `${opts.password}:${opts.totp}` : opts.password;
      const session: ElySession = await elyAuthenticate(opts.username.trim(), password, opts.clientToken);
      return { success: true, session };
    } catch (err: any) {
      if (err instanceof ElyAuthError) return { success: false, error: err.message, code: err.code };
      return { success: false, error: err?.message || String(err), code: 'ELY_ERROR' };
    }
  }
);

ipcMain.handle('auth-ely-refresh', async (_e, opts: { accessToken: string; clientToken: string }) => {
  try {
    const session = await elyRefresh(opts.accessToken, opts.clientToken);
    return { success: true, session };
  } catch (err: any) {
    if (err instanceof ElyAuthError) return { success: false, error: err.message, code: err.code };
    return { success: false, error: err?.message || String(err), code: 'ELY_ERROR' };
  }
});

/* ---------------------------------- launch --------------------------------- */

interface LaunchOptions {
  version: string;
  /** Where the version was picked from: 'normal' | 'cheats' | 'installed' (reserved for cheat launch rules). */
  category?: string;
  profile: { type: 'offline' | 'elyby'; username: string; uuid: string; accessToken: string; clientToken?: string };
  gameDir?: string;
  instanceGameDir?: string;
  javaPath?: string;
  memory?: { min: number; max: number };
  jvmArgs?: string;
  resolution?: { width: number; height: number } | null;
  fullscreen?: boolean;
}

ipcMain.handle('launch-game', async (_e, options: LaunchOptions) => {
  if (launchInProgress) return { success: false, error: 'A launch is already in progress.' };
  if (currentGame) return { success: false, error: 'The game is already running.' };
  launchInProgress = true;

  const gameDir = options.gameDir || DEFAULT_GAME_DIR;
  const progress = (phase: string, task: string, percent: number) =>
    send('launch-progress', { phase, task, percent, version: options.version });

  try {
    progress('prepare', 'Preparing', 0);

    // 1. Install game files if needed (0-60%)
    if (!isVersionInstalled(gameDir, options.version)) {
      await installVersion(gameDir, options.version, (p: InstallProgress) => {
        send('install-progress', p);
        progress('install', p.task, p.percent * 0.6);
      });
    }
    const versionJson = await getVersionJson(options.version, gameDir);
    progress('prepare', 'Game files ready', 60);

    // 2. Java (60-75%)
    const requiredMajor = versionJson.javaVersion?.majorVersion ?? 8;
    const java = await ensureJava({
      gameDir,
      cacheDir: cacheDir(),
      requiredMajor,
      preferredPath: options.javaPath || undefined,
      onProgress: (phase, percent, task) => progress('java', `${task}`, 60 + percent * 0.15),
    });
    progress('java', `Java ${java.version} ready`, 75);

    // 3. Ely.by session + authlib-injector (75-90%)
    let profile = { ...options.profile };
    let authlibJar: string | null = null;
    if (profile.type === 'elyby') {
      const clientToken = profile.clientToken || '';
      let valid = await elyValidate(profile.accessToken, clientToken);
      if (!valid && clientToken) {
        try {
          const refreshed = await elyRefresh(profile.accessToken, clientToken);
          profile = { ...profile, accessToken: refreshed.accessToken, uuid: refreshed.uuid, username: refreshed.username };
          send('profile-updated', { uuid: refreshed.uuid, accessToken: refreshed.accessToken, username: refreshed.username });
          valid = true;
        } catch {
          valid = false;
        }
      }
      if (!valid) {
        throw Object.assign(new Error('Ely.by session expired. Please sign in again.'), { code: 'ELY_RELOGIN' });
      }
      authlibJar = await ensureAuthlibInjector(cacheDir(), (percent, task) =>
        progress('authlib', `Downloading ${task}`, 75 + percent * 0.15)
      );
    }
    progress('prepare', 'Launching', 90);

    // 4. Spawn (shared root for libraries/assets, per-instance dir for saves/config)
    const instanceDir = options.instanceGameDir || gameDir;
    const config: LaunchConfig = {
      gameDir,
      instanceDir,
      versionId: options.version,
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
      launcherVersion: app.getVersion(),
    };

    currentGame = spawnGame(config, {
      onLog: (line) => send('game-log', line),
      onExit: (code) => {
        currentGame = null;
        currentGameVersion = null;
        send('game-exit', { code, version: options.version });
      },
    });

    currentGameVersion = options.version;
    send('game-start', { pid: currentGame.pid, version: options.version });
    progress('running', 'Game running', 100);
    return { success: true, pid: currentGame.pid };
  } catch (err: any) {
    const message = err?.message || String(err);
    progress('error', message, 0);
    return { success: false, error: message, code: err?.code };
  } finally {
    launchInProgress = false;
  }
});

ipcMain.handle('stop-game', () => {
  if (currentGame) {
    currentGame.kill();
    return { success: true };
  }
  return { success: false, error: 'No game is running.' };
});

ipcMain.handle('is-game-running', () => ({
  running: !!currentGame,
  version: currentGameVersion,
  pid: currentGame?.pid ?? null,
}));