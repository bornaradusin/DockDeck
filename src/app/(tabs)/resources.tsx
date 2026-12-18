import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { liveHost } from '../../api/fleet';
import { useApi, useClient, useEnvId } from '../../api/hooks';
import { Portainer } from '../../api/portainer';
import type { ContainerSummary, Environment, ImageSummary, Network, Volume } from '../../api/types';
import { confirm, showError, success } from '../../lib/feedback';
import { ago, bytes, shortId } from '../../lib/format';
import { useServers } from '../../store/servers';
import { TabHeader, useEnvironments } from '../../ui/Header';
import { Badge, Button, Card, Empty, ErrorBox, IconButton, IconTile, Loading, Row, Screen, SearchBar, Segmented, SectionTitle, T, useSheet } from '../../ui/kit';
import { space, usePalette } from '../../ui/theme';

type Kind = 'images' | 'volumes' | 'networks';
type Item = ImageSummary | Volume | Network;
const BUILTIN_NETWORKS = ['bridge', 'host', 'none', 'ingress', 'docker_gwbridge'];
const NEW_SCREEN = { images: '/image/pull', volumes: '/volume/new', networks: '/network/new' } as const;

/** One environment's images, volumes or networks, with its containers to tell what is in use. */
type Group = { env: Environment | null; items: Item[]; containers: ContainerSummary[] };

const fetchKind = (api: Portainer, env: number, kind: Kind): Promise<Item[]> =>
  kind === 'images' ? api.images(env) : kind === 'volumes' ? api.volumes(env) : api.networks(env);

/** The images, volumes or networks of every environment that is up, with its containers to tell what is in use,
 * a few environments at a time. */
function useEverywhere(kind: Kind, envs: Environment[], enabled: boolean) {
  const api = useClient();
  const live = envs.filter(liveHost);
  return useQuery({
    queryKey: [api?.server.id, 'everywhere', kind, live.map((e) => e.Id).join(',')],
    queryFn: async () => {
      const out: Group[] = [];
      for (let i = 0; i < live.length; i += 3)
        out.push(
          ...(await Promise.all(live.slice(i, i + 3).map(async (env) => {
              const [items, containers] = await Promise.all([
                fetchKind(api!, env.Id, kind).catch(() => [] as Item[]),
                api!.containers(env.Id).catch(() => [] as ContainerSummary[]),
              ]);
              return { env, items, containers };
            }),
          )),
        );
      return out;
    },
    enabled: !!api && enabled && live.length > 0,
    refetchInterval: 30000,
    // Keep showing the list while environments come and go, but never one kind's list as another's:
    // images have no Name, and sorting them as volumes threw.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[2] === kind ? prev : undefined),
  });
}

