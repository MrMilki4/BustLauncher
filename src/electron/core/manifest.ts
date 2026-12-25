import * as path from 'path';
import * as fs from 'fs';
import { fetchJson, downloadFile } from './http';

export const MANIFEST_URL = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json';

export interface ManifestVersion {
  id: string;
  type: string;
  url: string;
  time: string;
  releaseTime: string;
  sha1: string;
}

export interface VersionManifest {
  latest: { release: string; snapshot: string };
  versions: ManifestVersion[];
}

let cachedManifest: VersionManifest | null = null;
let cacheTime = 0;
const CACHE_TTL = 1000 * 60 * 30; // 30 minutes

export async function getManifest(force = false): Promise<VersionManifest> {
  const now = Date.now();
  if (!force && cachedManifest && now - cacheTime < CACHE_TTL) return cachedManifest;
  const manifest = await fetchJson<VersionManifest>(MANIFEST_URL);
  cachedManifest = manifest;
  cacheTime = now;
  return manifest;
}

export async function findVersion(id: string): Promise<ManifestVersion> {
  const manifest = await getManifest();
  const found = manifest.versions.find((v) => v.id === id);
  if (!found) throw new Error(`Version "${id}" was not found in the Mojang manifest.`);
  return found;
}

export interface VersionJson {
  id: string;
  type: string;
  mainClass: string;
  assets: string;
  assetIndex: { id: string; url: string; sha1: string; size: number; totalSize: number };
  downloads: {
    client: { url: string; sha1: string; size: number };
    client_mappings?: { url: string; sha1: string; size: number };
  };
  libraries: VersionLibrary[];
  arguments?: { game: any[]; jvm: any[] };
  minecraftArguments?: string;
  javaVersion?: { component: string; majorVersion: number };
  logging?: { client?: { argument: string; file: { id: string; url: string; sha1: string; size: number }; type: string } };
  inheritsFrom?: string;
}

export interface VersionLibrary {
  name: string;
  downloads?: {
    artifact?: { path: string; url: string; sha1: string; size: number };
    classifiers?: Record<string, { path: string; url: string; sha1: string; size: number }>;
  };
  natives?: Record<string, string>;
  rules?: any[];
  url?: string;
}

/** Fetch and cache the full version JSON for a given version id. */
export async function getVersionJson(id: string, gameDir: string): Promise<VersionJson> {
  const dir = path.join(gameDir, 'versions', id);
  const file = path.join(dir, `${id}.json`);
  if (fs.existsSync(file)) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf-8')) as VersionJson;
    } catch {
      // fall through and re-download
    }
  }
  const entry = await findVersion(id);
  const json = await fetchJson<VersionJson>(entry.url);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(json, null, 2));
  return json;
}

/** Download the client jar for a version. */
export async function downloadClientJar(
  json: VersionJson,
  gameDir: string,
  onProgress?: (received: number, total: number | undefined) => void
): Promise<string> {
  const dir = path.join(gameDir, 'versions', json.id);
  const dest = path.join(dir, `${json.id}.jar`);
  await downloadFile(json.downloads.client.url, dest, {
    sha1: json.downloads.client.sha1,
    size: json.downloads.client.size,
    onProgress,
  });
  return dest;
}