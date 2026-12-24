import { Home, Box, Layers, Settings, ChevronLeft, ChevronRight, Gamepad2 } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '../utils/cn';
import { useI18n } from '../i18n';
import { useAuth } from '../hooks/useAuth';
import { Avatar } from './Avatar';
import { avatarUrl } from '../utils/auth';
import { TranslationKey } from '../i18n';

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

const navigation: { path: string; icon: typeof Home; key: TranslationKey }[] = [
  { path: '/', icon: Home, key: 'nav.play' },
  { path: '/versions', icon: Box, key: 'nav.versions' },
  { path: '/instances', icon: Layers, key: 'nav.instances' },
  { path: '/settings', icon: Settings, key: 'nav.settings' },
];

export function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  const location = useLocation();
  const { t } = useI18n();
  const { activeProfile } = useAuth();

  return (
    <aside
      className="fixed left-0 top-0 h-full z-40 flex flex-col bg-[#16213e]/80 backdrop-blur-xl border-r border-[#2a2a4a] transition-[width] duration-300 ease-in-out"
      style={{ width: 'var(--sidebar-w)' }}
    >
      {/* Logo */}
      <div className={cn('app-drag flex items-center h-16 px-4 border-b border-[#2a2a4a] shrink-0', isCollapsed && 'justify-center px-0')}>
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e94560] to-[#ff6b6b] flex items-center justify-center shadow-[0_0_18px_rgba(233,69,96,0.4)] shrink-0">
          <Gamepad2 className="w-5 h-5 text-white" />
        </div>
        {!isCollapsed && (
          <div className="ml-3 min-w-0">
            <p className="font-bold text-white leading-tight truncate">Bust Launcher</p>
            <p className="text-[10px] text-[#6b6b80] leading-tight truncate">{t('nav.offlineMode')}</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto" aria-label="Main navigation">
        {navigation.map((item) => {
          const isActive =
            item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);
          return (
            <NavLink
              key={item.path}
              to={item.path}
              title={isCollapsed ? t(item.key) : undefined}
              className={cn(
                'relative flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group',
                isActive
                  ? 'bg-gradient-to-r from-[#e94560]/20 to-[#ff6b6b]/5 text-white border border-[#e94560]/30'
                  : 'text-[#a0a0b0] hover:text-white hover:bg-white/5 border border-transparent',
                isCollapsed && 'justify-center px-0'
              )}
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && !isCollapsed && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 rounded-r-full bg-[#e94560]" />
              )}
              <item.icon className={cn('w-5 h-5 shrink-0', isActive && 'text-[#e94560]')} aria-hidden="true" />
              {!isCollapsed && <span className="flex-1 font-medium text-sm">{t(item.key)}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer */}
      <div className={cn('p-3 border-t border-[#2a2a4a] shrink-0', isCollapsed && 'px-2')}>
        {!isCollapsed && activeProfile && (
          <div className="flex items-center gap-2.5 px-2 py-2 mb-2 rounded-xl bg-[#1a1a2e]/60 border border-[#2a2a4a]">
            <Avatar src={avatarUrl(activeProfile)} fallback={activeProfile.username} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">{activeProfile.username}</p>
              <p className="text-[10px] text-[#6b6b80]">
                {activeProfile.type === 'elyby' ? t('accounts.elyby') : t('accounts.offline')}
              </p>
            </div>
          </div>
        )}
        <button
          onClick={onToggle}
          className={cn(
            'w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#6b6b80] hover:text-white hover:bg-white/5 transition-colors text-sm',
            isCollapsed && 'justify-center px-0'
          )}
          aria-label={isCollapsed ? t('nav.expand') : t('nav.collapse')}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {!isCollapsed && <span>{t('nav.collapse')}</span>}
        </button>
      </div>
    </aside>
  );
}