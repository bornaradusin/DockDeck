// Every running container's CPU and memory at once, for the usage circles. Docker answers this
// one container at a time, so the containers are asked a few at a time and the answers summed.
import { useApi } from './hooks';
import { containerName, cpuPercent, memoryUsed, Portainer } from './portainer';
import type { ContainerSummary } from './types';

export type Usage = {
  /** CPU as Docker counts it: 100 is one core in full use. */
  cpu: number;
  memory: number;
  /** The container's memory limit, or the host's memory when it has none. */
  limit: number;
};

export type UsageMap = Record<string, Usage>;

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i]);
      } catch {
        out[i] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

/** Measures the running containers of one environment, a few at a time. */
export async function measure(api: Portainer, env: number, containers: ContainerSummary[]): Promise<UsageMap> {
  const running = containers.filter((c) => c.State === 'running');
  const stats = await inBatches(running, 6, (c) => api.stats(env, c.Id));
  const map: UsageMap = {};
  running.forEach((c, i) => {
    const s = stats[i];
    if (s) map[c.Id] = { cpu: cpuPercent(s), memory: memoryUsed(s), limit: s.memory_stats.limit ?? 0 };
  });
  return map;
}

/** The running containers' usage, refreshed every 10 seconds (slower with very many containers). */
export function useUsage(containers: ContainerSummary[] | undefined, enabled = true) {
  const running = (containers ?? []).filter((c) => c.State === 'running');
  const ids = running.map((c) => c.Id).sort();
  return useApi(
    ['usage', ids.join(',')],
    (api, env) => measure(api, env, running),
    { enabled: enabled && running.length > 0, interval: Math.max(10000, running.length * 400) },
  );
}

/** The containers' usage summed, as parts of the host: CPU across all its cores, memory of all its memory. */
export function totalUsage(map: UsageMap | undefined, cores: number, memTotal: number) {
  const list = Object.values(map ?? {});
  const cpu = list.reduce((a, u) => a + u.cpu, 0);
  const memory = list.reduce((a, u) => a + u.memory, 0);
  return {
    cpuOfHost: cores > 0 ? Math.min(100, cpu / cores) : 0,
    coresUsed: cpu / 100,
    memory,
    memoryOfHost: memTotal > 0 ? Math.min(100, (memory / memTotal) * 100) : 0,
  };
}

/** The busiest containers by CPU, then memory. */
export function busiest(map: UsageMap | undefined, containers: ContainerSummary[] | undefined, count = 3) {
  return (containers ?? [])
    .filter((c) => map?.[c.Id])
    .map((c) => ({ id: c.Id, name: containerName(c), ...map![c.Id] }))
    .sort((a, b) => b.cpu - a.cpu || b.memory - a.memory)
    .slice(0, count);
}
