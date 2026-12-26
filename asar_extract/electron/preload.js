"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
function subscribe(channel, callback) {
    const listener = (_event, payload) => callback(payload);
    electron_1.ipcRenderer.on(channel, listener);
    return () => {
        electron_1.ipcRenderer.removeListener(channel, listener);
    };
}
const api = {
    // Window controls
    minimizeWindow: () => electron_1.ipcRenderer.invoke('window-minimize'),
    maximizeWindow: () => electron_1.ipcRenderer.invoke('window-maximize'),
    closeWindow: () => electron_1.ipcRenderer.invoke('window-close'),
    isMaximized: () => electron_1.ipcRenderer.invoke('window-is-maximized'),
    // Paths & dialogs
    getDefaultGameDir: () => electron_1.ipcRenderer.invoke('get-default-game-dir'),
    getAppVersion: () => electron_1.ipcRenderer.invoke('get-app-version'),
    selectJavaPath: () => electron_1.ipcRenderer.invoke('select-java-path'),
    selectGameDir: () => electron_1.ipcRenderer.invoke('select-game-dir'),
    openPath: (target) => electron_1.ipcRenderer.invoke('open-path', target),
    // Java
    detectJavas: (gameDir) => electron_1.ipcRenderer.invoke('detect-javas', gameDir),
    testJava: (javaPath) => electron_1.ipcRenderer.invoke('test-java', javaPath),
    // Versions
    getInstalledVersions: (gameDir) => electron_1.ipcRenderer.invoke('get-installed-versions', gameDir),
    installVersion: (opts) => electron_1.ipcRenderer.invoke('install-version', opts),
    installQuiltVersion: (opts) => electron_1.ipcRenderer.invoke('install-quilt-version', opts),
    uninstallVersion: (opts) => electron_1.ipcRenderer.invoke('uninstall-version', opts),
    getVersionDetails: (opts) => electron_1.ipcRenderer.invoke('get-version-details', opts),
    refreshManifest: () => electron_1.ipcRenderer.invoke('refresh-manifest'),
    getReleaseVersions: (force) => electron_1.ipcRenderer.invoke('get-release-versions', force),
    // Auth
    authOffline: (username) => electron_1.ipcRenderer.invoke('auth-offline', username),
    authEly: (opts) => electron_1.ipcRenderer.invoke('auth-ely', opts),
    authElyRefresh: (opts) => electron_1.ipcRenderer.invoke('auth-ely-refresh', opts),
    // Launch
    launchGame: (options) => electron_1.ipcRenderer.invoke('launch-game', options),
    stopGame: () => electron_1.ipcRenderer.invoke('stop-game'),
    isGameRunning: () => electron_1.ipcRenderer.invoke('is-game-running'),
    // Events
    onInstallProgress: (callback) => subscribe('install-progress', callback),
    onLaunchProgress: (callback) => subscribe('launch-progress', callback),
    onGameLog: (callback) => subscribe('game-log', callback),
    onGameStart: (callback) => subscribe('game-start', callback),
    onGameExit: (callback) => subscribe('game-exit', callback),
    onProfileUpdated: (callback) => subscribe('profile-updated', callback),
};
electron_1.contextBridge.exposeInMainWorld('electronAPI', api);
//# sourceMappingURL=preload.js.map