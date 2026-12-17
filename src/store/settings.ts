import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

export type ThemeChoice = 'system' | 'dark' | 'light';

type Settings = {
  loaded: boolean;
  theme: ThemeChoice;
  biometricLock: boolean;
  alerts: boolean;
  refreshSeconds: number;
  setTheme: (t: ThemeChoice) => void;
  setBiometricLock: (v: boolean) => void;
  setAlerts: (v: boolean) => void;
  setRefreshSeconds: (v: number) => void;
  load: () => Promise<void>;
};

const KEY = 'dockdeck.settings';

type Saved = Pick<Settings, 'theme' | 'biometricLock' | 'alerts' | 'refreshSeconds'>;

function save(s: Saved) {
  SecureStore.setItemAsync(KEY, JSON.stringify(s)).catch(() => {});
}

export const useSettings = create<Settings>((set, get) => {
  const update = (patch: Partial<Saved>) => {
    set(patch);
    const { theme, biometricLock, alerts, refreshSeconds } = { ...get(), ...patch };
    save({ theme, biometricLock, alerts, refreshSeconds });
  };
  return {
    loaded: false,
    theme: 'system',
    biometricLock: false,
    alerts: false,
    refreshSeconds: 10,
    setTheme: (theme) => update({ theme }),
    setBiometricLock: (biometricLock) => update({ biometricLock }),
    setAlerts: (alerts) => update({ alerts }),
    setRefreshSeconds: (refreshSeconds) => update({ refreshSeconds }),
    load: async () => {
      try {
        const raw = await SecureStore.getItemAsync(KEY);
        if (raw) set({ ...(JSON.parse(raw) as Partial<Saved>) });
      } catch {}
      set({ loaded: true });
    },
  };
});
