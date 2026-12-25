import { useState, useRef, useEffect } from 'react';
import { Minus, Square, X, ChevronDown, UserPlus, LogOut, Gamepad2, Layers, Flame } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { cn } from '../utils/cn';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { Tooltip } from './Tooltip';
import { useAuth } from '../hooks/useAuth';
import { useLaunch } from '../hooks/useLaunch';
import { useVersionPicker } from '../hooks/useVersionPicker';
import { useI18n } from '../i18n';
import { avatarUrl } from '../utils/auth';
import { openAddOfflineModal, openAddElyModal } from './AccountModals';

export function Header() {
  const { activeProfile, profiles, setActiveProfile } = useAuth();
  const { gameRunning } = useLaunch();
  const { selectedVersion, selectedCategory, openPicker } = useVersionPicker();
  const { t } = useI18n();
  const location = useLocation();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const pageKey =
    location.pathname === '/versions'
      ? 'nav.versions'
      : location.pathname === '/instances'
        ? 'nav.instances'
        : location.pathname === '/settings'
          ? 'nav.settings'
          : 'nav.play';

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setIsProfileOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const windowControl = (action: 'minimize' | 'maximize' | 'close') => {
    if (!window.electronAPI) return;
    if (action === 'minimize') window.electronAPI.minimizeWindow();
    else if (action === 'maximize') window.electronAPI.maximizeWindow();
    else window.electronAPI.closeWindow();
  };

  return (
    <header
      className="app-drag fixed top-0 right-0 h-16 z-30 flex items-center justify-between pl-6 pr-3 bg-[#16213e]/70 backdrop-blur-xl border-b border-[#2a2a4a] transition-[left] duration-300"
      style={{ left: 'var(--sidebar-w)' }}
    >
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-white">{t(pageKey)}</h1>
        <button
          data-testid="open-version-picker"
          onClick={() => openPicker()}
          className="app-no-drag flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-[#2a2a4a] hover:border-[#e94560]/50 hover:bg-white/[0.07] transition-all"
          title={t('picker.title')}
        >
          {selectedCategory === 'cheats' ? (
            <Flame className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Layers className="w-3.5 h-3.5 text-[#e94560]" />
          )}
          <span className="text-sm font-medium text-white">{selectedVersion}</span>
          {selectedCategory === 'cheats' && (
            <Badge variant="warning" size="sm">
              {t('picker.tabCheats')}
            </Badge>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-[#a0a0b0]" />
        </button>
        {gameRunning && (
          <Badge variant="success" size="sm" dot>
            {t('header.gameRunning')}
          </Badge>
        )}
      </div>

      <div className="app-no-drag flex items-center gap-2">
        {/* Account menu */}
        <div ref={profileRef} className="relative">
          <button
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className={cn(
              'flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl transition-all duration-200 hover:bg-white/5',
              isProfileOpen && 'bg-white/5'
            )}
            aria-haspopup="menu"
            aria-expanded={isProfileOpen}
          >
            <Avatar
              src={avatarUrl(activeProfile)}
              fallback={activeProfile?.username || '?'}
              size="sm"
              status={activeProfile ? 'online' : 'offline'}
            />
            <span className="text-sm font-medium text-white max-w-[120px] truncate hidden sm:block">
              {activeProfile?.username || t('header.addAccount')}
            </span>
            <ChevronDown className={cn('w-4 h-4 text-[#a0a0b0] transition-transform', isProfileOpen && 'rotate-180')} />
          </button>

          {isProfileOpen && (
            <div className="animate-in absolute right-0 top-full mt-2 w-64 rounded-xl border border-[#2a2a4a] bg-[#16213e]/95 backdrop-blur-xl shadow-[0_8px_30px_rgba(0,0,0,0.5)] overflow-hidden z-50">
              {activeProfile && (
                <div className="p-3 border-b border-[#2a2a4a] flex items-center gap-3">
                  <Avatar src={avatarUrl(activeProfile)} fallback={activeProfile.username} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-white truncate">{activeProfile.username}</p>
                    <Badge variant={activeProfile.type === 'elyby' ? 'success' : 'warning'} size="sm">
                      {activeProfile.type === 'elyby' ? t('accounts.elyby') : t('accounts.offline')}
                    </Badge>
                  </div>
                </div>
              )}
              <div className="py-1 max-h-56 overflow-y-auto">
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setActiveProfile(p);
                      setIsProfileOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/5',
                      activeProfile?.id === p.id && 'bg-[#e94560]/10'
                    )}
                  >
                    <Avatar src={avatarUrl(p)} fallback={p.username} size="sm" />
                    <span className="flex-1 min-w-0">
                      <span className={cn('block text-sm font-medium truncate', activeProfile?.id === p.id ? 'text-[#e94560]' : 'text-white')}>
                        {p.username}
                      </span>
                      <span className="block text-xs text-[#6b6b80]">
                        {p.type === 'elyby' ? t('accounts.elyby') : t('accounts.offline')}
                      </span>
                    </span>
                  </button>
                ))}
                {profiles.length === 0 && (
                  <p className="px-4 py-3 text-sm text-[#6b6b80] text-center">{t('accounts.empty')}</p>
                )}
              </div>
              <div className="border-t border-[#2a2a4a] py-1">
                <button
                  onClick={() => {
                    setIsProfileOpen(false);
                    openAddOfflineModal();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-white hover:bg-white/5 transition-colors"
                >
                  <UserPlus className="w-4 h-4 text-[#fbbf24]" />
                  {t('play.addOffline')}
                </button>
                <button
                  onClick={() => {
                    setIsProfileOpen(false);
                    openAddElyModal();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-white hover:bg-white/5 transition-colors"
                >
                  <Gamepad2 className="w-4 h-4 text-[#4ade80]" />
                  {t('play.addEly')}
                </button>
                {activeProfile && (
                  <button
                    onClick={() => {
                      setActiveProfile(null);
                      setIsProfileOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#f87171] hover:bg-red-500/10 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    {t('play.signOut')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Window controls */}
        <div className="flex items-center gap-1 ml-2 pl-3 border-l border-[#2a2a4a]">
          <Tooltip content={t('header.minimize')} position="bottom">
            <button
              onClick={() => windowControl('minimize')}
              className="p-2 rounded-lg text-[#a0a0b0] hover:text-white hover:bg-white/5 transition-colors"
              aria-label={t('header.minimize')}
            >
              <Minus className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip content={t('header.maximize')} position="bottom">
            <button
              onClick={() => windowControl('maximize')}
              className="p-2 rounded-lg text-[#a0a0b0] hover:text-white hover:bg-white/5 transition-colors"
              aria-label={t('header.maximize')}
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
          <Tooltip content={t('header.close')} position="bottom">
            <button
              onClick={() => windowControl('close')}
              className="p-2 rounded-lg text-[#a0a0b0] hover:text-white hover:bg-[#e94560] transition-colors"
              aria-label={t('header.close')}
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}