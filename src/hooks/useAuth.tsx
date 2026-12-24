import { useState, useEffect, createContext, useContext, useCallback, ReactNode } from 'react';
import { AuthProfile, GameSettings, Instance } from '../types';
import {
  getProfiles,
  upsertProfile,
  removeProfile as storageRemoveProfile,
  getActiveProfileId,
  setActiveProfileId,
  getSettings,
  saveSettings,
  getInstances,
  addInstance as storageAddInstance,
  updateInstance as storageUpdateInstance,
  removeInstance as storageRemoveInstance,
} from '../utils/storage';
import { createOfflineProfile, authenticateElyBy, profileFromElySession } from '../utils/auth';

interface AuthContextType {
  profiles: AuthProfile[];
  activeProfile: AuthProfile | null;
  settings: GameSettings;
  instances: Instance[];
  addOfflineProfile: (username: string) => Promise<AuthProfile>;
  addElyByProfile: (username: string, password: string, totp?: string) => Promise<AuthProfile>;
  removeProfile: (id: string) => void;
  setActiveProfile: (profile: AuthProfile | null) => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  addInstance: (instance: Instance) => void;
  updateInstance: (id: string, patch: Partial<Instance>) => void;
  removeInstance: (id: string) => void;
  refreshData: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<AuthProfile[]>(() => getProfiles());
  const [activeProfile, setActiveProfileState] = useState<AuthProfile | null>(() => {
    const id = getActiveProfileId();
    return getProfiles().find((p) => p.id === id) ?? null;
  });
  const [settings, setSettingsState] = useState<GameSettings>(() => getSettings());
  const [instances, setInstances] = useState<Instance[]>(() => getInstances());

  const refreshData = useCallback(() => {
    const storedProfiles = getProfiles();
    setProfiles(storedProfiles);
    const id = getActiveProfileId();
    setActiveProfileState(storedProfiles.find((p) => p.id === id) ?? null);
    setSettingsState(getSettings());
    setInstances(getInstances());
  }, []);

  // Keep Ely.by tokens fresh when the main process refreshes them mid-launch.
  useEffect(() => {
    if (!window.electronAPI) return;
    return window.electronAPI.onProfileUpdated((info) => {
      setProfiles((prev) => {
        const next = prev.map((p) =>
          p.type === 'elyby' && p.uuid === info.uuid
            ? { ...p, accessToken: info.accessToken, username: info.username }
            : p
        );
        const changed = next.find((p) => p.type === 'elyby' && p.uuid === info.uuid);
        if (changed) upsertProfile(changed);
        return next;
      });
      setActiveProfileState((prev) =>
        prev && prev.type === 'elyby' && prev.uuid === info.uuid
          ? { ...prev, accessToken: info.accessToken, username: info.username }
          : prev
      );
    });
  }, []);

  const handleAddOfflineProfile = useCallback(async (username: string): Promise<AuthProfile> => {
    const profile = createOfflineProfile(username);
    const next = upsertProfile(profile);
    setProfiles(next);
    setActiveProfileId(profile.id);
    setActiveProfileState(profile);
    return profile;
  }, []);

  const handleAddElyByProfile = useCallback(
    async (username: string, password: string, totp?: string): Promise<AuthProfile> => {
      const session = await authenticateElyBy(username, password, totp);
      const profile = profileFromElySession(session);
      const next = upsertProfile(profile);
      setProfiles(next);
      setActiveProfileId(profile.id);
      setActiveProfileState(profile);
      return profile;
    },
    []
  );

  const handleRemoveProfile = useCallback((id: string) => {
    const next = storageRemoveProfile(id);
    setProfiles(next);
    setActiveProfileState((prev) => {
      if (prev?.id === id) {
        setActiveProfileId(null);
        return null;
      }
      return prev;
    });
  }, []);

  const handleSetActiveProfile = useCallback((profile: AuthProfile | null) => {
    setActiveProfileId(profile?.id ?? null);
    setActiveProfileState(profile);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleAddInstance = useCallback((instance: Instance) => {
    setInstances(storageAddInstance(instance));
  }, []);

  const handleUpdateInstance = useCallback((id: string, patch: Partial<Instance>) => {
    setInstances(storageUpdateInstance(id, patch));
  }, []);

  const handleRemoveInstance = useCallback((id: string) => {
    setInstances(storageRemoveInstance(id));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profiles,
        activeProfile,
        settings,
        instances,
        addOfflineProfile: handleAddOfflineProfile,
        addElyByProfile: handleAddElyByProfile,
        removeProfile: handleRemoveProfile,
        setActiveProfile: handleSetActiveProfile,
        updateSettings: handleUpdateSettings,
        addInstance: handleAddInstance,
        updateInstance: handleUpdateInstance,
        removeInstance: handleRemoveInstance,
        refreshData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}