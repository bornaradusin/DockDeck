import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useActiveServer, useServers } from '../store/servers';
import { useSettings } from '../store/settings';
import { Portainer } from './portainer';

export function useClient(): Portainer | null {
  const server = useActiveServer();
  return useMemo(() => (server ? new Portainer(server) : null), [server]);
}

/** The chosen environment's id, or null before one is chosen. */
export function useEnvId(): number | null {
  return useServers((s) => s.environmentId);
}

function useRefetch(live: boolean) {
  const seconds = useSettings((s) => s.refreshSeconds);
  return live && seconds > 0 ? seconds * 1000 : false;
}

/** A query against the active server and environment, refreshed every few seconds when live. */
export function useApi<T>(
  key: unknown[],
  fn: (api: Portainer, env: number) => Promise<T>,
  opts: { live?: boolean; needsEnv?: boolean; enabled?: boolean; interval?: number } = {},
) {
  const api = useClient();
  const env = useEnvId();
  const refetch = useRefetch(opts.live ?? false);
  const needsEnv = opts.needsEnv ?? true;
  return useQuery({
    queryKey: [api?.server.id, needsEnv ? env : null, ...key],
    queryFn: () => fn(api!, env ?? 0),
    enabled: !!api && (!needsEnv || env !== null) && (opts.enabled ?? true),
    refetchInterval: opts.interval ?? refetch,
  });
}

/** An action that refreshes everything on the server afterwards. */
export function useAction<V, R>(fn: (api: Portainer, env: number, vars: V) => Promise<R>) {
  const api = useClient();
  const env = useEnvId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => fn(api!, env ?? 0, vars),
    onSettled: () => qc.invalidateQueries({ queryKey: [api?.server.id] }),
  });
}
