import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useAction, useApi } from '../../api/hooks';
import { confirm, showError, success } from '../../lib/feedback';
import { ago, bytes, shortId } from '../../lib/format';
import { TabHeader } from '../../ui/Header';
import { Badge, Button, Card, Empty, ErrorBox, IconButton, IconTile, Loading, Row, Screen, SearchBar, Segmented, T } from '../../ui/kit';
import { space, usePalette } from '../../ui/theme';

type Kind = 'images' | 'volumes' | 'networks';
const BUILTIN_NETWORKS = ['bridge', 'host', 'none', 'ingress', 'docker_gwbridge'];

export default function Resources() {
  const p = usePalette();
  const [kind, setKind] = useState<Kind>('images');
  const params = useLocalSearchParams<{ kind?: Kind; at?: string }>();
  const [seen, setSeen] = useState<string | undefined>(undefined);
  if (params.at !== seen) {
    setSeen(params.at);
    if (params.kind && ['images', 'volumes', 'networks'].includes(params.kind)) setKind(params.kind);
  }
  const [search, setSearch] = useState('');
  const images = useApi(['images'], (api, env) => api.images(env), { live: kind === 'images', enabled: kind === 'images' });
  const volumes = useApi(['volumes'], (api, env) => api.volumes(env), { live: kind === 'volumes', enabled: kind === 'volumes' });
  const networks = useApi(['networks'], (api, env) => api.networks(env), { live: kind === 'networks', enabled: kind === 'networks' });
  const containers = useApi(['containers'], (api, env) => api.containers(env));
  const pruneImages = useAction((api, env, all: boolean) => api.pruneImages(env, all));
  const pruneVolumes = useAction((api, env, _v: void) => api.pruneVolumes(env));
  const pruneNetworks = useAction((api, env, _v: void) => api.pruneNetworks(env));
  const q = kind === 'images' ? images : kind === 'volumes' ? volumes : networks;
  const s = search.trim().toLowerCase();
  const [done, showDone] = useState<string | null>(null);

  const inUse = useMemo(() => {
    const vols = new Map<string, number>();
    for (const c of containers.data ?? []) for (const m of c.Mounts ?? []) if (m.Name) vols.set(m.Name, (vols.get(m.Name) ?? 0) + 1);
    return vols;
  }, [containers.data]);

  const prune = async () => {
    try {
      if (kind === 'images') {
        const r = await pruneImages.mutateAsync(true);
        success();
        showDone(`${r.ImagesDeleted?.length ?? 0} images removed, ${bytes(r.SpaceReclaimed)} freed.`);
      } else if (kind === 'volumes') {
        if (!(await confirm('Remove unused volumes?', 'Every volume no container uses is deleted, with its data. This can’t be undone.', 'Remove'))) return;
        const r = await pruneVolumes.mutateAsync();
        success();
        showDone(`${r.VolumesDeleted?.length ?? 0} volumes removed, ${bytes(r.SpaceReclaimed)} freed.`);
      } else {
        const r = await pruneNetworks.mutateAsync();
        success();
        showDone(`${r.NetworksDeleted?.length ?? 0} networks removed.`);
      }
    } catch (e) {
      showError(e);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader
        title="Resources"
        right={
          <IconButton
            icon="add-circle"
            size={28}
            onPress={() => router.push(kind === 'images' ? '/image/pull' : kind === 'volumes' ? '/volume/new' : '/network/new')}
          />
        }
      />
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

        {kind === 'images' && images.data && (
          <>
            <Summary
              text={`${images.data.length} images · ${bytes(images.data.reduce((a, i) => a + i.Size, 0))}`}
              action="Remove unused"
              loading={pruneImages.isPending}
              onPress={async () => (await confirm('Remove unused images?', 'Every image no container uses is deleted. They can be pulled again.', 'Remove')) && prune()}
            />
            {done && <Badge label={done} tone="green" icon="checkmark-circle" />}
            <Card style={{ paddingVertical: 4 }}>
              {images.data
                .filter((i) => !s || (i.RepoTags ?? []).join(' ').toLowerCase().includes(s) || i.Id.includes(s))
                .sort((a, b) => b.Created - a.Created)
                .map((i, n, all) => {
                  const tag = i.RepoTags?.find((t) => t !== '<none>:<none>');
                  const used = (containers.data ?? []).some((c) => c.ImageID === i.Id);
                  return (
                    <Row
                      key={i.Id}
                      last={n === all.length - 1}
                      left={<IconTile icon="albums" tone={used ? 'blue' : 'neutral'} />}
                      title={<T weight="500" lines={1} mono size={14}>{tag ?? shortId(i.Id)}</T>}
                      subtitle={`${bytes(i.Size)} · ${ago(i.Created)}${(i.RepoTags?.length ?? 0) > 1 ? ` · ${i.RepoTags!.length} tags` : ''}`}
                      right={used ? <Badge label="In use" tone="blue" /> : !tag ? <Badge label="Dangling" tone="amber" /> : undefined}
                      chevron
                      onPress={() => router.push({ pathname: '/image/[id]', params: { id: i.Id } })}
                    />
                  );
                })}
            </Card>
          </>
        )}

        {kind === 'volumes' && volumes.data && (
          <>
            <Summary text={`${volumes.data.length} volumes`} action="Remove unused" loading={pruneVolumes.isPending} onPress={prune} />
            {done && <Badge label={done} tone="green" icon="checkmark-circle" />}
            {volumes.data.length === 0 && <Empty icon="server-outline" title="No volumes" />}
            {volumes.data.length > 0 && (
              <Card style={{ paddingVertical: 4 }}>
                {volumes.data
                  .filter((v) => !s || v.Name.toLowerCase().includes(s))
                  .sort((a, b) => a.Name.localeCompare(b.Name))
                  .map((v, n, all) => {
                    const users = inUse.get(v.Name) ?? 0;
                    const stack = v.Labels?.['com.docker.compose.project'];
                    return (
                      <Row
                        key={v.Name}
                        last={n === all.length - 1}
                        left={<IconTile icon="server" tone={users ? 'green' : 'neutral'} />}
                        title={<T weight="500" lines={1} mono size={14}>{v.Name.length > 40 ? shortId(v.Name) : v.Name}</T>}
                        subtitle={`${v.Driver}${stack ? ` · ${stack}` : ''}${v.CreatedAt ? ` · ${ago(v.CreatedAt)}` : ''}`}
                        right={users ? <Badge label="In use" tone="green" /> : undefined}
                        chevron
                        onPress={() => router.push({ pathname: '/volume/[name]', params: { name: v.Name } })}
                      />
                    );
                  })}
              </Card>
            )}
          </>
        )}

        {kind === 'networks' && networks.data && (
          <>
            <Summary text={`${networks.data.length} networks`} action="Remove unused" loading={pruneNetworks.isPending} onPress={prune} />
            {done && <Badge label={done} tone="green" icon="checkmark-circle" />}
            <Card style={{ paddingVertical: 4 }}>
              {networks.data
                .filter((x) => !s || x.Name.toLowerCase().includes(s))
                .sort((a, b) => Number(BUILTIN_NETWORKS.includes(a.Name)) - Number(BUILTIN_NETWORKS.includes(b.Name)) || a.Name.localeCompare(b.Name))
                .map((x, n, all) => (
                  <Row
                    key={x.Id}
                    last={n === all.length - 1}
                    left={<IconTile icon="git-network" tone={BUILTIN_NETWORKS.includes(x.Name) ? 'neutral' : 'accent'} />}
                    title={x.Name}
                    subtitle={`${x.Driver} · ${x.Scope}${x.IPAM?.Config?.[0]?.Subnet ? ` · ${x.IPAM.Config[0].Subnet}` : ''}`}
                    right={BUILTIN_NETWORKS.includes(x.Name) ? <Badge label="System" /> : x.Internal ? <Badge label="Internal" tone="amber" /> : undefined}
                    chevron
                    onPress={() => router.push({ pathname: '/network/[id]', params: { id: x.Id } })}
                  />
                ))}
            </Card>
          </>
        )}
      </Screen>
    </View>
  );
}

function Summary({ text, action, onPress, loading }: { text: string; action: string; onPress: () => void; loading?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <T dim size={14}>
        {text}
      </T>
      <Button title={action} icon="sparkles" small variant="soft" tone="amber" loading={loading} onPress={onPress} />
    </View>
  );
}
