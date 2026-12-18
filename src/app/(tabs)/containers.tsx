import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, SectionList, View } from 'react-native';
import { useFleet } from '../../api/fleet';
import { useApi } from '../../api/hooks';
import { useUsage, type UsageMap } from '../../api/usage';
import { Ring } from '../../ui/Chart';
import { bytes } from '../../lib/format';
import { containerName } from '../../api/portainer';
import { ContainerSummary } from '../../api/types';
import { stateTone, useContainerActions } from '../../lib/containerActions';
import { useServers } from '../../store/servers';
import { TabHeader, useEnvironments } from '../../ui/Header';
import { Badge, Card, Chips, Dot, Empty, ErrorBox, IconButton, Loading, SearchBar, T, usePullRefresh, useSheet } from '../../ui/kit';
import { space, usePalette } from '../../ui/theme';

type Filter = 'all' | 'running' | 'stopped' | 'unhealthy';

/** A container and the environment it runs on. */
type Item = ContainerSummary & { envId: number; envName: string; key: string };

function ports(c: ContainerSummary): string {
  const seen = new Set<string>();
  for (const p of c.Ports) if (p.PublicPort) seen.add(`${p.PublicPort}→${p.PrivatePort}`);
  return [...seen].slice(0, 4).join('  ');
}

