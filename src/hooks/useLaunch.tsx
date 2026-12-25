import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import { Instance, LaunchProgress } from '../types';
import { useAuth } from './useAuth';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n';

interface LaunchContextType {
  gameRunning: boolean;
  runningVersion: string | null;
  isLaunching: boolean;
  launchProgress: LaunchProgress | null;
  logs: string[];
  installed: string[];
  clearLogs: () => void;
  refreshInstalled: () => Promise<void>;
  launch: (opts: { version: string; category?: string; instance?: Instance }) => Promise<{ success: boolean; error?: string; code?: string }>;
  stop: () => Promise<void>;
}

const LaunchContext = createContext<LaunchContextType | null>(null);

const LAST_VERSION_KEY = 'bustlauncher_last_version';

export function getLastVersion(fallback: string): string {
  try {
    return localStorage.getItem(LAST_VERSION_KEY) || fallback;
  } catch {
    return fallback;
  }
}

export function setLastVersion(version: string): void {
  try {
    localStorage.setItem(LAST_VERSION_KEY, version);
  } catch {
    // ignore
  }
}

export function LaunchProvider({ children }: { children: ReactNode }) {
  const { activeProfile, settings, instances, addInstance, updateInstance } = useAuth();
  const { toast } = useToast();
  const { t } = useI18n();

  const [gameRunning, setGameRunning] = useState(false);
  const [runningVersion, setRunningVersion] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchProgress, setLaunchProgress] = useState<LaunchProgress | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [installed, setInstalled] = useState<string[]>([]);
  const [defaultGameDir, setDefaultGameDir] = useState('');

  useEffect(() => {
    window.electronAPI?.getDefaultGameDir().then(setDefaultGameDir).catch(() => {});
  }, []);

  const instancesRef = useRef(instances);
  instancesRef.current = instances;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const launchedRef = useRef<{ instanceId: string | null; startedAt: number } | null>(null);

  const refreshInstalled = useCallback(async () => {
    if (!window.electronAPI) return;
    try {
      const list = await window.electronAPI.getInstalledVersions(settingsRef.current.gameDir || undefined);
      setInstalled(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshInstalled();
  }, [refreshInstalled, settings.gameDir]);

  useEffect(() => {
    if (!window.electronAPI) return;
    const api = window.electronAPI;

    api.isGameRunning().then((s) => {
      setGameRunning(s.running);
      setRunningVersion(s.version);
    });

    const offProgress = api.onLaunchProgress((p) => setLaunchProgress(p));
    const offLog = api.onGameLog((line) => setLogs((prev) => [...prev.slice(-1999), line]));

    const offStart = api.onGameStart((info) => {
      setGameRunning(true);
      setRunningVersion(info.version);
      setIsLaunching(false);
      setLaunchProgress({ phase: 'running', task: '', percent: 100, version: info.version });
      toast(t('play.gameStarted'), 'success');

      // Record the session against an instance
      const pending = launchedRef.current;
      let instanceId = pending?.instanceId ?? null;
      if (!instanceId) {
        const existing = instancesRef.current.find((i) => i.version === info.version && i.gameDir === '');
        if (existing) {
          instanceId = existing.id;
          updateInstance(existing.id, { lastPlayed: Date.now() });
        } else {
          const created: Instance = {
            id: `default-${info.version}`,
            name: info.version,
            version: info.version,
            gameDir: '',
            createdAt: Date.now(),
            lastPlayed: Date.now(),
            playTime: 0,
          };
          addInstance(created);
          instanceId = created.id;
        }
      } else {
        updateInstance(instanceId, { lastPlayed: Date.now() });
      }
      launchedRef.current = { instanceId, startedAt: Date.now() };

      if (settingsRef.current.minimizeOnLaunch) api.minimizeWindow();
    });

    const offExit = api.onGameExit((info) => {
      setGameRunning(false);
      setRunningVersion(null);
      setIsLaunching(false);
      setLaunchProgress(null);
      const session = launchedRef.current;
      if (session?.instanceId) {
        const elapsed = Date.now() - session.startedAt;
        const inst = instancesRef.current.find((i) => i.id === session.instanceId);
        if (inst) updateInstance(inst.id, { playTime: inst.playTime + elapsed });
      }
      launchedRef.current = null;
      toast(t('play.gameExited', { code: info.code ?? '—' }), info.code === 0 ? 'info' : 'error');
      refreshInstalled();
    });

    return () => {
      offProgress();
      offLog();
      offStart();
      offExit();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const launch = useCallback(
    async (opts: { version: string; category?: string; instance?: Instance }) => {
      if (!window.electronAPI) return { success: false, error: 'Desktop API unavailable' };
      if (!activeProfile) return { success: false, error: t('play.noAccount') };
      if (gameRunning || isLaunching) return { success: false, error: t('play.running') };

      setLastVersion(opts.version);
      setIsLaunching(true);
      setLogs([]);
      setLaunchProgress({ phase: 'prepare', task: '', percent: 0, version: opts.version });
      launchedRef.current = { instanceId: opts.instance?.id ?? null, startedAt: 0 };

      const s = settingsRef.current;
      const rootDir = s.gameDir || defaultGameDir;
      const result = await window.electronAPI.launchGame({
        version: opts.version,
        category: opts.category,
        profile: activeProfile,
        gameDir: s.gameDir || undefined,
        instanceGameDir: opts.instance
          ? opts.instance.gameDir || `${rootDir}/instances/${opts.instance.id}`
          : undefined,
        javaPath: s.javaPath || undefined,
        memory: s.memory,
        jvmArgs: s.jvmArgs,
        resolution: s.resolution,
        fullscreen: s.fullscreen,
      });

      if (!result.success) {
        setIsLaunching(false);
        setLaunchProgress(null);
        launchedRef.current = null;
      } else {
        refreshInstalled();
      }
      return result;
    },
    [activeProfile, gameRunning, isLaunching, refreshInstalled, t, defaultGameDir]
  );

  const stop = useCallback(async () => {
    if (!window.electronAPI) return;
    await window.electronAPI.stopGame();
  }, []);

  const clearLogs = useCallback(() => setLogs([]), []);

  return (
    <LaunchContext.Provider
      value={{
        gameRunning,
        runningVersion,
        isLaunching,
        launchProgress,
        logs,
        installed,
        clearLogs,
        refreshInstalled,
        launch,
        stop,
      }}
    >
      {children}
    </LaunchContext.Provider>
  );
}

export function useLaunch(): LaunchContextType {
  const ctx = useContext(LaunchContext);
  if (!ctx) throw new Error('useLaunch must be used within a LaunchProvider');
  return ctx;
}