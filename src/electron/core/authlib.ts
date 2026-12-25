import * as fs from 'fs';
import * as path from 'path';
import { downloadFile, fetchJson } from './http';

const FALLBACK_URL =
  'https://github.com/yushijinhun/authlib-injector/releases/download/v1.2.8/authlib-injector-1.2.8.jar';
const RELEASE_API = 'https://api.github.com/repos/yushijinhun/authlib-injector/releases/latest';

/**
 * Ensure authlib-injector.jar is available (cached in cacheDir).
 * Used as -javaagent:<jar>=ely.by for Ely.by accounts.
 */
export async function ensureAuthlibInjector(
  cacheDir: string,
  onProgress?: (percent: number, task: string) => void
): Promise<string> {
  const dest = path.join(cacheDir, 'authlib-injector.jar');
  if (fs.existsSync(dest) && fs.statSync(dest).size > 100_000) return dest;

  let url = FALLBACK_URL;
  try {
    const release = await fetchJson<any>(RELEASE_API, 15000);
    const asset = (release?.assets || []).find((a: any) => typeof a.name === 'string' && a.name.endsWith('.jar'));
    if (asset?.browser_download_url) url = asset.browser_download_url;
  } catch {
    // GitHub API unavailable — use the pinned release
  }

  await downloadFile(url, dest, {
    onProgress: (r, t) => onProgress?.(t ? (r / t) * 100 : 0, 'authlib-injector'),
  });
  return dest;
}