import { MinecraftVersion } from '../types';

/**
 * The only versions shipped by Bust Launcher.
 * Release dates match the official Mojang version manifest.
 */
export const SUPPORTED_VERSIONS: MinecraftVersion[] = [
  { id: '1.16.5', name: '1.16.5', type: 'release', releaseTime: '2021-01-14T16:05:32+00:00', javaMajor: 8 },
  { id: '1.21.1', name: '1.21.1', type: 'release', releaseTime: '2024-08-08T12:24:45+00:00', javaMajor: 21 },
  { id: '1.21.11', name: '1.21.11', type: 'release', releaseTime: '2025-12-09T12:23:30+00:00', javaMajor: 21 },
  { id: '26.1.2', name: '26.1.2', type: 'release', releaseTime: '2026-04-09T10:12:23+00:00', javaMajor: 25 },
];

export function findVersion(id: string): MinecraftVersion | undefined {
  return SUPPORTED_VERSIONS.find((v) => v.id === id);
}

export function getVersionColor(versionId: string): string {
  if (versionId.startsWith('26.')) return 'text-sky-400';
  if (versionId.startsWith('1.21')) return 'text-emerald-400';
  if (versionId.startsWith('1.20')) return 'text-blue-400';
  if (versionId.startsWith('1.19')) return 'text-purple-400';
  if (versionId.startsWith('1.18')) return 'text-amber-400';
  if (versionId.startsWith('1.17')) return 'text-orange-400';
  if (versionId.startsWith('1.16')) return 'text-red-400';
  return 'text-gray-400';
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function formatPlayTime(ms: number): string {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatDate(iso: string, lang: string = 'en'): string {
  try {
    return new Date(iso).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}