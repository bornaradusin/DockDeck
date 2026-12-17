import { useState } from 'react';
import { useAction, useApi } from '../api/hooks';
import { confirm, showError, success } from '../lib/feedback';
import { bytes } from '../lib/format';
import { Badge, Button, Card, ErrorBox, KeyValue, Loading, Meter, Screen, SectionTitle, T } from '../ui/kit';
import { View } from 'react-native';

export default function System() {
  const info = useApi(['info'], (api, env) => api.info(env));
  const version = useApi(['version'], (api, env) => api.version(env));
  const df = useApi(['df'], (api, env) => api.diskUsage(env));
  const [report, setReport] = useState<string[]>([]);
  const clean = useAction(async (api, env, what: { images: boolean; containers: boolean; volumes: boolean; networks: boolean; cache: boolean }) => {
    const lines: string[] = [];
    if (what.containers) {
      const r = await api.pruneContainers(env);
      lines.push(`${r.ContainersDeleted?.length ?? 0} stopped containers removed (${bytes(r.SpaceReclaimed)})`);
    }
    if (what.images) {
      const r = await api.pruneImages(env, true);
      lines.push(`${r.ImagesDeleted?.length ?? 0} unused images removed (${bytes(r.SpaceReclaimed)})`);
    }
    if (what.networks) {
      const r = await api.pruneNetworks(env);
      lines.push(`${r.NetworksDeleted?.length ?? 0} unused networks removed`);
    }
    if (what.volumes) {
      const r = await api.pruneVolumes(env);
      lines.push(`${r.VolumesDeleted?.length ?? 0} unused volumes removed (${bytes(r.SpaceReclaimed)})`);
    }
    if (what.cache) {
      const r = await api.pruneBuildCache(env);
      lines.push(`Build cache cleared (${bytes(r.SpaceReclaimed)})`);
    }
    setReport(lines);
  });

  if (info.isLoading) return <Loading />;
  if (info.error || !info.data) return <ErrorBox error={info.error ?? 'No answer'} onRetry={() => info.refetch()} />;
  const i = info.data;
  const d = df.data;
  const images = d?.LayersSize ?? 0;
  const containers = (d?.Containers ?? []).reduce((a, c) => a + (c.SizeRw ?? 0), 0);
  const volumes = (d?.Volumes ?? []).reduce((a, v) => a + Math.max(0, v.UsageData?.Size ?? 0), 0);
  const cache = (d?.BuildCache ?? []).reduce((a, b) => a + b.Size, 0);
  const total = images + containers + volumes + cache || 1;

  const run = async (what: Parameters<typeof clean.mutateAsync>[0], title: string, message: string) => {
    if (!(await confirm(title, message, 'Clean up'))) return;
    try {
      await clean.mutateAsync(what);
      success();
      df.refetch();
    } catch (e) {
      showError(e);
    }
  };

  return (
    <Screen onRefresh={() => (info.refetch(), df.refetch())}>
      <Card>
        <KeyValue k="Host" v={i.Name} />
        <KeyValue k="System" v={i.OperatingSystem} />
        <KeyValue k="Kernel" v={i.KernelVersion} />
        <KeyValue k="Architecture" v={i.Architecture} />
        <KeyValue k="CPUs" v={String(i.NCPU)} />
        <KeyValue k="Memory" v={bytes(i.MemTotal)} />
        <KeyValue k="Docker" v={`${i.ServerVersion}${version.data ? ` (API ${version.data.ApiVersion})` : ''}`} />
        <KeyValue k="Storage driver" v={i.Driver} />
        <KeyValue k="Docker's folder" v={i.DockerRootDir} mono last />
      </Card>

      <SectionTitle title="Disk use" />
      <Card style={{ gap: 12 }}>
        {!d ? (
          <Loading label="Measuring… this can take a moment" />
        ) : (
          (
            [
              ['Images', images, 'blue'],
              ['Containers', containers, 'green'],
              ['Volumes', volumes, 'amber'],
              ['Build cache', cache, 'accent'],
            ] as const
          ).map(([label, size, tone]) => (
            <View key={label} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T>{label}</T>
                <T weight="700">{bytes(size)}</T>
              </View>
              <Meter value={(size / total) * 100} tone={tone} />
            </View>
          ))
        )}
      </Card>

      <SectionTitle title="Clean up" />
      <Card style={{ gap: 10 }}>
        <Button
          title="Clean up safely"
          icon="sparkles"
          variant="soft"
          loading={clean.isPending}
          onPress={() =>
            run(
              { containers: true, images: true, networks: true, volumes: false, cache: true },
              'Clean up?',
              'Stopped containers, unused images and networks, and the build cache are removed. Volumes stay.',
            )
          }
        />
        <Button
          title="Clean up everything, volumes too"
          icon="nuclear"
          tone="red"
          variant="soft"
          disabled={clean.isPending}
          onPress={() =>
            run(
              { containers: true, images: true, networks: true, volumes: true, cache: true },
              'Clean up everything?',
              'As above, and every volume no container uses is deleted with its data. This can’t be undone.',
            )
          }
        />
        {report.map((r) => (
          <Badge key={r} label={r} tone="green" icon="checkmark" />
        ))}
      </Card>
    </Screen>
  );
}
