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
exports.ensureAuthlibInjector = ensureAuthlibInjector;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const http_1 = require("./http");
const FALLBACK_URL = 'https://github.com/yushijinhun/authlib-injector/releases/download/v1.2.8/authlib-injector-1.2.8.jar';
const RELEASE_API = 'https://api.github.com/repos/yushijinhun/authlib-injector/releases/latest';
/**
 * Ensure authlib-injector.jar is available (cached in cacheDir).
 * Used as -javaagent:<jar>=ely.by for Ely.by accounts.
 */
async function ensureAuthlibInjector(cacheDir, onProgress) {
    const dest = path.join(cacheDir, 'authlib-injector.jar');
    if (fs.existsSync(dest) && fs.statSync(dest).size > 100_000)
        return dest;
    let url = FALLBACK_URL;
    try {
        const release = await (0, http_1.fetchJson)(RELEASE_API, 15000);
        const asset = (release?.assets || []).find((a) => typeof a.name === 'string' && a.name.endsWith('.jar'));
        if (asset?.browser_download_url)
            url = asset.browser_download_url;
    }
    catch {
        // GitHub API unavailable — use the pinned release
    }
    await (0, http_1.downloadFile)(url, dest, {
        onProgress: (r, t) => onProgress?.(t ? (r / t) * 100 : 0, 'authlib-injector'),
    });
    return dest;
}
//# sourceMappingURL=authlib.js.map