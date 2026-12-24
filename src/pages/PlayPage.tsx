import { useState, useEffect } from 'react';
import { Play, Plus, Settings, FolderOpen, Loader2, Square, Terminal, Cpu, MemoryStick, CalendarDays, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/Card';
import { Avatar } from '../components/Avatar';
import { Badge } from '../components/Badge';
import { Progress } from '../components/Progress';
import { Dropdown, DropdownOption } from '../components/Dropdown';
import { Console } from '../components/Console';
import { openAddOfflineModal, openAddElyModal } from '../components/AccountModals';
import { useAuth } from '../hooks/useAuth';
import { useLaunch, getLastVersion, setLastVersion } from '../hooks/useLaunch';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n';
import { SUPPORTED_VERSIONS, findVersion, getVersionColor, formatDate } from '../utils/versions';
import { avatarUrl } from '../utils/auth';
import { cn } from '../utils/cn';
import { TranslationKey } from '../i18n';

const PHASE_KEYS: Record<string, TranslationKey> = {
  prepare: 'launch.prepare',
  install: 'launch.install',
  java: 'launch.java',
  authlib: 'launch.authlib',
  running: 'launch.running',
  error: 'launch.error',
};

export function PlayPage() {
  const { activeProfile, profiles, setActiveProfile, settings, updateSettings } = useAuth();
  const { gameRunning, isLaunching, launchProgress, logs, installed, launch, stop, clearLogs } = useLaunch();
  const { toast } = useToast();
  const { t, language } = useI18n();
  const navigate = useNavigate();

  const [selectedVersion, setSelectedVersion] = useState(() => {
    const last = getLastVersion(SUPPORTED_VERSIONS[1].id);
    return findVersion(last) ? last : SUPPORTED_VERSIONS[1].id;
  });
  const [showConsole, setShowConsole] = useState(settings.showConsole);

  useEffect(() => {
    setShowConsole(settings.showConsole);
  }, [settings.showConsole]);

  const version = findVersion(selectedVersion) ?? SUPPORTED_VERSIONS[0];
  const isInstalled = installed.includes(selectedVersion);
  const busy = isLaunching || gameRunning;

  const versionOptions: DropdownOption[] = SUPPORTED_VERSIONS.map((v) => ({
    value: v.id,
    label: v.name,
    description: `${formatDate(v.releaseTime, language)} · ${t('versions.java', { major: v.javaMajor })}`,
    icon: <span className={cn('w-2 h-2 rounded-full', v.id.startsWith('26.') ? 'bg-sky-400' : v.id.startsWith('1.21') ? 'bg-emerald-400' : 'bg-red-400')} />,
  }));

  const profileOptions: DropdownOption[] = profiles.map((p) => ({
    value: p.id,
    label: p.username,
    description: p.type === 'elyby' ? t('accounts.elyby') : t('accounts.offline'),
    icon: <Avatar src={avatarUrl(p)} fallback={p.username} size="xs" />,
  }));

  const handleLaunch = async () => {
    const result = await launch({ version: selectedVersion });
    if (!result.success) {
      toast(`${t('play.launchFailed')}: ${result.error}`, 'error');
      if (result.code === 'ELY_RELOGIN') openAddElyModal();
    }
  };

  const handleSelectVersion = (id: string) => {
    setSelectedVersion(id);
    setLastVersion(id);
  };

  const phaseLabel = launchProgress
    ? launchProgress.task || t(PHASE_KEYS[launchProgress.phase] ?? 'launch.prepare')
    : '';

  return (
    <div className="p-6 md:p-8 animate-fade-in">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-white">{t('play.title')}</h1>
          <p className="text-[#a0a0b0] mt-1">{t('play.subtitle')}</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Launch card */}
          <Card variant="elevated" className="lg:col-span-2">
            <CardContent className="space-y-5">
              {/* Version */}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-[#a0a0b0]">{t('play.version')}</label>
                <Dropdown
                  options={versionOptions}
                  value={selectedVersion}
                  onChange={handleSelectVersion}
                  placeholder={t('play.version')}
                  disabled={busy}
                />
              </div>

              {/* Account */}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-[#a0a0b0]">{t('play.account')}</label>
                {activeProfile ? (
                  <div className="flex items-center gap-4 p-4 bg-[#1a1a2e]/60 border border-[#2a2a4a] rounded-xl">
                    <Avatar src={avatarUrl(activeProfile)} fallback={activeProfile.username} size="lg" status="online" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-white truncate">{activeProfile.username}</p>
                      <Badge variant={activeProfile.type === 'elyby' ? 'success' : 'warning'} size="sm" className="mt-1">
                        {activeProfile.type === 'elyby' ? t('accounts.elyby') : t('accounts.offline')}
                      </Badge>
                    </div>
                    {profiles.length > 1 && (
                      <div className="w-40">
                        <Dropdown
                          options={profileOptions}
                          value={activeProfile.id}
                          onChange={(id) => {
                            const p = profiles.find((x) => x.id === id);
                            if (p) setActiveProfile(p);
                          }}
                          disabled={busy}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-5 bg-[#1a1a2e]/60 border border-dashed border-[#2a2a4a] rounded-xl text-center">
                    <p className="text-[#a0a0b0] font-medium">{t('play.noAccount')}</p>
                    <p className="text-sm text-[#6b6b80] mt-1">{t('play.noAccountHint')}</p>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={openAddOfflineModal} disabled={busy}>
                    <Plus className="w-4 h-4 mr-1" /> {t('play.addOffline')}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={openAddElyModal} disabled={busy}>
                    <ShieldCheck className="w-4 h-4 mr-1" /> {t('play.addEly')}
                  </Button>
                </div>
              </div>

              {/* Progress */}
              {isLaunching && launchProgress && (
                <div className="space-y-2 p-4 bg-[#1a1a2e]/60 border border-[#2a2a4a] rounded-xl animate-fade-in">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-white flex items-center gap-2 min-w-0">
                      <Loader2 className="w-4 h-4 animate-spin text-[#e94560] shrink-0" />
                      <span className="truncate">{phaseLabel}</span>
                    </span>
                    <span className="text-sm font-mono text-[#a0a0b0] shrink-0">{launchProgress.percent}%</span>
                  </div>
                  <Progress value={launchProgress.percent} size="md" animated />
                </div>
              )}

              {/* Play / Stop */}
              {gameRunning ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-center gap-2 py-3 rounded-xl bg-[#4ade80]/10 border border-[#4ade80]/30 text-[#4ade80] font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#4ade80] animate-pulse" />
                    {t('play.running')}
                  </div>
                  <Button variant="danger" className="w-full py-3.5 text-base" onClick={stop}>
                    <Square className="w-4 h-4 mr-2" />
                    {t('play.stop')}
                  </Button>
                </div>
              ) : (
                <Button
                  className="w-full py-4 text-lg font-semibold"
                  onClick={handleLaunch}
                  disabled={isLaunching || !activeProfile}
                  loading={isLaunching}
                >
                  {isLaunching ? (
                    t('play.launching')
                  ) : (
                    <>
                      <Play className="w-5 h-5 mr-2" />
                      {isInstalled ? t('play.play') : t('play.installAndPlay')} · {version.name}
                    </>
                  )}
                </Button>
              )}

              {/* Console */}
              <div className="space-y-2">
                <button
                  onClick={() => setShowConsole(!showConsole)}
                  className="flex items-center gap-2 text-sm text-[#a0a0b0] hover:text-white transition-colors"
                >
                  <Terminal className="w-4 h-4" />
                  {showConsole ? t('play.hideConsole') : t('play.console')}
                  {logs.length > 0 && <span className="text-[#6b6b80]">· {logs.length}</span>}
                </button>
                {showConsole && <Console lines={logs} onClear={clearLogs} />}
              </div>
            </CardContent>
          </Card>

          {/* Side column */}
          <div className="space-y-6">
            <Card variant="glass">
              <CardHeader>
                <CardTitle className="text-base">{t('play.setup')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-lg bg-[#1a1a2e]/60 border border-[#2a2a4a]">
                  <Cpu className="w-4 h-4 text-[#e94560] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#6b6b80]">{t('play.java')}</p>
                    <p className="text-sm text-white truncate">
                      {settings.javaPath ? t('play.javaSet') : t('play.javaAuto')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 rounded-lg bg-[#1a1a2e]/60 border border-[#2a2a4a]">
                  <MemoryStick className="w-4 h-4 text-[#e94560] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#6b6b80]">{t('play.memory')}</p>
                    <p className="text-sm text-white">
                      {(settings.memory.max / 1024).toFixed(1)} GB
                    </p>
                  </div>
                </div>
                <button
                  onClick={() =>
                    window.electronAPI?.selectGameDir().then((dir) => {
                      if (dir) {
                        updateSettings({ gameDir: dir });
                        toast(t('settings.saved'), 'success');
                      }
                    })
                  }
                  className="w-full flex items-center gap-3 p-3 rounded-lg bg-[#1a1a2e]/60 border border-[#2a2a4a] hover:border-[#3a3a5a] transition-colors text-left"
                >
                  <FolderOpen className="w-4 h-4 text-[#e94560] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#6b6b80]">{t('play.gameDir')}</p>
                    <p className="text-sm text-white truncate">{settings.gameDir || t('common.default')}</p>
                  </div>
                </button>
                <Button variant="secondary" size="sm" className="w-full" onClick={() => navigate('/settings')}>
                  <Settings className="w-4 h-4 mr-1.5" />
                  {t('play.openSettings')}
                </Button>
              </CardContent>
            </Card>

            <Card variant="glass">
              <CardHeader>
                <CardTitle className="text-base">{t('play.aboutVersion')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className={cn('text-2xl font-bold', getVersionColor(version.id))}>{version.name}</span>
                  <Badge variant={isInstalled ? 'success' : 'outline'} size="sm">
                    {isInstalled ? t('versions.installed') : t('versions.release')}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-sm text-[#a0a0b0]">
                  <CalendarDays className="w-4 h-4 text-[#6b6b80]" />
                  {t('play.released')}: {formatDate(version.releaseTime, language)}
                </div>
                <div className="flex items-center gap-2 text-sm text-[#a0a0b0]">
                  <Cpu className="w-4 h-4 text-[#6b6b80]" />
                  {t('play.requiresJava', { major: version.javaMajor })}
                </div>
                <p className="text-xs text-[#6b6b80] leading-relaxed">{t('play.javaNote')}</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}