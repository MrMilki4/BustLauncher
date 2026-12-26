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
exports.USER_AGENT = void 0;
exports.fetchJson = fetchJson;
exports.sha1FileSync = sha1FileSync;
exports.fileMatches = fileMatches;
exports.downloadFile = downloadFile;
exports.mapLimit = mapLimit;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto = __importStar(require("crypto"));
const stream_1 = require("stream");
const promises_1 = require("stream/promises");
exports.USER_AGENT = 'BustLauncher/1.0.0';
async function fetchJson(url, timeoutMs = 30000) {
    const res = await fetch(url, {
        headers: { 'User-Agent': exports.USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
    });
    if (!res.ok)
        throw new Error(`HTTP ${res.status} ${res.statusText} — ${url}`);
    return (await res.json());
}
function sha1FileSync(file) {
    return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}
function fileMatches(file, opts) {
    try {
        if (!fs.existsSync(file))
            return false;
        if (opts.size !== undefined && fs.statSync(file).size !== opts.size)
            return false;
        if (opts.sha1 && sha1FileSync(file) !== opts.sha1)
            return false;
        return true;
    }
    catch {
        return false;
    }
}
/** Download a file with SHA1/size verification, atomic rename and retries. */
async function downloadFile(url, dest, opts = {}) {
    if (fileMatches(dest, opts)) {
        const size = opts.size ?? fs.statSync(dest).size;
        opts.onProgress?.(size, size);
        return;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const retries = opts.retries ?? 2;
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
        const part = dest + '.part';
        try {
            const res = await fetch(url, { headers: { 'User-Agent': exports.USER_AGENT }, redirect: 'follow' });
            if (!res.ok || !res.body)
                throw new Error(`HTTP ${res.status} — ${url}`);
            const headerLen = res.headers.get('content-length');
            const total = opts.size ?? (headerLen ? Number(headerLen) : undefined);
            let received = 0;
            const counter = new stream_1.Transform({
                transform(chunk, _enc, cb) {
                    received += chunk.length;
                    opts.onProgress?.(received, total);
                    cb(null, chunk);
                },
            });
            await (0, promises_1.pipeline)(stream_1.Readable.fromWeb(res.body), counter, fs.createWriteStream(part));
            if (opts.sha1 && sha1FileSync(part) !== opts.sha1) {
                throw new Error(`SHA1 mismatch — ${url}`);
            }
            fs.renameSync(part, dest);
            return;
        }
        catch (err) {
            lastErr = err;
            try {
                fs.rmSync(part, { force: true });
            }
            catch { /* ignore */ }
            if (attempt < retries)
                await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
/** Run async tasks with a concurrency limit. */
async function mapLimit(items, limit, fn) {
    let idx = 0;
    const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
        while (idx < items.length) {
            const i = idx++;
            await fn(items[i], i);
        }
    });
    await Promise.all(workers);
}
//# sourceMappingURL=http.js.map