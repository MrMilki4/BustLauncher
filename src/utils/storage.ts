import { AuthProfile, GameSettings, Instance } from '../types';

const STORAGE_KEYS = {
  PROFILES: 'bustlauncher_profiles',
  ACTIVE_PROFILE: 'bustlauncher_active_profile',
  SETTINGS: 'bustlauncher_settings',
  INSTANCES: 'bustlauncher_instances',
} as const;

export const DEFAULT_JVM_ARGS =
  '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20 -XX:G1HeapWastePercent=5 -XX:G1MixedGCCountTarget=4 -XX:InitiatingHeapOccupancyPercent=15 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:SurvivorRatio=32 -XX:+PerfDisableSharedMem -XX:MaxTenuringThreshold=1';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full / unavailable — ignore
  }
}

/* --------------------------------- profiles -------------------------------- */

export function getProfiles(): AuthProfile[] {
  return read<AuthProfile[]>(STORAGE_KEYS.PROFILES, []);
}

export function saveProfiles(profiles: AuthProfile[]): void {
  write(STORAGE_KEYS.PROFILES, profiles);
}

export function upsertProfile(profile: AuthProfile): AuthProfile[] {
  const profiles = getProfiles();
  const index = profiles.findIndex((p) => p.id === profile.id && p.type === profile.type);
  if (index >= 0) profiles[index] = profile;
  else profiles.unshift(profile);
  saveProfiles(profiles);
  return profiles;
}

export function removeProfile(id: string): AuthProfile[] {
  const profiles = getProfiles().filter((p) => p.id !== id);
  saveProfiles(profiles);
  return profiles;
}

export function getActiveProfileId(): string | null {
  return read<string | null>(STORAGE_KEYS.ACTIVE_PROFILE, null);
}

export function setActiveProfileId(id: string | null): void {
  if (id) write(STORAGE_KEYS.ACTIVE_PROFILE, id);
  else localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROFILE);
}

/* --------------------------------- settings -------------------------------- */

export function getDefaultSettings(): GameSettings {
  return {
    javaPath: '',
    memory: { min: 1024, max: 4096 },
    gameDir: '',
    resolution: { width: 854, height: 480 },
    fullscreen: false,
    jvmArgs: DEFAULT_JVM_ARGS,
    language: 'ru',
    minimizeOnLaunch: true,
    showConsole: false,
  };
}

export function getSettings(): GameSettings {
  const defaults = getDefaultSettings();
  const stored = read<Partial<GameSettings> & { memory?: number | { min: number; max: number }; closeOnLaunch?: boolean }>(
    STORAGE_KEYS.SETTINGS,
    {}
  );
  const merged: GameSettings = { ...defaults, ...stored, memory: defaults.memory, resolution: { ...defaults.resolution, ...(stored.resolution || {}) } };
  // Migrate legacy shapes
  if (typeof stored.memory === 'number') {
    merged.memory = { min: 1024, max: stored.memory };
  } else if (stored.memory && typeof stored.memory === 'object') {
    merged.memory = { min: stored.memory.min ?? 1024, max: stored.memory.max ?? 4096 };
  }
  if (stored.closeOnLaunch !== undefined && stored.minimizeOnLaunch === undefined) {
    merged.minimizeOnLaunch = stored.closeOnLaunch;
  }
  if (merged.language !== 'en' && merged.language !== 'ru') merged.language = 'ru';
  return merged;
}

export function saveSettings(settings: GameSettings): void {
  write(STORAGE_KEYS.SETTINGS, settings);
}

/* -------------------------------- instances -------------------------------- */

export function getInstances(): Instance[] {
  return read<Instance[]>(STORAGE_KEYS.INSTANCES, []);
}

export function saveInstances(instances: Instance[]): void {
  write(STORAGE_KEYS.INSTANCES, instances);
}

export function addInstance(instance: Instance): Instance[] {
  const instances = getInstances();
  instances.unshift(instance);
  saveInstances(instances);
  return instances;
}

export function updateInstance(id: string, patch: Partial<Instance>): Instance[] {
  const instances = getInstances().map((i) => (i.id === id ? { ...i, ...patch } : i));
  saveInstances(instances);
  return instances;
}

export function removeInstance(id: string): Instance[] {
  const instances = getInstances().filter((i) => i.id !== id);
  saveInstances(instances);
  return instances;
}