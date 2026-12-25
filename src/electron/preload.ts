import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';

type Unsubscribe = () => void;

function subscribe<T>(channel: string, callback: (payload: T) => void): Unsubscribe {
  const listener = (_event: IpcRendererEvent, payload: T) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api = {
  // Window controls
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window-minimize'),
  maximizeWindow: (): Promise<void> => ipcRenderer.invoke('window-maximize'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('window-close'),
  isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window-is-maximized'),

  // Paths & dialogs
  getDefaultGameDir: (): Promise<string> => ipcRenderer.invoke('get-default-game-dir'),
  getAppVersion: (): Promise<string> => ipcRenderer.invoke('get-app-version'),
  selectJavaPath: (): Promise<string | null> => ipcRenderer.invoke('select-java-path'),
  selectGameDir: (): Promise<string | null> => ipcRenderer.invoke('select-game-dir'),
  openPath: (target: string): Promise<string> => ipcRenderer.invoke('open-path', target),

  // Java
  detectJavas: (gameDir?: string): Promise<any[]> => ipcRenderer.invoke('detect-javas', gameDir),
  testJava: (javaPath: string): Promise<{ ok: boolean; version?: string; major?: number; error?: string }> =>
    ipcRenderer.invoke('test-java', javaPath),

  // Versions
  getInstalledVersions: (gameDir?: string): Promise<string[]> => ipcRenderer.invoke('get-installed-versions', gameDir),
  installVersion: (opts: { gameDir?: string; version: string }): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke('install-version', opts),
  uninstallVersion: (opts: { gameDir?: string; version: string }): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke('uninstall-version', opts),
  getVersionDetails: (opts: { gameDir?: string; version: string }): Promise<{ success: boolean; details?: any; error?: string }> =>
    ipcRenderer.invoke('get-version-details', opts),
  refreshManifest: (): Promise<{ success: boolean; latest?: { release: string; snapshot: string }; error?: string }> =>
    ipcRenderer.invoke('refresh-manifest'),
  getReleaseVersions: (force?: boolean): Promise<{ success: boolean; versions?: { id: string; type: string; releaseTime: string }[]; error?: string }> =>
    ipcRenderer.invoke('get-release-versions', force),

  // Auth
  authOffline: (username: string): Promise<{ success: boolean; profile?: any; error?: string }> =>
    ipcRenderer.invoke('auth-offline', username),
  authEly: (opts: { username: string; password: string; clientToken?: string; totp?: string }): Promise<{ success: boolean; session?: any; error?: string; code?: string }> =>
    ipcRenderer.invoke('auth-ely', opts),
  authElyRefresh: (opts: { accessToken: string; clientToken: string }): Promise<{ success: boolean; session?: any; error?: string; code?: string }> =>
    ipcRenderer.invoke('auth-ely-refresh', opts),

  // Launch
  launchGame: (options: any): Promise<{ success: boolean; pid?: number; error?: string; code?: string }> =>
    ipcRenderer.invoke('launch-game', options),
  stopGame: (): Promise<{ success: boolean; error?: string }> => ipcRenderer.invoke('stop-game'),
  isGameRunning: (): Promise<{ running: boolean; version: string | null; pid: number | null }> =>
    ipcRenderer.invoke('is-game-running'),

  // Events
  onInstallProgress: (callback: (progress: any) => void): Unsubscribe => subscribe('install-progress', callback),
  onLaunchProgress: (callback: (progress: any) => void): Unsubscribe => subscribe('launch-progress', callback),
  onGameLog: (callback: (line: string) => void): Unsubscribe => subscribe<string>('game-log', callback),
  onGameStart: (callback: (info: { pid: number; version: string }) => void): Unsubscribe => subscribe('game-start', callback),
  onGameExit: (callback: (info: { code: number | null; version: string }) => void): Unsubscribe => subscribe('game-exit', callback),
  onProfileUpdated: (callback: (info: { uuid: string; accessToken: string; username: string }) => void): Unsubscribe =>
    subscribe('profile-updated', callback),
};

contextBridge.exposeInMainWorld('electronAPI', api);

export type ElectronAPI = typeof api;