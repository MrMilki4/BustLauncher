import { HashRouter, Routes, Route } from 'react-router-dom';
import { useState, useEffect, CSSProperties } from 'react';
import { AuthProvider } from './hooks/useAuth';
import { I18nProvider } from './i18n';
import { ToastProvider } from './components/Toast';
import { LaunchProvider } from './hooks/useLaunch';
import { VersionPickerProvider } from './hooks/useVersionPicker';
import { PlayPage } from './pages/PlayPage';
import { VersionsPage } from './pages/VersionsPage';
import { InstancesPage } from './pages/InstancesPage';
import { SettingsPage } from './pages/SettingsPage';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { AccountModals } from './components/AccountModals';

const SIDEBAR_KEY = 'bustlauncher_sidebar_collapsed';

function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  return (
    <div
      className="h-screen overflow-hidden bg-[#1a1a2e] text-white"
      style={{ '--sidebar-w': sidebarCollapsed ? '4rem' : '16rem' } as CSSProperties}
    >
      {/* Ambient glow */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(233,69,96,0.07),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(15,52,96,0.5),transparent_60%)]" />

      <Sidebar isCollapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((v) => !v)} />
      <Header />

      <main
        className="relative h-screen overflow-y-auto pt-16 transition-[margin] duration-300"
        style={{ marginLeft: 'var(--sidebar-w)' }}
      >
        <Routes>
          <Route path="/" element={<PlayPage />} />
          <Route path="/versions" element={<VersionsPage />} />
          <Route path="/instances" element={<InstancesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>

      <AccountModals />
    </div>
  );
}

function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <I18nProvider>
          <ToastProvider>
            <LaunchProvider>
              <VersionPickerProvider>
                <AppLayout />
              </VersionPickerProvider>
            </LaunchProvider>
          </ToastProvider>
        </I18nProvider>
      </AuthProvider>
    </HashRouter>
  );
}

export default App;