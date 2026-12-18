import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

/** A Portainer server the app talks to. Its secret (API key or password) lives in the
 * phone's secure storage, under its own key, never in the server list itself. */
export type Server = {
  id: string;
  name: string;
  url: string; // e.g. https://192.168.1.10:9443, no trailing slash
  auth: 'apikey' | 'password' | 'demo'; // demo: DockDeck's built-in demo server, no network at all
  username?: string;
};

type Servers = {
  loaded: boolean;
  servers: Server[];
  activeId: string | null;
  /** The environment (Portainer "endpoint") chosen on the active server. */
  environmentId: number | null;
  /** Home, Containers and Stacks show every environment at once. */
  all: boolean;
  load: () => Promise<void>;
  add: (server: Omit<Server, 'id'>, secret: string) => Promise<Server>;
  update: (server: Server, secret?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setActive: (id: string) => void;
  setEnvironment: (id: number | null) => void;
  setAll: (all: boolean) => void;
};

const LIST = 'dockdeck.servers';
const secretKey = (id: string) => `dockdeck.secret.${id}`;

export async function serverSecret(id: string): Promise<string | null> {
  return SecureStore.getItemAsync(secretKey(id));
}

function persist(state: Pick<Servers, 'servers' | 'activeId' | 'environmentId' | 'all'>) {
  SecureStore.setItemAsync(LIST, JSON.stringify(state)).catch(() => {});
}

export const useServers = create<Servers>((set, get) => {
  const save = () => {
    const { servers, activeId, environmentId, all } = get();
    persist({ servers, activeId, environmentId, all });
  };
  return {
    loaded: false,
    servers: [],
    activeId: null,
    environmentId: null,
    all: false,
    load: async () => {
      try {
        const raw = await SecureStore.getItemAsync(LIST);
        if (raw) {
          const saved = JSON.parse(raw) as Pick<Servers, 'servers' | 'activeId' | 'environmentId' | 'all'>;
          set({ servers: saved.servers ?? [], activeId: saved.activeId ?? null, environmentId: saved.environmentId ?? null, all: saved.all ?? false });
        }
      } catch {}
      set({ loaded: true });
    },
    add: async (server, secret) => {
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const full: Server = { ...server, id };
      await SecureStore.setItemAsync(secretKey(id), secret);
      set({ servers: [...get().servers, full], activeId: id, environmentId: null });
      save();
      return full;
    },
    update: async (server, secret) => {
      if (secret) await SecureStore.setItemAsync(secretKey(server.id), secret);
      set({ servers: get().servers.map((s) => (s.id === server.id ? server : s)) });
      save();
    },
    remove: async (id) => {
      await SecureStore.deleteItemAsync(secretKey(id)).catch(() => {});
      const servers = get().servers.filter((s) => s.id !== id);
      const activeId = get().activeId === id ? (servers[0]?.id ?? null) : get().activeId;
      set({ servers, activeId, environmentId: get().activeId === id ? null : get().environmentId });
      save();
    },
    setActive: (activeId) => {
      set({ activeId, environmentId: null, all: false });
      save();
    },
    setEnvironment: (environmentId) => {
      set({ environmentId });
      save();
    },
    setAll: (all) => {
      set({ all });
      save();
    },
  };
});

export function useActiveServer(): Server | null {
  return useServers((s) => s.servers.find((x) => x.id === s.activeId) ?? null);
}
