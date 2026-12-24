import { AuthProfile, ElySession } from '../types';
import { offlineUuid } from './md5';

export { offlineUuid };

/** Create an offline profile locally (no network). */
export function createOfflineProfile(username: string): AuthProfile {
  const trimmed = username.trim();
  const uuid = offlineUuid(trimmed);
  return {
    id: uuid,
    username: trimmed,
    uuid,
    accessToken: '0',
    type: 'offline',
  };
}

export function isValidUsername(username: string): boolean {
  return /^[A-Za-z0-9_]{3,16}$/.test(username.trim());
}

/**
 * Authenticate against Ely.by through the Electron main process.
 * Doing it in main avoids renderer CORS restrictions and keeps the
 * Yggdrasil flow in one place. Throws Error with `.code` for 2FA.
 */
export async function authenticateElyBy(
  username: string,
  password: string,
  totp?: string
): Promise<ElySession> {
  if (!window.electronAPI) {
    throw new Error('Ely.by sign-in requires the desktop app.');
  }
  const result = await window.electronAPI.authEly({ username, password, totp });
  if (!result.success || !result.session) {
    const err = new Error(result.error || 'Failed to authenticate with Ely.by');
    (err as any).code = result.code;
    throw err;
  }
  return result.session;
}

export function profileFromElySession(session: ElySession): AuthProfile {
  return {
    id: session.uuid,
    username: session.username,
    uuid: session.uuid,
    accessToken: session.accessToken,
    clientToken: session.clientToken,
    type: 'elyby',
    skinUrl: `https://skinsystem.ely.by/skins/${encodeURIComponent(session.username)}.png`,
  };
}

/** Avatar helper — Ely.by skin head, with a graceful fallback. */
export function avatarUrl(profile: AuthProfile | null | undefined, size = 64): string | undefined {
  if (!profile) return undefined;
  if (profile.type === 'elyby') {
    return `https://skinsystem.ely.by/skins/${encodeURIComponent(profile.username)}.png`;
  }
  return `https://minotar.net/helm/${encodeURIComponent(profile.username)}/${size}`;
}