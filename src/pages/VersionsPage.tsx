import { useState, useEffect } from 'react';
import { Download, Trash2, Info, CheckCircle, Loader2, FolderOpen, RefreshCw, Cpu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Badge } from '../components/Badge';
import { Progress } from '../components/Progress';
import { Modal, ConfirmDialog } from '../components/Modal';
import { Tabs, TabsList, TabTrigger, TabContent } from '../components/Tabs';
import { useAuth } from '../hooks/useAuth';
import { useLaunch } from '../hooks/useLaunch';
import { useVersionPicker } from '../hooks/useVersionPicker';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n';
import { SUPPORTED_VERSIONS, findVersion, getVersionColor, formatDate, formatBytes } from '../utils/versions';
import { InstallProgress, VersionDetails } from '../types';
import { cn } from '../utils/cn';

export function VersionsPage() {
  const { settings } = useAuth();
  const { installed, refreshInstalled } = useLaunch();
  const { selectVersion } = useVersionPicker();
  const { toast } = useToast();
  const { t, language } = useI18n();
  const navigate = useNavigate();

  const [progress, setProgress] = useState<Record<string, InstallProgress>>({});
  const [details, setDetails] = useState<VersionDetails | null>(null);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [uninstallTarget, setUninstallTarget] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!window.electronAPI) return;
    return window.electronAPI.onInstallProgress((p) => {
      setProgress((prev) => ({ ...prev, [p.version]: p }));
      if (p.phase === 'done' && p.percent >= 100) {
        refreshInstalled();
        toast(t('versions.installedOk', { version: p.version }), 'success');
        setTimeout(() => {
          setProgress((prev) => {
            const next = { ...prev };
            delete next[p.version];
            return next;
          });
        }, 1500);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isInstalling = (id: string) => progress[id] !== undefined && progress[id].phase !== 'done';

  const handleInstall = async (id: string) => {
    if (!window.electronAPI) return;
    setProgress((prev) => ({ ...prev, [id]: { version: id, phase: 'version', task: '', percent: 0 } }));
    const result = await window.electronAPI.installVersion({ gameDir: settings.gameDir || undefined, version: id });
    if (!result.success) {
      toast(`${t('versions.installFailed', { version: id })}: ${result.error}`, 'error');
      setProgress((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleUninstall = async () => {
    if (!uninstallTarget || !window.electronAPI) return;
    const id = uninstallTarget;
    setUninstallTarget(null);
    const result = await window.electronAPI.uninstallVersion({ gameDir: settings.gameDir || undefined, version: id });
    if (result.success) {
      toast(t('versions.uninstalled', { version: id }), 'success');
      refreshInstalled();
    } else {
      toast(result.error || t('common.error'), 'error');
    }
  };

  const handleShowDetails = async (id: string) => {
    setDetailsFor(id);
    setDetails(null);
    setLoadingDetails(true);
    if (window.electronAPI) {
      const result = await window.electronAPI.getVersionDetails({ gameDir: settings.gameDir || undefined, version: id });
      if (result.success && result.details) setDetails(result.details);
    }
    setLoadingDetails(false);
  };

  const handlePlay = (id: string) => {
    selectVersion(id, 'normal');
    navigate('/');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await window.electronAPI?.refreshManifest();
    await refreshInstalled();
    setRefreshing(false);
  };

  const renderCard = (id: string) => {
    const version = findVersion(id);
    if (!version) return null;
    const installedHere = installed.includes(id);
    const installing = isInstalling(id);
    const p = progress[id];

    return (
      <Card key={id} hover variant="glass" className="flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn('text-lg font-bold', getVersionColor(id))}>{version.name}</span>
              <Badge variant="outline" size="sm">{t('versions.release')}</Badge>
              {installedHere && <Badge variant="success" size="sm">{t('versions.installed')}</Badge>}
            </div>
            <p className="text-sm text-[#a0a0b0] mt-1.5">
              {t('versions.releasedOn', { date: formatDate(version.releaseTime, language) })}
            </p>
            <p className="text-xs text-[#6b6b80] mt-1 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              {t('versions.java', { major: version.javaMajor })}
            </p>
          </div>
          {installedHere && <CheckCircle className="w-5 h-5 text-[#4ade80] shrink-0" />}
        </div>

        {installing && p && (
          <div className="mt-4 space-y-1.5">
            <div className="flex justify-between text-xs text-[#a0a0b0]">
              <span className="truncate">{p.task || t('versions.downloading')}</span>
              <span className="font-mono shrink-0 ml-2">{p.percent}%</span>
            </div>
            <Progress value={p.percent} size="sm" animated />
          </div>
        )}

        <div className="mt-4 pt-2 flex gap-2 mt-auto">
          {installedHere ? (
            <>
              <Button size="sm" className="flex-1" onClick={() => handlePlay(id)} disabled={installing}>
                {t('instances.play')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handleShowDetails(id)} title={t('versions.details')}>
                <Info className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-[#f87171] hover:text-[#f87171] hover:bg-red-500/10"
                onClick={() => setUninstallTarget(id)}
                disabled={installing}
                title={t('versions.uninstall')}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" className="flex-1" onClick={() => handleInstall(id)} disabled={installing} loading={installing}>
                {installing ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                    {p?.percent ?? 0}%
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 mr-1" />
                    {t('versions.install')}
                  </>
                )}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handleShowDetails(id)} title={t('versions.details')}>
                <Info className="w-4 h-4" />
              </Button>
            </>
          )}
        </div>
      </Card>
    );
  };

  const installedSupported = SUPPORTED_VERSIONS.filter((v) => installed.includes(v.id));

  return (
    <div className="p-6 md:p-8 animate-fade-in">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">{t('versions.title')}</h1>
            <p className="text-[#a0a0b0] mt-1">{t('versions.subtitle')}</p>
          </div>
          <Button variant="secondary" onClick={handleRefresh} loading={refreshing}>
            <RefreshCw className={cn('w-4 h-4 mr-1.5', refreshing && 'animate-spin')} />
            {t('common.refresh')}
          </Button>
        </div>

        <Tabs defaultValue="available" className="space-y-6">
          <TabsList>
            <TabTrigger value="available">
              {t('versions.available')} ({SUPPORTED_VERSIONS.length})
            </TabTrigger>
            <TabTrigger value="installed">
              {t('versions.installed')} ({installedSupported.length})
            </TabTrigger>
          </TabsList>

          <TabContent value="available">
            <div className="grid gap-4 md:grid-cols-2">{SUPPORTED_VERSIONS.map((v) => renderCard(v.id))}</div>
          </TabContent>

          <TabContent value="installed">
            {installedSupported.length === 0 ? (
              <Card variant="glass" className="text-center py-14">
                <div className="w-16 h-16 rounded-2xl bg-[#0f3460] flex items-center justify-center mx-auto mb-4">
                  <FolderOpen className="w-8 h-8 text-[#6b6b80]" />
                </div>
                <h3 className="text-lg font-medium text-white mb-1">{t('versions.empty')}</h3>
                <p className="text-[#a0a0b0]">{t('versions.emptyHint')}</p>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">{installedSupported.map((v) => renderCard(v.id))}</div>
            )}
          </TabContent>
        </Tabs>
      </div>

      {/* Details modal */}
      <Modal
        isOpen={!!detailsFor}
        onClose={() => {
          setDetailsFor(null);
          setDetails(null);
        }}
        title={detailsFor ?? undefined}
        size="lg"
      >
        {loadingDetails ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-8 h-8 animate-spin text-[#e94560]" />
          </div>
        ) : details ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { label: t('versions.type'), value: details.type },
              { label: t('versions.releaseTime'), value: formatDate(details.releaseTime, language) },
              { label: t('play.java'), value: `Java ${details.javaMajor} (${details.javaComponent})` },
              { label: t('versions.assets'), value: details.assets },
              { label: t('versions.libraries'), value: String(details.librariesCount) },
              { label: t('versions.clientSize'), value: formatBytes(details.clientSize) },
              { label: t('versions.assetsSize'), value: formatBytes(details.assetIndexSize) },
              { label: t('versions.mainClass'), value: details.mainClass, mono: true },
            ].map((row) => (
              <div key={row.label} className={cn(row.mono && 'sm:col-span-2')}>
                <p className="text-xs text-[#6b6b80] uppercase tracking-wider mb-1">{row.label}</p>
                <p className={cn('text-white', row.mono ? 'font-mono text-sm break-all' : 'font-medium')}>{row.value}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[#a0a0b0] text-center py-8">{t('common.error')}</p>
        )}
      </Modal>

      {/* Uninstall confirm */}
      <ConfirmDialog
        isOpen={!!uninstallTarget}
        onClose={() => setUninstallTarget(null)}
        onConfirm={handleUninstall}
        title={t('versions.confirmUninstall', { version: uninstallTarget ?? '' })}
        message={t('versions.confirmUninstallHint')}
        confirmText={t('versions.uninstall')}
        cancelText={t('common.cancel')}
        variant="danger"
      />
    </div>
  );
}