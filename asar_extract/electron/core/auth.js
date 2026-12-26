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
exports.ElyAuthError = exports.ELY_AUTHLIB_PARAM = exports.ELY_AUTH_BASE = void 0;
exports.offlineUuid = offlineUuid;
exports.elyAuthenticate = elyAuthenticate;
exports.elyRefresh = elyRefresh;
exports.elyValidate = elyValidate;
exports.elySkinUrl = elySkinUrl;
const crypto = __importStar(require("crypto"));
/**
 * Ely.by Yggdrasil-compatible authentication.
 * Docs: https://docs.ely.by/en/minecraft-auth.html
 *
 * Login/refresh/validate live on authserver.ely.by/auth/*.
 * In-game session/skin redirection is handled by authlib-injector with the
 * `ely.by` shorthand (resolved via the X-Authlib-Injector-Api-Location header
 * to https://account.ely.by/api/authlib-injector).
 */
exports.ELY_AUTH_BASE = 'https://authserver.ely.by';
exports.ELY_AUTHLIB_PARAM = 'ely.by';
class ElyAuthError extends Error {
    code;
    status;
    constructor(message, code = 'ELY_ERROR', status) {
        super(message);
        this.name = 'ElyAuthError';
        this.code = code;
        this.status = status;
    }
}
exports.ElyAuthError = ElyAuthError;
async function elyPost(endpoint, body) {
    let res;
    try {
        res = await fetch(`${exports.ELY_AUTH_BASE}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'BustLauncher/1.0.0' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(30000),
        });
    }
    catch (err) {
        throw new ElyAuthError(`Cannot reach Ely.by: ${err?.message || 'network error'}`, 'ELY_NETWORK');
    }
    const text = await res.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    }
    catch {
        /* non-JSON response */
    }
    if (!res.ok) {
        const message = data?.errorMessage || data?.error || `Ely.by error (HTTP ${res.status})`;
        if (/two factor/i.test(message))
            throw new ElyAuthError(message, 'ELY_2FA', res.status);
        throw new ElyAuthError(message, data?.error || 'ELY_ERROR', res.status);
    }
    return data;
}
function dashUuid(id) {
    const h = id.replace(/-/g, '');
    if (h.length !== 32)
        return id;
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
/** Standard vanilla offline UUID: UUIDv3 of "OfflinePlayer:<name>". */
function offlineUuid(username) {
    const md5 = crypto.createHash('md5').update('OfflinePlayer:' + username, 'utf8').digest();
    md5[6] = (md5[6] & 0x0f) | 0x30; // version 3
    md5[8] = (md5[8] & 0x3f) | 0x80; // IETF variant
    const h = md5.toString('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
/**
 * Authenticate with username/email + password.
 * For 2FA-protected accounts pass password as "password:totp" (Ely.by convention),
 * or catch code ELY_2FA and retry with the token appended.
 */
async function elyAuthenticate(username, password, clientToken) {
    const ct = clientToken || crypto.randomUUID().replace(/-/g, '');
    const data = await elyPost('/auth/authenticate', {
        agent: { name: 'Minecraft', version: 1 },
        username,
        password,
        clientToken: ct,
        requestUser: true,
    });
    const profile = data?.selectedProfile || data?.availableProfiles?.[0];
    if (!profile)
        throw new ElyAuthError('This Ely.by account has no Minecraft profile.', 'ELY_NO_PROFILE');
    return {
        accessToken: data.accessToken,
        clientToken: data.clientToken || ct,
        uuid: dashUuid(profile.id),
        username: profile.name,
    };
}
/** Refresh an existing token pair (preferred over storing passwords). */
async function elyRefresh(accessToken, clientToken) {
    const data = await elyPost('/auth/refresh', { accessToken, clientToken, requestUser: true });
    const profile = data?.selectedProfile;
    if (!profile)
        throw new ElyAuthError('Token refresh returned no profile.', 'ELY_NO_PROFILE');
    return {
        accessToken: data.accessToken,
        clientToken: data.clientToken || clientToken,
        uuid: dashUuid(profile.id),
        username: profile.name,
    };
}
async function elyValidate(accessToken, clientToken) {
    try {
        await elyPost('/auth/validate', { accessToken, clientToken });
        return true;
    }
    catch {
        return false;
    }
}
/** Skin URL on the Ely.by skin system (may 404/500 when the user has no skin). */
function elySkinUrl(username) {
    return `https://skinsystem.ely.by/skins/${encodeURIComponent(username)}.png`;
}
//# sourceMappingURL=auth.js.map