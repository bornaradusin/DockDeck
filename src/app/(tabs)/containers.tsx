import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, SectionList, View } from 'react-native';
import { useApi } from '../../api/hooks';
import { useUsage } from '../../api/usage';
import { Ring } from '../../ui/Chart';
import { bytes } from '../../lib/format';
import { containerName } from '../../api/portainer';
import { ContainerSummary } from '../../api/types';
import { stateTone, useContainerActions } from '../../lib/containerActions';
import { TabHeader } from '../../ui/Header';
import { Badge, Card, Chips, Dot, Empty, ErrorBox, IconButton, Loading, SearchBar, T, useSheet } from '../../ui/kit';
import { space, usePalette } from '../../ui/theme';

type Filter = 'all' | 'running' | 'stopped' | 'unhealthy';

function ports(c: ContainerSummary): string {
  const seen = new Set<string>();
  for (const p of c.Ports) if (p.PublicPort) seen.add(`${p.PublicPort}→${p.PrivatePort}`);
  return [...seen].slice(0, 4).join('  ');
}

export default function Containers() {
  const p = usePalette();
  const q = useApi(['containers'], (api, env) => api.containers(env), { live: true });
  const info = useApi(['info'], (api, env) => api.info(env));
  const usage = useUsage(q.data);
  const cores = info.data?.NCPU ?? 1;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [grouped, setGrouped] = useState(true);
  const { actions } = useContainerActions();
  const { open, sheet } = useSheet();

  const list = useMemo(() => q.data ?? [], [q.data]);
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
      .sort((a, b) => containerName(a).localeCompare(containerName(b)));
    if (!grouped) return shown.length ? [{ title: '', data: shown }] : [];
    const groups = new Map<string, ContainerSummary[]>();
    for (const c of shown) {
      const key = c.Labels?.['com.docker.compose.project'] ?? c.Labels?.['com.docker.stack.namespace'] ?? '';
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
      .map(([title, data]) => ({ title: title || 'Standalone', data }));
  }, [list, search, filter, grouped]);

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader title="Containers" right={<IconButton icon={grouped ? 'list' : 'layers-outline'} onPress={() => setGrouped(!grouped)} />} />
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
          keyExtractor={(c) => c.Id}
          contentContainerStyle={{ padding: space.lg, paddingTop: 4, paddingBottom: 120, gap: 10 }}
          stickySectionHeadersEnabled={false}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={p.accent} />}
          ListEmptyComponent={<Empty title="No containers" message={search || filter !== 'all' ? 'Nothing matches.' : 'This environment has none.'} />}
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
            const u = usage.data?.[c.Id];
            return (
              <Card
                delay={index * 25}
                style={{ padding: 14, gap: 6 }}
                onPress={() => router.push(`/container/${c.Id}`)}
                onLongPress={() => open(containerName(c), actions(c), c.Image)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Dot tone={tone} />
                  <T weight="700" size={16} lines={1} style={{ flex: 1 }}>
                    {containerName(c)}
                  </T>
                  <IconButton icon="ellipsis-horizontal" color={p.textDim} onPress={() => open(containerName(c), actions(c), c.Image)} />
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
                        <Ring value={Math.min(100, u.cpu / cores)} size={40} stroke={4} label={`${Math.round(u.cpu)}`} labelSize={11} />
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
