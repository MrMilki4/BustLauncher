import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, RefreshCw, Download, Trash2, Check, Loader2, Layers, Flame, HardDrive, Info } from 'lucide-react';
import { Badge } from './Badge';
import { Button } from './Button';
import { Progress } from './Progress';
import { useToast } from './Toast';
import { useAuth } from '../hooks/useAuth';
import { useLaunch } from '../hooks/useLaunch';
import { useVersionPicker } from '../hooks/useVersionPicker';
import { useI18n, TranslationKey } from '../i18n';
import { SUPPORTED_VERSIONS, findVersion, getVersionColor, formatDate } from '../utils/versions';
import { InstallProgress, ReleaseVersionInfo, VersionCategory } from '../types';
import { cn } from '../utils/cn';

const TAB_META: Record<VersionCategory, { label: TranslationKey; icon: typeof Layers }> = {
  normal: { label: 'picker.tabNormal', icon: Layers },
  cheats: { label: 'picker.tabCheats', icon: Flame },
  installed: { label: 'picker.tabInstalled', icon: HardDrive },
};

export function VersionPickerModal() {
  const { isPickerOpen, closePicker, tab, setTab, selectedVersion, selectedCategory, selectVersion } = useVersionPicker();
  const { settings } = useAuth();
  const { installed, refreshInstalled, gameRunning, runningVersion } = useLaunch();
  const { toast } = useToast();
  const { t, language } = useI18n();

  const [releaseVersions, setReleaseVersions] = useState<ReleaseVersionInfo[]>([]);
  const [loadingReleases, setLoadingReleases] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [progress, setProgress] = useState<Record<string, InstallProgress>>({});
  const [confirmUninstallId, setConfirmUninstallId] = useState<string | null>(null);
  const [uninstallingId, setUninstallingId] = useState<string | null>(null);
  const [defaultGameDir, setDefaultGameDir] = useState('');
  const startedByModal = useRef<Set<string>>(new Set());

  useEffect(() => {
    window.electronAPI?.getDefaultGameDir().then(setDefaultGameDir).catch(() => {});
  }, []);

  const loadReleases = async (force = false) => {
    if (!window.electronAPI) return;
    if (force) setRefreshing(true);
    else setLoadingReleases(true);
    setLoadError(null);
    try {
      const result = await window.electronAPI.getReleaseVersions(force);
      if (result.success && result.versions) setReleaseVersions(result.versions);
      else setLoadError(result.error || t('picker.loadError'));
    } catch (err: any) {
      setLoadError(err?.message || t('picker.loadError'));
    }
    setLoadingReleases(false);
    setRefreshing(false);
  };

  useEffect(() => {
    if (isPickerOpen && releaseVersions.length === 0 && !loadingReleases) loadReleases(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPickerOpen]);

  useEffect(() => {
    if (!window.electronAPI) return;
    return window.electronAPI.onInstallProgress((p) => {
      setProgress((prev) => ({ ...prev, [p.version]: p }));
    });
  }, []);

  useEffect(() => {
    if (!isPickerOpen) {
      setConfirmUninstallId(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePicker();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = 'unset';
    };
  }, [isPickerOpen, closePicker]);

  useEffect(() => {
    if (!confirmUninstallId) return;
    const timer = setTimeout(() => setConfirmUninstallId(null), 4000);
    return () => clearTimeout(timer);
  }, [confirmUninstallId]);

  const handleInstall = async (id: string) => {
    if (!window.electronAPI || progress[id]) return;
    startedByModal.current.add(id);
    setProgress((prev) => ({ ...prev, [id]: { version: id, phase: 'version', task: '', percent: 0 } }));
    const result = await window.electronAPI.installVersion({ gameDir: settings.gameDir || undefined, version: id });
    setProgress((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    startedByModal.current.delete(id);
    if (!result.success) {
      toast(`${t('versions.installFailed', { version: id })}: ${result.error}`, 'error');
      return;
    }
    await refreshInstalled();
    toast(t('versions.installedOk', { version: id }), 'success');
  };

  const handleUninstall = async (id: string) => {
    if (!window.electronAPI) return;
    if (confirmUninstallId !== id) {
      setConfirmUninstallId(id);
      return;
    }
    setConfirmUninstallId(null);
    setUninstallingId(id);
    const result = await window.electronAPI.uninstallVersion({ gameDir: settings.gameDir || undefined, version: id });
    setUninstallingId(null);
    if (result.success) {
      toast(t('versions.uninstalled', { version: id }), 'success');
      await refreshInstalled();
    } else {
      toast(result.error || t('common.error'), 'error');
    }
  };

  const handleSelect = (id: string, category: VersionCategory = tab) => {
    selectVersion(id, category);
    closePicker();
  };

  const query = search.trim().toLowerCase();
  const matches = (id: string) => !query || id.toLowerCase().includes(query);

  const filteredReleases = useMemo(() => releaseVersions.filter((v) => matches(v.id)), [releaseVersions, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const filteredCheats = useMemo(() => SUPPORTED_VERSIONS.filter((v) => matches(v.id)), [query]); // eslint-disable-line react-hooks/exhaustive-deps
  const filteredInstalled = useMemo(() => installed.filter((id) => matches(id)), [installed, query]); // eslint-disable-line react-hooks/exhaustive-deps

  const installedDir = settings.gameDir || defaultGameDir;

  const renderRow = (opts: { id: string; releaseTime?: string; javaMajor?: number; showCheatsTag?: boolean }) => {
    const { id, releaseTime, javaMajor, showCheatsTag } = opts;
    const isInst = installed.includes(id);
    const isSelected = selectedVersion === id && selectedCategory === tab;
    const p = progress[id];
    const shortLabel = id.split('.').slice(0, 2).join('.');

    return (
      <div
        key={id}
        onClick={() => handleSelect(id)}
        className={cn(
          'group flex items-center gap-4 p-3.5 rounded-xl border cursor-pointer transition-all duration-150',
          isSelected
            ? 'bg-[#e94560]/10 border-[#e94560]/50 shadow-[0_0_20px_rgba(233,69,96,0.12)]'
            : 'bg-[#1a1a2e]/70 border-[#26263f] hover:border-[#3a3a5a] hover:bg-[#1e1e36]'
        )}
      >
        <div
          className={cn(
            'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold bg-white/[0.04] border border-white/5',
            getVersionColor(id)
          )}
        >
          {shortLabel}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn('font-semibold text-base', getVersionColor(id))}>{id}</span>
            {showCheatsTag && (
              <Badge variant="warning" size="sm">
                {t('picker.cheatsTag')}
              </Badge>
            )}
            {isInst && (
              <Badge variant="success" size="sm">
                {t('versions.installed')}
              </Badge>
            )}
          </div>
          <div className="text-xs text-[#6b6b80] mt-1 flex items-center gap-2 flex-wrap">
            {releaseTime && <span>{formatDate(releaseTime, language)}</span>}
            {javaMajor !== undefined && (
              <span>
                {releaseTime ? '· ' : ''}
                {t('versions.java', { major: javaMajor })}
              </span>
            )}
            {!releaseTime && javaMajor === undefined && <span>{t('picker.javaAuto')}</span>}
          </div>
        </div>

        {p && (
          <div className="w-40 shrink-0 space-y-1" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-xs text-[#a0a0b0]">
              <span className="flex items-center gap-1 truncate">
                <Loader2 className="w-3 h-3 animate-spin text-[#e94560]" />
                {t('versions.downloading')}
              </span>
              <span className="font-mono">{p.percent}%</span>
            </div>
            <Progress value={p.percent} />
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
          {tab === 'installed' && isInst && (
            <button
              disabled={uninstallingId === id || (gameRunning && runningVersion === id)}
              onClick={() => handleUninstall(id)}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50',
                confirmUninstallId === id
                  ? 'bg-red-500/20 border-red-500/50 text-red-300'
                  : 'bg-white/[0.03] border-[#2a2a4a] text-[#a0a0b0] hover:text-red-400 hover:border-red-500/40'
              )}
              title={t('versions.uninstall')}
            >
              {uninstallingId === id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              {confirmUninstallId === id && <span>{t('picker.confirmUninstall')}</span>}
            </button>
          )}

          {!isInst && !p && (
            <Button
              variant="secondary"
              size="sm"
              disabled={gameRunning}
              onClick={() => handleInstall(id)}
            >
              <Download className="w-3.5 h-3.5 mr-1" />
              {t('versions.install')}
            </Button>
          )}

          {isSelected ? (
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-[#e94560]">
              <Check className="w-4 h-4" />
              {t('picker.selected')}
            </span>
          ) : (
            <Button size="sm" onClick={() => handleSelect(id)}>
              {t('picker.select')}
            </Button>
          )}
        </div>
      </div>
    );
  };

  if (!isPickerOpen) return null;

  const tabCounts: Record<VersionCategory, number | null> = {
    normal: releaseVersions.length || null,
    cheats: SUPPORTED_VERSIONS.length,
    installed: installed.length,
  };

  const activeCount = tab === 'normal' ? filteredReleases.length : tab === 'cheats' ? filteredCheats.length : filteredInstalled.length;

  const modal = (
    <div className="fixed inset-0 z-40 flex items-start justify-center pt-20 px-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={closePicker} />

      <div className="relative w-full max-w-5xl h-[80vh] max-h-[780px] flex flex-col rounded-2xl border border-[#2a2a4a] bg-[#131a30] shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#2a2a4a] bg-[#16213e]/80 shrink-0">
          <div>
            <h2 className="text-xl font-bold text-white">{t('picker.title')}</h2>
            <p className="text-sm text-[#a0a0b0] mt-0.5">{t('picker.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={refreshing || loadingReleases}
              onClick={async () => {
                setRefreshing(true);
                await Promise.all([loadReleases(true), refreshInstalled()]);
                setRefreshing(false);
              }}
            >
              <RefreshCw className={cn('w-4 h-4 mr-1.5', refreshing && 'animate-spin')} />
              {t('picker.refresh')}
            </Button>
            <button
              onClick={closePicker}
              className="p-2 rounded-lg text-[#a0a0b0] hover:text-white hover:bg-white/5 transition-colors"
              aria-label={t('common.close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs + search */}
        <div className="px-6 pt-4 pb-3 space-y-3 border-b border-[#2a2a4a]/70 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {(Object.keys(TAB_META) as VersionCategory[]).map((key) => {
              const meta = TAB_META[key];
              const Icon = meta.icon;
              const active = tab === key;
              const count = tabCounts[key];
              return (
                <button
                  key={key}
                  data-tab={key}
                  onClick={() => setTab(key)}
                  className={cn(
                    'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-all',
                    active
                      ? 'bg-[#e94560]/15 border-[#e94560]/50 text-white shadow-[0_0_18px_rgba(233,69,96,0.18)]'
                      : 'bg-white/[0.02] border-[#2a2a4a] text-[#a0a0b0] hover:text-white hover:border-[#3a3a5a]'
                  )}
                >
                  <Icon className={cn('w-4 h-4', active ? 'text-[#e94560]' : 'text-[#6b6b80]')} />
                  {t(meta.label)}
                  {count !== null && (
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-md text-[11px] font-mono',
                        active ? 'bg-[#e94560]/25 text-white' : 'bg-white/5 text-[#8a8a9e]'
                      )}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6b6b80] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('picker.search')}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0f1526] border border-[#2a2a4a] text-sm text-white placeholder-[#6b6b80] focus:outline-none focus:border-[#e94560]/60 transition-colors"
              />
            </div>
            <span className="text-xs text-[#6b6b80] whitespace-nowrap">{t('picker.found', { count: activeCount })}</span>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
          {tab === 'normal' && (
            <>
              {loadingReleases && releaseVersions.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-[#a0a0b0] gap-3">
                  <Loader2 className="w-7 h-7 animate-spin text-[#e94560]" />
                  <p className="text-sm">{t('picker.loading')}</p>
                </div>
              ) : loadError && releaseVersions.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-[#a0a0b0] gap-3">
                  <p className="text-sm text-red-400">{loadError}</p>
                  <Button variant="secondary" size="sm" onClick={() => loadReleases(true)}>
                    {t('picker.retry')}
                  </Button>
                </div>
              ) : filteredReleases.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-[#6b6b80]">{t('picker.emptySearch')}</div>
              ) : (
                filteredReleases.map((v) =>
                  renderRow({
                    id: v.id,
                    releaseTime: v.releaseTime,
                    javaMajor: findVersion(v.id)?.javaMajor,
                  })
                )
              )}
            </>
          )}

          {tab === 'cheats' && (
            <>
              <div className="flex items-start gap-3 p-3.5 mb-3 rounded-xl bg-amber-500/[0.07] border border-amber-500/25 text-xs text-amber-200/80 leading-relaxed">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{t('picker.cheatsBanner')}</span>
              </div>
              {filteredCheats.length === 0 ? (
                <div className="py-16 text-center text-sm text-[#6b6b80]">{t('picker.emptySearch')}</div>
              ) : (
                filteredCheats.map((v) => renderRow({ id: v.id, releaseTime: v.releaseTime, javaMajor: v.javaMajor, showCheatsTag: true }))
              )}
            </>
          )}

          {tab === 'installed' && (
            <>
              <div className="flex items-center gap-2 px-1 pb-1 text-xs text-[#6b6b80] truncate" title={installedDir}>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('picker.installedIn', { path: installedDir })}</span>
              </div>
              {filteredInstalled.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <p className="text-sm text-[#a0a0b0]">
                    {query ? t('picker.emptySearch') : t('picker.emptyInstalled')}
                  </p>
                  {!query && <p className="text-xs text-[#6b6b80]">{t('picker.emptyInstalledHint')}</p>}
                </div>
              ) : (
                filteredInstalled.map((id) => {
                  const known = findVersion(id);
                  return renderRow({ id, releaseTime: known?.releaseTime, javaMajor: known?.javaMajor });
                })
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 px-6 py-3.5 border-t border-[#2a2a4a] bg-[#16213e]/70 shrink-0">
          <div className="flex items-center gap-2 text-sm text-[#a0a0b0] min-w-0">
            <span>{t('picker.current')}:</span>
            <span className="font-semibold text-white">{selectedVersion}</span>
            <Badge variant={selectedCategory === 'cheats' ? 'warning' : 'outline'} size="sm">
              {t(TAB_META[selectedCategory].label)}
            </Badge>
          </div>
          <Button variant="secondary" size="sm" onClick={closePicker}>
            {t('common.close')}
          </Button>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