export default function Containers() {
  const p = usePalette();
  const envs = useEnvironments();
  const everything = envs.showAll;
  const current = envs.current;
  const one = useApi(['containers'], (api, env) => api.containers(env), { live: true, enabled: !everything });
  const fleet = useFleet(envs.data, everything);
  const q = everything ? fleet : one;
  const pull = usePullRefresh(q.isRefetching, () => void q.refetch());
  const oneUsage = useUsage(one.data, !everything);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  // Home's tiles open this tab on running, stopped or unhealthy containers.
  const params = useLocalSearchParams<{ filter?: Filter; at?: string }>();
  const [seen, setSeen] = useState<string | undefined>(undefined);
  if (params.at !== seen) {
    setSeen(params.at);
    if (params.filter && ['all', 'running', 'stopped', 'unhealthy'].includes(params.filter)) setFilter(params.filter);
  }
  const [grouped, setGrouped] = useState(true);
  const { actions } = useContainerActions();
  const { open, sheet } = useSheet();

  const list: Item[] = useMemo(() => {
    if (everything)
      return (fleet.data ?? []).flatMap((h) => h.containers.map((c) => ({ ...c, envId: h.env.Id, envName: h.env.Name, key: `${h.env.Id}/${c.Id}` })));
    const env = current;
    return (one.data ?? []).map((c) => ({ ...c, envId: env?.Id ?? 0, envName: env?.Name ?? '', key: c.Id }));
  }, [everything, fleet.data, one.data, current]);
  const usage: UsageMap = useMemo(() => {
    if (!everything) return oneUsage.data ?? {};
    const out: UsageMap = {};
    for (const h of fleet.data ?? []) for (const [id, u] of Object.entries(h.usage)) out[`${h.env.Id}/${id}`] = u;
    return out;
  }, [everything, oneUsage.data, fleet.data]);
  // Opening a container from the full list shows its own environment from then on.
  const pick = (c: Item) => {
    if (everything) useServers.getState().setEnvironment(c.envId);
  };
  const usageOf = (c: Item) => usage[everything ? c.key : c.Id];
  const counts = {
    all: list.length,
    running: list.filter((c) => c.State === 'running').length,
    stopped: list.filter((c) => c.State !== 'running').length,
    unhealthy: list.filter((c) => /\(unhealthy\)/.test(c.Status)).length,
  };

  const sections = useMemo(() => {
    const s = search.trim().toLowerCase();
    const shown = list
      .filter((c) =>
        filter === 'running' ? c.State === 'running' : filter === 'stopped' ? c.State !== 'running' : filter === 'unhealthy' ? /\(unhealthy\)/.test(c.Status) : true,
      )
      .filter((c) => !s || containerName(c).toLowerCase().includes(s) || c.Image.toLowerCase().includes(s))
      .sort((a, b) => (everything ? a.envName.localeCompare(b.envName) : 0) || containerName(a).localeCompare(containerName(b)));
    if (!grouped && !everything) return shown.length ? [{ title: '', data: shown }] : [];
    // Grouped by stack; with every environment shown, by environment first.
    const groups = new Map<string, { env: string; stack: string; data: Item[] }>();
    for (const c of shown) {
      const stack = grouped ? (c.Labels?.['com.docker.compose.project'] ?? c.Labels?.['com.docker.stack.namespace'] ?? '') : '';
      const env = everything ? c.envName : '';
      const key = `${env}\u0000${stack}`;
      const g = groups.get(key) ?? { env, stack, data: [] };
      g.data.push(c);
      groups.set(key, g);
    }
    const standalone = grouped ? 'Standalone' : '';
    return [...groups.values()]
      .sort((a, b) => a.env.localeCompare(b.env) || (a.stack === '' ? 1 : b.stack === '' ? -1 : a.stack.localeCompare(b.stack)))
      .map((g) => ({ title: [g.env, g.stack || standalone].filter(Boolean).join(' · '), data: g.data }));
  }, [list, search, filter, grouped, everything]);

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader title="Containers" all right={<IconButton icon={grouped ? 'list' : 'layers-outline'} onPress={() => setGrouped(!grouped)} />} />
      <View style={{ paddingHorizontal: space.lg, gap: 10, paddingBottom: 8 }}>
        <SearchBar value={search} onChange={setSearch} placeholder="Search name or image" />
        <Chips
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all', label: 'All', count: counts.all },
            { key: 'running', label: 'Running', count: counts.running },
            { key: 'stopped', label: 'Stopped', count: counts.stopped },
            ...(counts.unhealthy ? [{ key: 'unhealthy' as const, label: 'Unhealthy', count: counts.unhealthy }] : []),
          ]}
        />
      </View>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(c) => c.key}
          contentContainerStyle={{ padding: space.lg, paddingTop: 4, paddingBottom: 120, gap: 10 }}
          stickySectionHeadersEnabled={false}
          refreshControl={<RefreshControl {...pull} tintColor={p.accent} />}
          ListEmptyComponent={<Empty title="No containers" message={search || filter !== 'all' ? 'Nothing matches.' : everything ? 'No environment has any.' : 'This environment has none.'} />}
          renderSectionHeader={({ section }) =>
            section.title ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, marginBottom: 2, paddingHorizontal: 2 }}>
                <T size={13} weight="700" dim style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
                  {section.title}
                </T>
                <T size={13} faint>
                  {section.data.filter((c) => c.State === 'running').length}/{section.data.length}
                </T>
              </View>
            ) : null
          }
          renderItem={({ item: c, index }) => {
            const tone = stateTone(c);
            const pt = ports(c);
            const u = usageOf(c);
            return (
              <Card
                delay={index * 25}
                style={{ padding: 14, gap: 6 }}
                onPress={() => (pick(c), router.push(`/container/${c.Id}`))}
                onLongPress={() => (pick(c), open(containerName(c), actions(c), c.Image))}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Dot tone={tone} />
                  <T weight="700" size={16} lines={1} style={{ flex: 1 }}>
                    {containerName(c)}
                  </T>
                  <IconButton icon="ellipsis-horizontal" color={p.textDim} onPress={() => (pick(c), open(containerName(c), actions(c), c.Image))} />
                </View>
                <T size={13} dim lines={1} mono>
                  {c.Image}
                </T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Badge label={c.Status} tone={tone} />
                    {!!pt && (
                      <T size={12} faint mono>
                        {pt}
                      </T>
                    )}
                  </View>
                  {u && (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ alignItems: 'center' }}>
                        <Ring value={Math.min(100, u.cpu)} size={40} stroke={4} label={`${Math.round(u.cpu)}`} labelSize={11} />
                        <T size={10} faint>
                          CPU %
                        </T>
                      </View>
                      <View style={{ alignItems: 'center' }}>
                        <Ring value={u.limit ? (u.memory / u.limit) * 100 : 0} size={40} stroke={4} color={p.green} label={bytes(u.memory, u.memory >= 1024 ** 3 ? 1 : 0).replace(' ', '')} labelSize={9} />
                        <T size={10} faint>
                          RAM
                        </T>
                      </View>
                    </View>
                  )}
                </View>
              </Card>
            );
          }}
        />
      )}
      {sheet}
    </View>
  );
}
