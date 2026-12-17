import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useApi, useEnvId } from '../../api/hooks';
import { Stack } from '../../api/types';
import { ago } from '../../lib/format';
import { TabHeader } from '../../ui/Header';
import { Badge, Card, Empty, ErrorBox, IconButton, IconTile, Loading, Screen, SearchBar, T } from '../../ui/kit';
import { space, usePalette } from '../../ui/theme';

export default function Stacks() {
  const p = usePalette();
  const envId = useEnvId();
  const stacks = useApi(['stacks'], (api) => api.stacks(), { live: true });
  const containers = useApi(['containers'], (api, env) => api.containers(env), { live: true });
  const [search, setSearch] = useState('');

  const list = useMemo(
    () =>
      (stacks.data ?? [])
        .filter((s) => s.EndpointId === envId)
        .filter((s) => !search || s.Name.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => a.Name.localeCompare(b.Name)),
    [stacks.data, envId, search],
  );
  const counts = (s: Stack) => {
    const mine = (containers.data ?? []).filter(
      (c) => c.Labels?.['com.docker.compose.project'] === s.Name || c.Labels?.['com.docker.stack.namespace'] === s.Name,
    );
    return { running: mine.filter((c) => c.State === 'running').length, total: mine.length, unhealthy: mine.filter((c) => /\(unhealthy\)/.test(c.Status)).length };
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader title="Stacks" right={<IconButton icon="add-circle" size={28} onPress={() => router.push('/stack/new')} />} />
      <View style={{ paddingHorizontal: space.lg, paddingBottom: 6 }}>
        <SearchBar value={search} onChange={setSearch} placeholder="Search stacks" />
      </View>
      <Screen onRefresh={() => (stacks.refetch(), containers.refetch())} refreshing={stacks.isRefetching}>
        {stacks.isLoading && <Loading />}
        {stacks.error && <ErrorBox error={stacks.error} onRetry={() => stacks.refetch()} />}
        {!stacks.isLoading && !stacks.error && list.length === 0 && (
          <Empty icon="layers-outline" title="No stacks" message={search ? 'Nothing matches.' : 'Stacks made in Portainer on this environment show here.'} />
        )}
        {list.map((s, i) => {
          const n = counts(s);
          const active = s.Status === 1;
          const tone = !active ? 'neutral' : n.unhealthy ? 'red' : n.total && n.running < n.total ? 'amber' : 'green';
          return (
            <Card key={s.Id} delay={i * 30} onPress={() => router.push(`/stack/${s.Id}`)} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <IconTile icon={s.GitConfig ? 'git-branch' : s.Type === 1 ? 'git-network' : 'layers'} tone={active ? 'accent' : 'neutral'} size={40} />
                <View style={{ flex: 1 }}>
                  <T size={16} weight="700" lines={1}>
                    {s.Name}
                  </T>
                  <T size={13} dim>
                    {s.Type === 1 ? 'Swarm' : 'Compose'}
                    {s.GitConfig ? ' · from Git' : ''} · updated {ago(s.UpdateDate || s.CreationDate)}
                  </T>
                </View>
                <Badge label={!active ? 'Stopped' : `${n.running}/${n.total}`} tone={tone} />
              </View>
            </Card>
          );
        })}
      </Screen>
    </View>
  );
}
