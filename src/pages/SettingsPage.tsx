import { useState, useEffect } from 'react';
import { Cpu, Gamepad2, Terminal, Globe, Save, FolderOpen, RefreshCw, CheckCircle, AlertTriangle, Trash2, Search, MemoryStick } from 'lucide-react';
import { Button } from '../components/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/Card';
import { Input, Textarea } from '../components/Input';
import { Badge } from '../components/Badge';
import { Avatar } from '../components/Avatar';
import { Tabs, TabsList, TabTrigger, TabContent } from '../components/Tabs';
import { Dropdown } from '../components/Dropdown';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n';
import { DEFAULT_JVM_ARGS } from '../utils/storage';
import { avatarUrl } from '../utils/auth';
import { JavaInfo } from '../types';
import { cn } from '../utils/cn';

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="min-w-0">
        <p className="font-medium text-white text-sm">{label}</p>
        {hint && <p className="text-xs text-[#6b6b80] mt-0.5">{hint}</p>}
      </div>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative w-11 h-6 rounded-full transition-colors shrink-0',
          checked ? 'bg-[#e94560]' : 'bg-[#2a2a4a]'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all',
            checked ? 'left-[22px]' : 'left-0.5'
          )}
        />
      </button>
    </div>
  );
}

export function SettingsPage() {
  const { settings, updateSettings, profiles, activeProfile, setActiveProfile, removeProfile } = useAuth();
  const { toast } = useToast();
  const { t } = useI18n();

  const [javaPath, setJavaPath] = useState(settings.javaPath);
  const [memMin, setMemMin] = useState(settings.memory.min);
  const [memMax, setMemMax] = useState(settings.memory.max);
  const [gameDir, setGameDir] = useState(settings.gameDir);
  const [width, setWidth] = useState(settings.resolution.width);
  const [height, setHeight] = useState(settings.resolution.height);
  const [fullscreen, setFullscreen] = useState(settings.fullscreen);
  const [minimizeOnLaunch, setMinimizeOnLaunch] = useState(settings.minimizeOnLaunch);
  const [showConsole, setShowConsole] = useState(settings.showConsole);
  const [jvmArgs, setJvmArgs] = useState(settings.jvmArgs);
  const [language, setLanguage] = useState<'en' | 'ru'>(settings.language);

  const [defaultDir, setDefaultDir] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [javas, setJavas] = useState<JavaInfo[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    window.electronAPI?.getDefaultGameDir().then(setDefaultDir).catch(() => {});
    window.electronAPI?.getAppVersion().then(setAppVersion).catch(() => {});
  }, []);

  const handleSave = () => {
    const min = Math.max(512, Math.min(memMin || 1024, memMax || 4096));
    const max = Math.max(min, Math.min(memMax || 4096, 32768));
    updateSettings({
      javaPath: javaPath.trim(),
      memory: { min, max },
      gameDir: gameDir.trim(),
      resolution: {
        width: Math.max(320, width || 854),
        height: Math.max(240, height || 480),
      },
      fullscreen,
      minimizeOnLaunch,
      showConsole,
      jvmArgs,
      language,
    });
    setMemMin(min);
    setMemMax(max);
    toast(t('settings.saved'), 'success');
  };

  const handleDetect = async () => {
    if (!window.electronAPI) return;
    setDetecting(true);
    try {
      const list = await window.electronAPI.detectJavas(gameDir || undefined);
      setJavas(list);
    } finally {
      setDetecting(false);
    }
  };

  const handleTest = async () => {
    if (!javaPath || !window.electronAPI) return;
    setTesting(true);
    setTestResult(null);
    const result = await window.electronAPI.testJava(javaPath);
    setTestResult(
      result.ok
        ? { ok: true, text: t('settings.javaOk', { version: result.version ?? '' }) }
        : { ok: false, text: result.error || t('settings.javaFail') }
    );
    setTesting(false);
  };

  const browseJava = async () => {
    const p = await window.electronAPI?.selectJavaPath();
    if (p) {
      setJavaPath(p);
      setTestResult(null);
    }
  };

  const browseGameDir = async () => {
    const dir = await window.electronAPI?.selectGameDir();
    if (dir) setGameDir(dir);
  };

  return (
    <div className="p-6 md:p-8 animate-fade-in">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">{t('settings.title')}</h1>
            <p className="text-[#a0a0b0] mt-1">{t('settings.subtitle')}</p>
          </div>
          <Button onClick={handleSave} className="whitespace-nowrap">
            <Save className="w-4 h-4 mr-1.5" />
            {t('common.save')}
          </Button>
        </div>

        <Tabs defaultValue="java" className="space-y-6">
          <TabsList className="grid grid-cols-4 w-full">
            <TabTrigger value="java">
              <Cpu className="w-4 h-4 mr-1.5" />
              <span className="hidden sm:inline">{t('settings.tab.java')}</span>
            </TabTrigger>
            <TabTrigger value="game">
              <Gamepad2 className="w-4 h-4 mr-1.5" />
              <span className="hidden sm:inline">{t('settings.tab.game')}</span>
            </TabTrigger>
            <TabTrigger value="advanced">
              <Terminal className="w-4 h-4 mr-1.5" />
              <span className="hidden sm:inline">{t('settings.tab.advanced')}</span>
            </TabTrigger>
            <TabTrigger value="general">
              <Globe className="w-4 h-4 mr-1.5" />
              <span className="hidden sm:inline">{t('settings.tab.general')}</span>
            </TabTrigger>
          </TabsList>

          {/* Java & Memory */}
          <TabContent value="java">
            <Card variant="glass">
              <CardHeader>
                <CardTitle>{t('settings.javaRuntime')}</CardTitle>
                <CardDescription>{t('settings.javaHint')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-[#a0a0b0]">{t('settings.javaExe')}</label>
                  <div className="flex gap-2">
                    <Input
                      value={javaPath}
                      onChange={(e) => {
                        setJavaPath(e.target.value);
                        setTestResult(null);
                      }}
                      placeholder={t('settings.autoDetect')}
                    />
                    <Button variant="secondary" className="shrink-0" onClick={browseJava}>
                      <FolderOpen className="w-4 h-4 mr-1.5" />
                      {t('common.browse')}
                    </Button>
                    <Button variant="secondary" className="shrink-0" onClick={handleTest} loading={testing} disabled={!javaPath}>
                      <RefreshCw className={cn('w-4 h-4', testing && 'animate-spin')} />
                    </Button>
                  </div>
                  {testResult && (
                    <div
                      className={cn(
                        'flex items-center gap-2 px-3 py-2 rounded-lg text-sm border',
                        testResult.ok
                          ? 'bg-[#4ade80]/10 text-[#4ade80] border-[#4ade80]/30'
                          : 'bg-[#f87171]/10 text-[#f87171] border-[#f87171]/30'
                      )}
                    >
                      {testResult.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                      <span className="break-all">{testResult.text}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={handleDetect} loading={detecting}>
                      <Search className="w-4 h-4 mr-1.5" />
                      {detecting ? t('settings.detecting') : t('settings.autoDetect')}
                    </Button>
                    {javaPath && (
                      <Button variant="ghost" size="sm" onClick={() => setJavaPath('')}>
                        {t('settings.autoDetect')}
                      </Button>
                    )}
                  </div>
                  {javas.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs text-[#6b6b80] uppercase tracking-wider">{t('settings.detectedJavas')}</p>
                      {javas.map((j) => (
                        <button
                          key={j.path}
                          onClick={() => setJavaPath(j.path)}
                          className={cn(
                            'w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left transition-colors',
                            javaPath === j.path
                              ? 'border-[#e94560]/50 bg-[#e94560]/10'
                              : 'border-[#2a2a4a] bg-[#1a1a2e]/60 hover:border-[#3a3a5a]'
                          )}
                        >
                          <Badge variant="info" size="sm">Java {j.major}</Badge>
                          <span className="text-sm text-white font-mono truncate flex-1">{j.path}</span>
                          <span className="text-xs text-[#6b6b80] shrink-0">{j.version}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-[#2a2a4a]">
                  <div className="flex items-center gap-2">
                    <MemoryStick className="w-4 h-4 text-[#e94560]" />
                    <label className="text-sm font-medium text-[#a0a0b0]">{t('settings.memory')}</label>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label={t('settings.memoryMin')}
                      type="number"
                      value={memMin}
                      min={512}
                      max={memMax}
                      step={256}
                      onChange={(e) => setMemMin(parseInt(e.target.value) || 512)}
                    />
                    <Input
                      label={t('settings.memoryMax')}
                      type="number"
                      value={memMax}
                      min={memMin}
                      max={32768}
                      step={256}
                      onChange={(e) => setMemMax(parseInt(e.target.value) || 4096)}
                    />
                  </div>
                  <div className="h-2 bg-[#1a1a2e] rounded-full overflow-hidden border border-[#2a2a4a]">
                    <div
                      className="h-full bg-gradient-to-r from-[#e94560] to-[#ff6b6b] rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, (memMax / 16384) * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#6b6b80]">{t('settings.memoryHint')}</p>
                </div>
              </CardContent>
            </Card>
          </TabContent>

          {/* Game */}
          <TabContent value="game">
            <Card variant="glass">
              <CardHeader>
                <CardTitle>{t('settings.gameDir')}</CardTitle>
                <CardDescription>{t('settings.gameDirHint', { dir: defaultDir || '~/.bustlauncher' })}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input value={gameDir} onChange={(e) => setGameDir(e.target.value)} placeholder={t('common.default')} />
                  <Button variant="secondary" className="shrink-0" onClick={browseGameDir}>
                    <FolderOpen className="w-4 h-4 mr-1.5" />
                    {t('common.browse')}
                  </Button>
                </div>

                <div className="pt-2 border-t border-[#2a2a4a] space-y-3">
                  <label className="text-sm font-medium text-[#a0a0b0]">{t('settings.resolution')}</label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input label={t('settings.width')} type="number" value={width} min={320} onChange={(e) => setWidth(parseInt(e.target.value) || 854)} />
                    <Input label={t('settings.height')} type="number" value={height} min={240} onChange={(e) => setHeight(parseInt(e.target.value) || 480)} />
                  </div>
                  <Toggle checked={fullscreen} onChange={setFullscreen} label={t('settings.fullscreen')} hint={t('settings.fullscreenHint')} />
                </div>

                <div className="pt-2 border-t border-[#2a2a4a] space-y-2">
                  <label className="text-sm font-medium text-[#a0a0b0]">{t('settings.launchBehavior')}</label>
                  <Toggle
                    checked={minimizeOnLaunch}
                    onChange={setMinimizeOnLaunch}
                    label={t('settings.minimizeOnLaunch')}
                    hint={t('settings.minimizeOnLaunchHint')}
                  />
                  <Toggle
                    checked={showConsole}
                    onChange={setShowConsole}
                    label={t('settings.showConsole')}
                    hint={t('settings.showConsoleHint')}
                  />
                </div>
              </CardContent>
            </Card>
          </TabContent>

          {/* Advanced */}
          <TabContent value="advanced">
            <Card variant="glass">
              <CardHeader>
                <CardTitle>{t('settings.jvmArgs')}</CardTitle>
                <CardDescription>{t('settings.jvmArgsHint')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea value={jvmArgs} onChange={(e) => setJvmArgs(e.target.value)} rows={6} className="font-mono text-xs" />
                <Button variant="secondary" size="sm" onClick={() => setJvmArgs(DEFAULT_JVM_ARGS)}>
                  <RefreshCw className="w-4 h-4 mr-1.5" />
                  {t('settings.resetDefaults')}
                </Button>
              </CardContent>
            </Card>

            <Card variant="glass" className="mt-6">
              <CardHeader>
                <CardTitle>{t('settings.accounts')}</CardTitle>
              </CardHeader>
              <CardContent>
                {profiles.length === 0 ? (
                  <p className="text-[#a0a0b0] text-center py-6">{t('accounts.empty')}</p>
                ) : (
                  <div className="space-y-2.5">
                    {profiles.map((profile) => (
                      <div
                        key={profile.id}
                        className={cn(
                          'flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors',
                          activeProfile?.id === profile.id
                            ? 'border-[#e94560]/40 bg-[#e94560]/5'
                            : 'border-[#2a2a4a] bg-[#1a1a2e]/60'
                        )}
                      >
                        <button className="flex items-center gap-3 min-w-0 flex-1 text-left" onClick={() => setActiveProfile(profile)}>
                          <Avatar src={avatarUrl(profile)} fallback={profile.username} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium text-white truncate">{profile.username}</p>
                            <Badge variant={profile.type === 'elyby' ? 'success' : 'warning'} size="sm">
                              {profile.type === 'elyby' ? t('accounts.elyby') : t('accounts.offline')}
                            </Badge>
                          </div>
                        </button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[#f87171] hover:text-[#f87171] hover:bg-red-500/10 shrink-0"
                          onClick={() => removeProfile(profile.id)}
                          title={t('accounts.remove')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabContent>

          {/* General */}
          <TabContent value="general">
            <Card variant="glass">
              <CardHeader>
                <CardTitle>{t('settings.language')}</CardTitle>
              </CardHeader>
              <CardContent>
                <Dropdown
                  options={[
                    { value: 'ru', label: 'Русский' },
                    { value: 'en', label: 'English' },
                  ]}
                  value={language}
                  onChange={(v) => setLanguage(v as 'en' | 'ru')}
                />
                <p className="text-xs text-[#6b6b80] mt-2">{t('common.save')} → {t('settings.saved')}</p>
              </CardContent>
            </Card>

            <Card variant="glass" className="mt-6">
              <CardHeader>
                <CardTitle>{t('settings.about')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-[#a0a0b0] leading-relaxed">{t('settings.aboutText')}</p>
                <p className="text-sm text-[#6b6b80]">
                  {t('settings.version')}: <span className="text-white font-mono">{appVersion || '1.0.0'}</span>
                </p>
                <div className="flex gap-3 text-sm">
                  <a href="https://ely.by" target="_blank" rel="noreferrer" className="text-[#e94560] hover:underline">
                    Ely.by
                  </a>
                  <a href="https://xmcl.app" target="_blank" rel="noreferrer" className="text-[#e94560] hover:underline">
                    XMCL (design inspiration)
                  </a>
                </div>
              </CardContent>
            </Card>
          </TabContent>
        </Tabs>
      </div>
    </div>
  );
}