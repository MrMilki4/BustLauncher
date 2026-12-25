import * as crypto from 'crypto';

/**
 * Ely.by Yggdrasil-compatible authentication.
 * Docs: https://docs.ely.by/en/minecraft-auth.html
 *
 * Login/refresh/validate live on authserver.ely.by/auth/*.
 * In-game session/skin redirection is handled by authlib-injector with the
 * `ely.by` shorthand (resolved via the X-Authlib-Injector-Api-Location header
 * to https://account.ely.by/api/authlib-injector).
 */
export const ELY_AUTH_BASE = 'https://authserver.ely.by';
export const ELY_AUTHLIB_PARAM = 'ely.by';

export class ElyAuthError extends Error {
  code: string;
  status?: number;
  constructor(message: string, code = 'ELY_ERROR', status?: number) {
    super(message);
    this.name = 'ElyAuthError';
    this.code = code;
    this.status = status;
  }
}

async function elyPost(endpoint: string, body: Record<string, unknown>): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${ELY_AUTH_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'BustLauncher/1.0.0' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  } catch (err: any) {
    throw new ElyAuthError(`Cannot reach Ely.by: ${err?.message || 'network error'}`, 'ELY_NETWORK');
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) {
    const message: string = data?.errorMessage || data?.error || `Ely.by error (HTTP ${res.status})`;
    if (/two factor/i.test(message)) throw new ElyAuthError(message, 'ELY_2FA', res.status);
    throw new ElyAuthError(message, data?.error || 'ELY_ERROR', res.status);
  }
  return data;
}

function dashUuid(id: string): string {
  const h = id.replace(/-/g, '');
  if (h.length !== 32) return id;
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Standard vanilla offline UUID: UUIDv3 of "OfflinePlayer:<name>". */
export function offlineUuid(username: string): string {
  const md5 = crypto.createHash('md5').update('OfflinePlayer:' + username, 'utf8').digest();
  md5[6] = (md5[6] & 0x0f) | 0x30; // version 3
  md5[8] = (md5[8] & 0x3f) | 0x80; // IETF variant
  const h = md5.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export interface ElySession {
  accessToken: string;
  clientToken: string;
  uuid: string;
  username: string;
}

/**
 * Authenticate with username/email + password.
 * For 2FA-protected accounts pass password as "password:totp" (Ely.by convention),
 * or catch code ELY_2FA and retry with the token appended.
 */
export async function elyAuthenticate(username: string, password: string, clientToken?: string): Promise<ElySession> {
  const ct = clientToken || crypto.randomUUID().replace(/-/g, '');
  const data = await elyPost('/auth/authenticate', {
    agent: { name: 'Minecraft', version: 1 },
    username,
    password,
    clientToken: ct,
    requestUser: true,
  });
  const profile = data?.selectedProfile || data?.availableProfiles?.[0];
  if (!profile) throw new ElyAuthError('This Ely.by account has no Minecraft profile.', 'ELY_NO_PROFILE');
  return {
    accessToken: data.accessToken,
    clientToken: data.clientToken || ct,
    uuid: dashUuid(profile.id),
    username: profile.name,
  };
}

/** Refresh an existing token pair (preferred over storing passwords). */
export async function elyRefresh(accessToken: string, clientToken: string): Promise<ElySession> {
  const data = await elyPost('/auth/refresh', { accessToken, clientToken, requestUser: true });
  const profile = data?.selectedProfile;
  if (!profile) throw new ElyAuthError('Token refresh returned no profile.', 'ELY_NO_PROFILE');
  return {
    accessToken: data.accessToken,
    clientToken: data.clientToken || clientToken,
    uuid: dashUuid(profile.id),
    username: profile.name,
  };
}

export async function elyValidate(accessToken: string, clientToken: string): Promise<boolean> {
  try {
    await elyPost('/auth/validate', { accessToken, clientToken });
    return true;
  } catch {
    return false;
  }
}

/** Skin URL on the Ely.by skin system (may 404/500 when the user has no skin). */
export function elySkinUrl(username: string): string {
  return `https://skinsystem.ely.by/skins/${encodeURIComponent(username)}.png`;
}