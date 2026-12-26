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
exports.MANIFEST_URL = void 0;
exports.getManifest = getManifest;
exports.findVersion = findVersion;
exports.getVersionJson = getVersionJson;
exports.downloadClientJar = downloadClientJar;
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const http_1 = require("./http");
exports.MANIFEST_URL = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json';
let cachedManifest = null;
let cacheTime = 0;
const CACHE_TTL = 1000 * 60 * 30; // 30 minutes
async function getManifest(force = false) {
    const now = Date.now();
    if (!force && cachedManifest && now - cacheTime < CACHE_TTL)
        return cachedManifest;
    const manifest = await (0, http_1.fetchJson)(exports.MANIFEST_URL);
    cachedManifest = manifest;
    cacheTime = now;
    return manifest;
}
async function findVersion(id) {
    const manifest = await getManifest();
    const found = manifest.versions.find((v) => v.id === id);
    if (!found)
        throw new Error(`Version "${id}" was not found in the Mojang manifest.`);
    return found;
}
/** Fetch and cache the full version JSON for a given version id. */
async function getVersionJson(id, gameDir) {
    const dir = path.join(gameDir, 'versions', id);
    const file = path.join(dir, `${id}.json`);
    if (fs.existsSync(file)) {
        try {
            return JSON.parse(fs.readFileSync(file, 'utf-8'));
        }
        catch {
            // fall through and re-download
        }
    }
    const entry = await findVersion(id);
    const json = await (0, http_1.fetchJson)(entry.url);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(json, null, 2));
    return json;
}
/** Download the client jar for a version. */
async function downloadClientJar(json, gameDir, onProgress) {
    const dir = path.join(gameDir, 'versions', json.id);
    const dest = path.join(dir, `${json.id}.jar`);
    await (0, http_1.downloadFile)(json.downloads.client.url, dest, {
        sha1: json.downloads.client.sha1,
        size: json.downloads.client.size,
        onProgress,
    });
    return dest;
}
//# sourceMappingURL=manifest.js.map