import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';

export const USER_AGENT = 'BustLauncher/1.0.0';

export async function fetchJson<T = any>(url: string, timeoutMs = 30000): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} — ${url}`);
  return (await res.json()) as T;
}

export function sha1FileSync(file: string): string {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}

export interface DownloadOptions {
  sha1?: string;
  size?: number;
  onProgress?: (received: number, total: number | undefined) => void;
  retries?: number;
}

export function fileMatches(file: string, opts: { sha1?: string; size?: number }): boolean {
  try {
    if (!fs.existsSync(file)) return false;
    if (opts.size !== undefined && fs.statSync(file).size !== opts.size) return false;
    if (opts.sha1 && sha1FileSync(file) !== opts.sha1) return false;
    return true;
  } catch {
    return false;
  }
}

/** Download a file with SHA1/size verification, atomic rename and retries. */
export async function downloadFile(url: string, dest: string, opts: DownloadOptions = {}): Promise<void> {
  if (fileMatches(dest, opts)) {
    const size = opts.size ?? fs.statSync(dest).size;
    opts.onProgress?.(size, size);
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const retries = opts.retries ?? 2;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const part = dest + '.part';
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} — ${url}`);
      const headerLen = res.headers.get('content-length');
      const total = opts.size ?? (headerLen ? Number(headerLen) : undefined);
      let received = 0;
      const counter = new Transform({
        transform(chunk, _enc, cb) {
          received += chunk.length;
          opts.onProgress?.(received, total);
          cb(null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(res.body as any), counter, fs.createWriteStream(part));
      if (opts.sha1 && sha1FileSync(part) !== opts.sha1) {
        throw new Error(`SHA1 mismatch — ${url}`);
      }
      fs.renameSync(part, dest);
      return;
    } catch (err) {
      lastErr = err;
      try { fs.rmSync(part, { force: true }); } catch { /* ignore */ }
      if (attempt < retries) await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/** Run async tasks with a concurrency limit. */
export async function mapLimit<T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>): Promise<void> {
  let idx = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      await fn(items[i], i);
    }
  });
  await Promise.all(workers);
}