export default function Resources() {
  const p = usePalette();
  const api = useClient();
  const qc = useQueryClient();
  const envId = useEnvId();
  const envs = useEnvironments();
  const everything = envs.showAll;
  const [kind, setKind] = useState<Kind>('images');
  const params = useLocalSearchParams<{ kind?: Kind; at?: string }>();
  const [seen, setSeen] = useState<string | undefined>(undefined);
  if (params.at !== seen) {
    setSeen(params.at);
    if (params.kind && ['images', 'volumes', 'networks'].includes(params.kind)) setKind(params.kind);
  }
  const [search, setSearch] = useState('');
  const [done, showDone] = useState<string | null>(null);
  const [pruning, setPruning] = useState(false);
  const { open, sheet } = useSheet();

  // One environment: its own list and containers. All of them: every environment's, side by side.
  const one = useApi(['resources', kind], (a, env) => fetchKind(a, env, kind), { live: true, enabled: !everything });
  const oneContainers = useApi(['containers'], (a, env) => a.containers(env), { enabled: !everything });
  const all = useEverywhere(kind, envs.data ?? [], everything);
  const q = everything ? all : one;

  const groups: Group[] = useMemo(() => {
    if (!everything) return one.data ? [{ env: null, items: one.data, containers: oneContainers.data ?? [] }] : [];
    return [...(all.data ?? [])].sort((a, b) => a.env!.Name.localeCompare(b.env!.Name));
  }, [everything, one.data, oneContainers.data, all.data]);

  const s = search.trim().toLowerCase();
  const total = groups.reduce((a, g) => a + g.items.length, 0);
  const size = kind === 'images' ? groups.reduce((a, g) => a + (g.items as ImageSummary[]).reduce((b, i) => b + i.Size, 0), 0) : 0;

  /** Opening an item from the full list shows its own environment from then on. */
  const pick = (env: Environment | null) => {
    if (env) useServers.getState().setEnvironment(env.Id);
  };

  const prune = async () => {
    const targets = everything ? groups.map((g) => g.env!.Id) : envId !== null ? [envId] : [];
    const where = everything ? ` on all ${targets.length} environments` : '';
    const ask =
      kind === 'images'
        ? ['Remove unused images?', `Every image no container uses is deleted${where}. They can be pulled again.`]
        : kind === 'volumes'
          ? ['Remove unused volumes?', `Every volume no container uses is deleted${where}, with its data. This can’t be undone.`]
          : ['Remove unused networks?', `Every network no container uses is removed${where}.`];
    if (!api || !(await confirm(ask[0], ask[1], 'Remove'))) return;
    setPruning(true);
    let count = 0;
    let freed = 0;
    try {
      for (const env of targets) {
        if (kind === 'images') {
          const r = await api.pruneImages(env, true);
          count += r.ImagesDeleted?.length ?? 0;
          freed += r.SpaceReclaimed ?? 0;
        } else if (kind === 'volumes') {
          const r = await api.pruneVolumes(env);
          count += r.VolumesDeleted?.length ?? 0;
          freed += r.SpaceReclaimed ?? 0;
        } else {
          const r = await api.pruneNetworks(env);
          count += r.NetworksDeleted?.length ?? 0;
        }
      }
      success();
      showDone(kind === 'networks' ? `${count} networks removed.` : `${count} ${kind} removed, ${bytes(freed)} freed.`);
    } catch (e) {
      showError(e);
    } finally {
      setPruning(false);
      qc.invalidateQueries({ queryKey: [api.server.id] });
    }
  };

  const add = () => {
    if (!everything) return router.push(NEW_SCREEN[kind]);
    // With every environment shown, ask which one the new image, volume or network goes on.
    open(
      kind === 'images' ? 'Pull an image on' : kind === 'volumes' ? 'Add a volume on' : 'Add a network on',
      groups.map((g) => ({
        label: g.env!.Name,
        icon: 'server' as const,
        onPress: () => {
          pick(g.env);
          router.push(NEW_SCREEN[kind]);
        },
      })),
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader title="Resources" all right={<IconButton icon="add-circle" size={28} onPress={add} />} />
      <View style={{ paddingHorizontal: space.lg, gap: 10, paddingBottom: 6 }}>
        <Segmented
          value={kind}
          onChange={(k) => (setKind(k), setSearch(''), showDone(null))}
          options={[
            { key: 'images', label: 'Images' },
            { key: 'volumes', label: 'Volumes' },
            { key: 'networks', label: 'Networks' },
          ]}
        />
        <SearchBar value={search} onChange={setSearch} placeholder={`Search ${kind}`} />
      </View>
      <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
        {q.isLoading && <Loading />}
        {q.error && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
        {q.data && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <T dim size={14} style={{ flex: 1 }}>
                {total} {kind}
                {kind === 'images' ? ` · ${bytes(size)}` : ''}
                {everything ? ` on ${groups.length} environments` : ''}
              </T>
              <Button title="Remove unused" icon="sparkles" small variant="soft" tone="amber" loading={pruning} onPress={prune} />
            </View>
            {done && <Badge label={done} tone="green" icon="checkmark-circle" />}
            {total === 0 && <Empty icon="server-outline" title={`No ${kind}`} />}
            {groups.map((g) => {
              const rows = list(kind, g, s);
              if (!rows.length) return null;
              return (
                <View key={g.env?.Id ?? 'one'} style={{ gap: 12 }}>
                  {g.env && <SectionTitle title={`${g.env.Name} · ${rows.length}`} />}
                  <Card style={{ paddingVertical: 4 }}>
                    {rows.map((r, n) => (
                      <Row key={r.key} last={n === rows.length - 1} {...r.row} chevron onPress={() => (pick(g.env), r.open())} />
                    ))}
                  </Card>
                </View>
              );
            })}
          </>
        )}
      </Screen>
      {sheet}
    </View>
  );
}

/** The rows for one environment's images, volumes or networks, matching the search. */
function list(kind: Kind, g: Group, s: string) {
  if (kind === 'images') {
    return (g.items as ImageSummary[])
      .filter((i) => !s || (i.RepoTags ?? []).join(' ').toLowerCase().includes(s) || i.Id.includes(s))
      .sort((a, b) => b.Created - a.Created)
      .map((i) => {
        const tag = i.RepoTags?.find((t) => t !== '<none>:<none>');
        const used = g.containers.some((c) => c.ImageID === i.Id);
        return {
          key: i.Id,
          open: () => router.push({ pathname: '/image/[id]', params: { id: i.Id } }),
          row: {
            left: <IconTile icon="albums" tone={used ? 'blue' : 'neutral'} />,
            title: (
              <T weight="500" lines={1} mono size={14}>
                {tag ?? shortId(i.Id)}
              </T>
            ),
            subtitle: `${bytes(i.Size)} · ${ago(i.Created)}${(i.RepoTags?.length ?? 0) > 1 ? ` · ${i.RepoTags!.length} tags` : ''}`,
            right: used ? <Badge label="In use" tone="blue" /> : !tag ? <Badge label="Dangling" tone="amber" /> : undefined,
          },
        };
      });
  }
  if (kind === 'volumes') {
    const users = new Map<string, number>();
    for (const c of g.containers) for (const m of c.Mounts ?? []) if (m.Name) users.set(m.Name, (users.get(m.Name) ?? 0) + 1);
    return (g.items as Volume[])
      .filter((v) => !s || v.Name.toLowerCase().includes(s))
      .sort((a, b) => a.Name.localeCompare(b.Name))
      .map((v) => {
        const n = users.get(v.Name) ?? 0;
        const stack = v.Labels?.['com.docker.compose.project'];
        return {
          key: v.Name,
          open: () => router.push({ pathname: '/volume/[name]', params: { name: v.Name } }),
          row: {
            left: <IconTile icon="server" tone={n ? 'green' : 'neutral'} />,
            title: (
              <T weight="500" lines={1} mono size={14}>
                {v.Name.length > 40 ? shortId(v.Name) : v.Name}
              </T>
            ),
            subtitle: `${v.Driver}${stack ? ` · ${stack}` : ''}${v.CreatedAt ? ` · ${ago(v.CreatedAt)}` : ''}`,
            right: n ? <Badge label="In use" tone="green" /> : undefined,
          },
        };
      });
  }
  return (g.items as Network[])
    .filter((x) => !s || x.Name.toLowerCase().includes(s))
    .sort((a, b) => Number(BUILTIN_NETWORKS.includes(a.Name)) - Number(BUILTIN_NETWORKS.includes(b.Name)) || a.Name.localeCompare(b.Name))
    .map((x) => ({
      key: x.Id,
      open: () => router.push({ pathname: '/network/[id]', params: { id: x.Id } }),
      row: {
        left: <IconTile icon="git-network" tone={BUILTIN_NETWORKS.includes(x.Name) ? 'neutral' : 'accent'} />,
        title: x.Name,
        subtitle: `${x.Driver} · ${x.Scope}${x.IPAM?.Config?.[0]?.Subnet ? ` · ${x.IPAM.Config[0].Subnet}` : ''}`,
        right: BUILTIN_NETWORKS.includes(x.Name) ? <Badge label="System" /> : x.Internal ? <Badge label="Internal" tone="amber" /> : undefined,
      },
    }));
}
