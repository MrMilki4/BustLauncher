import type {
  AuthProfile,
  ElySession,
  InstallProgress,
  JavaInfo,
  LaunchOptions,
  LaunchProgress,
  ReleaseVersionInfo,
  VersionDetails,
} from './index';

export interface IElectronAPI {
  minimizeWindow(): Promise<void>;
  maximizeWindow(): Promise<void>;
  closeWindow(): Promise<void>;
  isMaximized(): Promise<boolean>;

  getDefaultGameDir(): Promise<string>;
  getAppVersion(): Promise<string>;
  selectJavaPath(): Promise<string | null>;
  selectGameDir(): Promise<string | null>;
  openPath(target: string): Promise<string>;

  detectJavas(gameDir?: string): Promise<JavaInfo[]>;
  testJava(javaPath: string): Promise<{ ok: boolean; version?: string; major?: number; error?: string }>;

  getInstalledVersions(gameDir?: string): Promise<string[]>;
  installVersion(opts: { gameDir?: string; version: string }): Promise<{ success: boolean; error?: string }>;
  uninstallVersion(opts: { gameDir?: string; version: string }): Promise<{ success: boolean; error?: string }>;
  getVersionDetails(opts: { gameDir?: string; version: string }): Promise<{ success: boolean; details?: VersionDetails; error?: string }>;
  refreshManifest(): Promise<{ success: boolean; latest?: { release: string; snapshot: string }; error?: string }>;
  getReleaseVersions(force?: boolean): Promise<{ success: boolean; versions?: ReleaseVersionInfo[]; error?: string }>;

  authOffline(username: string): Promise<{ success: boolean; profile?: AuthProfile; error?: string }>;
  authEly(opts: { username: string; password: string; clientToken?: string; totp?: string }): Promise<{ success: boolean; session?: ElySession; error?: string; code?: string }>;
  authElyRefresh(opts: { accessToken: string; clientToken: string }): Promise<{ success: boolean; session?: ElySession; error?: string; code?: string }>;

  launchGame(options: LaunchOptions): Promise<{ success: boolean; pid?: number; error?: string; code?: string }>;
  stopGame(): Promise<{ success: boolean; error?: string }>;
  isGameRunning(): Promise<{ running: boolean; version: string | null; pid: number | null }>;

  onInstallProgress(callback: (progress: InstallProgress) => void): () => void;
  onLaunchProgress(callback: (progress: LaunchProgress) => void): () => void;
  onGameLog(callback: (line: string) => void): () => void;
  onGameStart(callback: (info: { pid: number; version: string }) => void): () => void;
  onGameExit(callback: (info: { code: number | null; version: string }) => void): () => void;
  onProfileUpdated(callback: (info: { uuid: string; accessToken: string; username: string }) => void): () => void;
}

declare global {
  interface Window {
    electronAPI?: IElectronAPI;
  }
}