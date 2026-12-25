import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { VersionCategory } from '../types';
import { getLastVersion, setLastVersion } from './useLaunch';
import { SUPPORTED_VERSIONS } from '../utils/versions';
import { VersionPickerModal } from '../components/VersionPickerModal';

interface VersionPickerContextType {
  selectedVersion: string;
  selectedCategory: VersionCategory;
  selectVersion: (id: string, category: VersionCategory) => void;
  isPickerOpen: boolean;
  tab: VersionCategory;
  setTab: (tab: VersionCategory) => void;
  openPicker: (tab?: VersionCategory) => void;
  closePicker: () => void;
}

const VersionPickerContext = createContext<VersionPickerContextType | null>(null);

const CATEGORY_KEY = 'bustlauncher_version_category';
const TAB_KEY = 'bustlauncher_picker_tab';

function isCategory(value: string | null): value is VersionCategory {
  return value === 'normal' || value === 'cheats' || value === 'installed';
}

export function VersionPickerProvider({ children }: { children: ReactNode }) {
  const [selectedVersion, setSelectedVersionState] = useState<string>(() => getLastVersion(SUPPORTED_VERSIONS[1].id));
  const [selectedCategory, setSelectedCategory] = useState<VersionCategory>(() => {
    try {
      const saved = localStorage.getItem(CATEGORY_KEY);
      if (isCategory(saved)) return saved;
    } catch {
      // ignore
    }
    return 'normal';
  });
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [tab, setTabState] = useState<VersionCategory>(() => {
    try {
      const saved = localStorage.getItem(TAB_KEY);
      if (isCategory(saved)) return saved;
    } catch {
      // ignore
    }
    return 'normal';
  });

  const setTab = useCallback((next: VersionCategory) => {
    setTabState(next);
    try {
      localStorage.setItem(TAB_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const selectVersion = useCallback((id: string, category: VersionCategory) => {
    setSelectedVersionState(id);
    setSelectedCategory(category);
    setLastVersion(id);
    try {
      localStorage.setItem(CATEGORY_KEY, category);
    } catch {
      // ignore
    }
  }, []);

  const openPicker = useCallback(
    (nextTab?: VersionCategory) => {
      if (nextTab) setTab(nextTab);
      setIsPickerOpen(true);
    },
    [setTab]
  );

  const closePicker = useCallback(() => setIsPickerOpen(false), []);

  return (
    <VersionPickerContext.Provider
      value={{
        selectedVersion,
        selectedCategory,
        selectVersion,
        isPickerOpen,
        tab,
        setTab,
        openPicker,
        closePicker,
      }}
    >
      {children}
      <VersionPickerModal />
    </VersionPickerContext.Provider>
  );
}

export function useVersionPicker(): VersionPickerContextType {
  const ctx = useContext(VersionPickerContext);
  if (!ctx) throw new Error('useVersionPicker must be used within a VersionPickerProvider');
  return ctx;
}
