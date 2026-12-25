import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { spawn, ChildProcess } from 'child_process';
import { planLibrary, ruleAllows, loggingArgument } from './installer';
import { VersionJson } from './manifest';
import { ELY_AUTHLIB_PARAM } from './auth';

export interface LaunchProfile {
  type: 'offline' | 'elyby';
  username: string;
  uuid: string;
  accessToken: string;
}

export interface LaunchConfig {
  /** Shared root containing versions/, libraries/, assets/, natives/ */
  gameDir: string;
  /** Per-instance working directory (saves, config). Defaults to gameDir. */
  instanceDir?: string;
  versionId: string;
  versionJson: VersionJson;
  profile: LaunchProfile;
  javaPath: string;
  memory: { min: number; max: number };
  jvmArgs?: string[];
  resolution?: { width: number; height: number } | null;
  fullscreen?: boolean;
  server?: { host: string; port?: number } | null;
  authlibJar?: string | null;
  launcherName?: string;
  launcherVersion?: string;
}

export interface BuiltArguments {
  jvm: string[];
  game: string[];
  mainClass: string;
  classpath: string[];
}

/** Build the full JVM + game argument lists from the official version JSON. */
export function buildArguments(cfg: LaunchConfig): BuiltArguments {
  const json = cfg.versionJson;
  const root = cfg.gameDir;
  const nativesDir = path.join(root, 'natives', cfg.versionId);
  const librariesDir = path.join(root, 'libraries');
  const assetsRoot = path.join(root, 'assets');
  const clientJar = path.join(root, 'versions', cfg.versionId, `${cfg.versionId}.jar`);

  // --- classpath ---
  const classpathEntries: string[] = [];
  for (const lib of json.libraries || []) {
    const plan = planLibrary(lib);
    if (plan?.artifact?.path) classpathEntries.push(path.join(librariesDir, plan.artifact.path));
  }
  classpathEntries.push(clientJar);
  const classpath = [...new Set(classpathEntries)];
  const classpathString = classpath.join(path.delimiter);

  const features: Record<string, boolean> = {
    is_demo_user: false,
    has_custom_resolution: !!cfg.resolution,
    has_quick_plays_support: false,
    is_quick_play_singleplayer: false,
    is_quick_play_multiplayer: false,
    is_quick_play_realms: false,
  };

  const substitutions: Record<string, string> = {
    auth_player_name: cfg.profile.username,
    version_name: cfg.versionId,
    game_directory: cfg.instanceDir || cfg.gameDir,
    assets_root: assetsRoot,
    game_assets: assetsRoot,
    assets_index_name: json.assets || json.assetIndex?.id || cfg.versionId,
    auth_uuid: cfg.profile.uuid,
    auth_access_token: cfg.profile.accessToken,
    auth_session: `token:${cfg.profile.accessToken}:${cfg.profile.uuid.replace(/-/g, '')}`,
    clientid: crypto.randomUUID().replace(/-/g, ''),
    auth_xuid: '0',
    user_type: cfg.profile.type === 'elyby' ? 'mojang' : 'legacy',
    version_type: json.type || 'release',
    resolution_width: String(cfg.resolution?.width ?? 854),
    resolution_height: String(cfg.resolution?.height ?? 480),
    natives_directory: nativesDir,
    launcher_name: cfg.launcherName || 'BustLauncher',
    launcher_version: cfg.launcherVersion || '1.0.0',
    classpath: classpathString,
    classpath_separator: path.delimiter,
    library_directory: librariesDir,
    user_properties: '{}',
    quickPlayPath: '',
    quickPlaySingleplayer: '',
    quickPlayMultiplayer: '',
    quickPlayRealms: '',
  };
  const substitute = (s: string) => s.replace(/\$\{(\w+)\}/g, (match, key) => substitutions[key] ?? match);

  const evaluateArgs = (args: any[]): string[] => {
    const out: string[] = [];
    for (const arg of args || []) {
      if (typeof arg === 'string') {
        out.push(substitute(arg));
        continue;
      }
      if (arg && typeof arg === 'object' && ruleAllows(arg.rules, features)) {
        const values = Array.isArray(arg.value) ? arg.value : [arg.value];
        for (const value of values) {
          if (typeof value === 'string') out.push(substitute(value));
        }
      }
    }
    return out;
  };

  // --- JVM arguments ---
  const jvm: string[] = [];
  jvm.push(`-Xmx${Math.max(512, cfg.memory.max)}M`, `-Xms${Math.max(256, Math.min(cfg.memory.min, cfg.memory.max))}M`);
  if (cfg.jvmArgs && cfg.jvmArgs.length > 0) jvm.push(...cfg.jvmArgs);

  if (json.arguments?.jvm) {
    jvm.push(...evaluateArgs(json.arguments.jvm));
  } else {
    // pre-1.13 layout
    jvm.push(
      `-Djava.library.path=${nativesDir}`,
      `-Dminecraft.launcher.brand=${substitutions.launcher_name}`,
      `-Dminecraft.launcher.version=${substitutions.launcher_version}`,
      '-cp',
      classpathString
    );
  }

  const logArg = loggingArgument(json, root);
  if (logArg) jvm.push(logArg);

  if (cfg.authlibJar) {
    jvm.push(`-javaagent:${cfg.authlibJar}=${ELY_AUTHLIB_PARAM}`);
  }

  // --- game arguments ---
  let game: string[];
  if (json.arguments?.game) {
    game = evaluateArgs(json.arguments.game);
  } else {
    game = substitute(json.minecraftArguments || '').split(/\s+/).filter(Boolean);
  }
  if (cfg.fullscreen) game.push('--fullscreen');
  if (cfg.server?.host) {
    game.push('--server', cfg.server.host);
    if (cfg.server.port) game.push('--port', String(cfg.server.port));
  }

  return { jvm, game, mainClass: json.mainClass, classpath };
}

export interface GameHandle {
  process: ChildProcess;
  pid: number;
  kill: () => void;
}

export interface GameHandlers {
  onLog: (line: string) => void;
  onExit: (code: number | null) => void;
}

/** Spawn the Minecraft process and stream its output. */
export function spawnGame(cfg: LaunchConfig, handlers: GameHandlers): GameHandle {
  const { jvm, game, mainClass } = buildArguments(cfg);
  const cwd = cfg.instanceDir || cfg.gameDir;
  fs.mkdirSync(cwd, { recursive: true });
  const args = [...jvm, mainClass, ...game];
  const child = spawn(cfg.javaPath, args, {
    cwd,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });

  let buffer = '';
  const onData = (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    for (const line of lines) handlers.onLog(line);
  };
  child.stdout?.on('data', onData);
  child.stderr?.on('data', onData);
  child.on('error', (err) => handlers.onLog(`[launcher] Process error: ${err.message}`));
  child.on('close', (code) => {
    if (buffer) handlers.onLog(buffer);
    handlers.onExit(code);
  });

  return {
    process: child,
    pid: child.pid ?? -1,
    kill: () => {
      try {
        child.kill();
      } catch {
        /* already dead */
      }
    },
  };
}