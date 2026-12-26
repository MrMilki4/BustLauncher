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
exports.buildArguments = buildArguments;
exports.spawnGame = spawnGame;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto = __importStar(require("crypto"));
const child_process_1 = require("child_process");
const installer_1 = require("./installer");
const auth_1 = require("./auth");
/** Build the full JVM + game argument lists from the official version JSON. */
function buildArguments(cfg) {
    const json = cfg.versionJson;
    const root = cfg.gameDir;
    const nativesDir = path.join(root, 'natives', cfg.versionId);
    const librariesDir = path.join(root, 'libraries');
    const assetsRoot = path.join(root, 'assets');
    const clientJar = path.join(root, 'versions', cfg.versionId, `${cfg.versionId}.jar`);
    // --- classpath ---
    const classpathEntries = [];
    for (const lib of json.libraries || []) {
        const plan = (0, installer_1.planLibrary)(lib);
        if (plan?.artifact?.path)
            classpathEntries.push(path.join(librariesDir, plan.artifact.path));
    }
    classpathEntries.push(clientJar);
    const classpath = [...new Set(classpathEntries)];
    const classpathString = classpath.join(path.delimiter);
    const features = {
        is_demo_user: false,
        has_custom_resolution: !!cfg.resolution,
        has_quick_plays_support: false,
        is_quick_play_singleplayer: false,
        is_quick_play_multiplayer: false,
        is_quick_play_realms: false,
    };
    const substitutions = {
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
    const substitute = (s) => s.replace(/\$\{(\w+)\}/g, (match, key) => substitutions[key] ?? match);
    const evaluateArgs = (args) => {
        const out = [];
        for (const arg of args || []) {
            if (typeof arg === 'string') {
                out.push(substitute(arg));
                continue;
            }
            if (arg && typeof arg === 'object' && (0, installer_1.ruleAllows)(arg.rules, features)) {
                const values = Array.isArray(arg.value) ? arg.value : [arg.value];
                for (const value of values) {
                    if (typeof value === 'string')
                        out.push(substitute(value));
                }
            }
        }
        return out;
    };
    // --- JVM arguments ---
    const jvm = [];
    jvm.push(`-Xmx${Math.max(512, cfg.memory.max)}M`, `-Xms${Math.max(256, Math.min(cfg.memory.min, cfg.memory.max))}M`);
    if (cfg.jvmArgs && cfg.jvmArgs.length > 0)
        jvm.push(...cfg.jvmArgs);
    if (json.arguments?.jvm) {
        jvm.push(...evaluateArgs(json.arguments.jvm));
    }
    else {
        // pre-1.13 layout
        jvm.push(`-Djava.library.path=${nativesDir}`, `-Dminecraft.launcher.brand=${substitutions.launcher_name}`, `-Dminecraft.launcher.version=${substitutions.launcher_version}`, '-cp', classpathString);
    }
    const logArg = (0, installer_1.loggingArgument)(json, root);
    if (logArg)
        jvm.push(logArg);
    if (cfg.authlibJar) {
        jvm.push(`-javaagent:${cfg.authlibJar}=${auth_1.ELY_AUTHLIB_PARAM}`);
    }
    // --- game arguments ---
    let game;
    if (json.arguments?.game) {
        game = evaluateArgs(json.arguments.game);
    }
    else {
        game = substitute(json.minecraftArguments || '').split(/\s+/).filter(Boolean);
    }
    if (cfg.fullscreen)
        game.push('--fullscreen');
    if (cfg.server?.host) {
        game.push('--server', cfg.server.host);
        if (cfg.server.port)
            game.push('--port', String(cfg.server.port));
    }
    return { jvm, game, mainClass: json.mainClass, classpath };
}

/** Ensure only the Bhack mod matching the launched version is present in the active mods folder.
 *  Mods are stored per-version under gameDir/versions/<versionId>/mods/. At launch we copy the
 *  matching one into the active mods dir (instanceDir/mods or gameDir/mods) and remove any
 *  other bhack-*.jar so there are never duplicate Bhack mods. */
function prepareBhackMod(cfg) {
    const versionId = cfg.versionId;
    if (!versionId || !versionId.startsWith('Bhack '))
        return;
    const minecraftVersion = versionId.slice('Bhack '.length);
    const modName = `bhack-${minecraftVersion}-1.0.0.jar`;
    const activeModsDir = path.join(cfg.instanceDir || cfg.gameDir, 'mods');
    fs.mkdirSync(activeModsDir, { recursive: true });
    // Remove any other Bhack mods so duplicates never accumulate across builds/instances.
    try {
        for (const entry of fs.readdirSync(activeModsDir)) {
            if (entry.startsWith('bhack-') && entry.endsWith('.jar') && entry !== modName) {
                try { fs.rmSync(path.join(activeModsDir, entry), { force: true }); } catch { /* ignore */ }
            }
        }
    }
    catch { /* dir might be empty */ }
    // Copy the correct mod from the per-version folder.
    const sourceMod = path.join(cfg.gameDir, 'versions', versionId, 'mods', modName);
    const destMod = path.join(activeModsDir, modName);
    if (fs.existsSync(sourceMod)) {
        fs.cpSync(sourceMod, destMod, { force: true });
    }
}

/** Spawn the Minecraft process and stream its output. */
function spawnGame(cfg, handlers) {
    prepareBhackMod(cfg);
    const { jvm, game, mainClass } = buildArguments(cfg);
    const cwd = cfg.instanceDir || cfg.gameDir;
    fs.mkdirSync(cwd, { recursive: true });
    const args = [...jvm, mainClass, ...game];
    const child = (0, child_process_1.spawn)(cfg.javaPath, args, {
        cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
    });
    let buffer = '';
    const onData = (chunk) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines)
            handlers.onLog(line);
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.on('error', (err) => handlers.onLog(`[launcher] Process error: ${err.message}`));
    child.on('close', (code) => {
        if (buffer)
            handlers.onLog(buffer);
        handlers.onExit(code);
    });
    return {
        process: child,
        pid: child.pid ?? -1,
        kill: () => {
            try {
                child.kill();
            }
            catch {
                /* already dead */
            }
        },
    };
}
//# sourceMappingURL=launcher.js.map