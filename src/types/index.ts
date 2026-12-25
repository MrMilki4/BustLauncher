export interface MinecraftVersion {
  id: string;
  name: string;
  type: 'release' | 'snapshot';
  releaseTime: string;
  javaMajor: number;
}

export type VersionCategory = 'normal' | 'cheats' | 'installed';

export interface ReleaseVersionInfo {
  id: string;
  type: string;
  releaseTime: string;
}

export interface AuthProfile {
  id: string;
  username: string;
  uuid: string;
  accessToken: string;
  clientToken?: string;
  type: 'offline' | 'elyby';
  skinUrl?: string;
}

export interface ElySession {
  accessToken: string;
  clientToken: string;
  uuid: string;
  username: string;
}

export interface GameSettings {
  javaPath: string;
  memory: { min: number; max: number };
  gameDir: string;
  resolution: { width: number; height: number };
  fullscreen: boolean;
  jvmArgs: string;
  language: 'en' | 'ru';
  minimizeOnLaunch: boolean;
  showConsole: boolean;
}

export interface Instance {
  id: string;
  name: string;
  version: string;
  /** Custom game directory; empty string means the shared default. */
  gameDir: string;
  createdAt: number;
  lastPlayed?: number;
  /** Accumulated play time in milliseconds. */
  playTime: number;
}

export interface JavaInfo {
  path: string;
  major: number;
  version: string;
}

export interface InstallProgress {
  version: string;
  phase: string;
  task: string;
  percent: number;
}

export interface LaunchProgress {
  version?: string;
  phase: string;
  task: string;
  percent: number;
}

export interface VersionDetails {
  id: string;
  type: string;
  releaseTime: string;
  mainClass: string;
  javaMajor: number;
  javaComponent: string;
  assets: string;
  assetIndexSize: number;
  clientSize: number;
  librariesCount: number;
  installed: boolean;
}

export interface LaunchOptions {
  version: string;
  category?: string;
  profile: AuthProfile;
  gameDir?: string;
  instanceGameDir?: string;
  javaPath?: string;
  memory?: { min: number; max: number };
  jvmArgs?: string;
  resolution?: { width: number; height: number } | null;
  fullscreen?: boolean;
}