// Every environment on the server at once: each one's containers, host size and usage, for the
// Hosts tab and the summary on Home. Both use the same query, so the server is asked only once.
import { useQuery } from '@tanstack/react-query';
import { useClient } from './hooks';
import { Portainer } from './portainer';
import { isKubernetes, type ContainerSummary, type Environment } from './types';
import { measure, totalUsage, type UsageMap } from './usage';

export type Host = {
  env: Environment;
  /** Why it has no live numbers: down, Kubernetes, or the error it gave. */
  problem?: string;
  cores: number;
  memTotal: number;
  containers: ContainerSummary[];
  usage: UsageMap;
};

export const liveHost = (e: Environment) => !isKubernetes(e) && e.Status === 1;

async function host(api: Portainer, env: Environment): Promise<Host> {
  const s = env.Snapshots?.[0];
  const base: Host = { env, cores: s?.TotalCPU ?? 0, memTotal: s?.TotalMemory ?? 0, containers: [], usage: {} };
  if (isKubernetes(env)) return { ...base, problem: 'Kubernetes' };
  if (env.Status !== 1) return { ...base, problem: 'Down' };
  try {
    const [info, containers] = await Promise.all([api.info(env.Id), api.containers(env.Id)]);
    const usage = await measure(api, env.Id, containers);
    return { ...base, cores: info.NCPU, memTotal: info.MemTotal, containers, usage };
  } catch (e) {
    return { ...base, problem: e instanceof Error ? e.message : 'Not reachable' };
  }
}

/** All the server's environments, measured together. */
export function useFleet(envs: Environment[] | undefined, enabled = true) {
  const api = useClient();
  const list = envs ?? [];
  const running = list.reduce((a, e) => a + (e.Snapshots?.[0]?.RunningContainerCount ?? 0), 0);
  return useQuery({
    queryKey: [api?.server.id, 'fleet', list.map((e) => `${e.Id}:${e.Status}`).join(',')],
    queryFn: async () => {
      const hosts: Host[] = [];
      // A couple of environments at a time, so a slow agent doesn't hold up the rest for long.
      for (let i = 0; i < list.length; i += 3) hosts.push(...(await Promise.all(list.slice(i, i + 3).map((e) => host(api!, e)))));
      return hosts;
    },
    enabled: !!api && enabled && list.length > 0,
    refetchInterval: Math.max(15000, running * 300),
    placeholderData: (prev) => prev,
  });
}

/** Everything added up: all the hosts' cores and memory, and all their containers' use of them. */
export function fleetTotals(hosts: Host[] | undefined) {
  const live = (hosts ?? []).filter((h) => !h.problem);
  const cores = live.reduce((a, h) => a + h.cores, 0);
  const memTotal = live.reduce((a, h) => a + h.memTotal, 0);
  const usage: UsageMap = {};
  for (const h of live) for (const [id, u] of Object.entries(h.usage)) usage[`${h.env.Id}/${id}`] = u;
  const containers = live.flatMap((h) => h.containers);
  return {
    ...totalUsage(usage, cores, memTotal),
    cores,
    memTotal,
    hosts: live.length,
    running: containers.filter((c) => c.State === 'running').length,
    total: containers.length,
    unhealthy: containers.filter((c) => /\(unhealthy\)/.test(c.Status)).length,
  };
}
