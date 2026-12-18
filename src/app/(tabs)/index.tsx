import { router } from 'expo-router';
import { View } from 'react-native';
import { useApi } from '../../api/hooks';
import { busiest, totalUsage, useUsage } from '../../api/usage';
import { isKubernetes } from '../../api/types';
import { bytes, dateTime } from '../../lib/format';
import { useActiveServer } from '../../store/servers';
import { Ring } from '../../ui/Chart';
import { TabHeader, useEnvironments } from '../../ui/Header';
import { Badge, Button, Card, Empty, ErrorBox, IconTile, Loading, Row, Screen, SectionTitle, Stat, T } from '../../ui/kit';
import { usePalette } from '../../ui/theme';

export default function Home() {
  const p = usePalette();
  const server = useActiveServer();
  const envs = useEnvironments();
  const env = envs.current;
  const docker = !!env && !isKubernetes(env) && env.Status === 1;
  const info = useApi(['info'], (api, id) => api.info(id), { live: true, enabled: docker });
  const df = useApi(['df'], (api, id) => api.diskUsage(id), { enabled: docker, interval: 120000 });
  const containers = useApi(['containers'], (api, id) => api.containers(id), { live: true, enabled: docker });
  const version = useApi(['status'], (api) => api.status(), { needsEnv: false });
  const usage = useUsage(containers.data, docker);

  if (!server) return <Empty title="No server" message="Add your Portainer server in Settings." />;

  const refresh = () => {
    envs.refetch();
    info.refetch();
    df.refetch();
    containers.refetch();
  };
  const list = containers.data ?? [];
  const running = list.filter((c) => c.State === 'running').length;
  const unhealthy = list.filter((c) => /\(unhealthy\)/.test(c.Status)).length;
  const stopped = list.length - running;
  const snap = env?.Snapshots?.[0];
  const disk =
    df.data &&
    (df.data.LayersSize || 0) +
      (df.data.Volumes ?? []).reduce((a, v) => a + (v.UsageData?.Size && v.UsageData.Size > 0 ? v.UsageData.Size : 0), 0) +
      (df.data.Containers ?? []).reduce((a, c) => a + (c.SizeRw ?? 0), 0) +
      (df.data.BuildCache ?? []).reduce((a, b) => a + b.Size, 0);

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader title="Home" />
      <Screen onRefresh={refresh} refreshing={envs.isRefetching}>
        {envs.isLoading && <Loading label="Connecting…" />}
        {envs.error && <ErrorBox error={envs.error} onRetry={refresh} />}
        {env && !docker && (
          <Card>
            <Row
              title={env.Name}
              subtitle={isKubernetes(env) ? 'A Kubernetes environment: DockDeck manages Docker and Swarm ones for now.' : 'This environment is down: Portainer can’t reach it.'}
              right={<Badge label={isKubernetes(env) ? 'Kubernetes' : 'Down'} tone={isKubernetes(env) ? 'blue' : 'red'} />}
              last
            />
          </Card>
        )}
        {docker && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Stat label="Running" value={containers.data ? running : '–'} icon="play-circle" tone="green" sub={containers.data ? `of ${list.length} containers` : undefined} />
              <Stat
                label={unhealthy ? 'Unhealthy' : 'Stopped'}
                value={containers.data ? (unhealthy || stopped) : '–'}
                icon={unhealthy ? 'warning' : 'stop-circle'}
                tone={unhealthy ? 'red' : stopped ? 'amber' : 'neutral'}
                sub={unhealthy ? `${stopped} stopped` : undefined}
              />
              <Stat label="Stacks" value={snap?.StackCount ?? '–'} icon="layers" tone="accent" />
              <Stat label="Images" value={info.data?.Images ?? snap?.ImageCount ?? '–'} icon="albums" tone="blue" sub={snap ? `${snap.VolumeCount} volumes` : undefined} />
            </View>

            {info.data && (
              <Card delay={120} style={{ gap: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                  <Ring value={list.length ? (running / list.length) * 100 : 0} color={p.green} label={`${running}/${list.length}`} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <T size={17} weight="700" lines={1}>
                      {info.data.Name}
                    </T>
                    <T size={13} dim lines={1}>
                      {info.data.OperatingSystem}
                    </T>
                    <T size={13} dim>
                      Docker {info.data.ServerVersion} · {info.data.Architecture}
                    </T>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 16 }}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T size={13} dim>
                      CPU
                    </T>
                    <T weight="700">{info.data.NCPU} cores</T>
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T size={13} dim>
                      Memory
                    </T>
                    <T weight="700">{bytes(info.data.MemTotal)}</T>
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T size={13} dim>
                      Disk used
                    </T>
                    <T weight="700">{disk !== undefined && disk !== null ? bytes(disk) : '…'}</T>
                  </View>
                </View>
                {info.data.Swarm?.LocalNodeState === 'active' && (
                  <Badge label={`Swarm · ${info.data.Swarm.Nodes ?? '?'} nodes`} tone="blue" icon="git-network" />
                )}
              </Card>
            )}

            {info.data && running > 0 && (
              <>
                <SectionTitle title="Usage" />
                <UsageCard
                  usage={usage.data}
                  loading={usage.isLoading}
                  cores={info.data.NCPU}
                  memTotal={info.data.MemTotal}
                  top={busiest(usage.data, list)}
                />
              </>
            )}

            {unhealthy > 0 && (
              <>
                <SectionTitle title="Needs attention" />
                <Card delay={160}>
                  {list
                    .filter((c) => /\(unhealthy\)/.test(c.Status))
                    .map((c, i, all) => (
                      <Row
                        key={c.Id}
                        last={i === all.length - 1}
                        title={c.Names[0]?.replace(/^\//, '')}
                        subtitle={c.Status}
                        right={<Badge label="Unhealthy" tone="red" />}
                        chevron
                        onPress={() => router.push(`/container/${c.Id}`)}
                      />
                    ))}
                </Card>
              </>
            )}

            <SectionTitle title="Tools" />
            <Card delay={200}>
              <Row title="Events" subtitle="What Docker did lately" left={<IconTile icon="pulse" tone="accent" />} chevron onPress={() => router.push('/events')} />
              <Row title="System" subtitle="Info, disk use and cleaning up" left={<IconTile icon="hardware-chip" tone="blue" />} chevron onPress={() => router.push('/system')} />
              <Row title="App templates" subtitle="Deploy an app in a tap" left={<IconTile icon="apps" tone="green" />} chevron onPress={() => router.push('/templates')} last />
            </Card>
          </>
        )}

        {(envs.data?.length ?? 0) > 1 && (
          <>
            <SectionTitle title="Environments" action={<Button title="Switch" small variant="ghost" onPress={() => router.push('/environments')} />} />
            <Card delay={240}>
              {envs.data!.map((e, i, all) => {
                const s = e.Snapshots?.[0];
                return (
                  <Row
                    key={e.Id}
                    last={i === all.length - 1}
                    title={e.Name}
                    subtitle={s ? `${s.RunningContainerCount} running · ${s.StoppedContainerCount} stopped · ${bytes(s.TotalMemory)}` : isKubernetes(e) ? 'Kubernetes' : e.URL}
                    right={<Badge label={e.Status === 1 ? 'Up' : 'Down'} tone={e.Status === 1 ? 'green' : 'red'} />}
                    onPress={() => router.push('/environments')}
                  />
                );
              })}
            </Card>
          </>
        )}
        <T size={12} faint style={{ textAlign: 'center', marginTop: 8 }}>
          {server.name} · Portainer {version.data?.Version ?? '…'}
          {snap ? ` · snapshot ${dateTime(snap.Time)}` : ''}
        </T>
      </Screen>
    </View>
  );
}

/** The containers' CPU and memory together, as parts of the host, and the busiest of them. */
function UsageCard({
  usage,
  loading,
  cores,
  memTotal,
  top,
}: {
  usage: Parameters<typeof totalUsage>[0];
  loading: boolean;
  cores: number;
  memTotal: number;
  top: ReturnType<typeof busiest>;
}) {
  const p = usePalette();
  const t = totalUsage(usage, cores, memTotal);
  const tone = (v: number) => (v >= 90 ? p.red : v >= 70 ? p.amber : undefined);
  return (
    <Card delay={140} style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Ring value={usage ? t.cpuOfHost : 0} size={96} stroke={10} color={tone(t.cpuOfHost) ?? p.accent} label={usage ? `${Math.round(t.cpuOfHost)}%` : '…'} labelSize={20} />
          <T weight="700">CPU</T>
          <T size={12} dim>
            {usage ? `${t.coresUsed.toFixed(1)} of ${cores} cores` : loading ? 'Measuring…' : '–'}
          </T>
        </View>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Ring value={usage ? t.memoryOfHost : 0} size={96} stroke={10} color={tone(t.memoryOfHost) ?? p.green} label={usage ? `${Math.round(t.memoryOfHost)}%` : '…'} labelSize={20} />
          <T weight="700">Memory</T>
          <T size={12} dim>
            {usage ? `${bytes(t.memory)} of ${bytes(memTotal)}` : loading ? 'Measuring…' : '–'}
          </T>
        </View>
      </View>
      {top.length > 0 && (
        <View>
          {top.map((c, i) => (
            <Row
              key={c.id}
              last={i === top.length - 1}
              title={c.name}
              subtitle={`${c.cpu.toFixed(1)}% CPU · ${bytes(c.memory)}`}
              left={<Ring value={Math.min(100, c.cpu / Math.max(1, cores))} size={36} stroke={4} label="" />}
              chevron
              onPress={() => router.push(`/container/${c.id}`)}
            />
          ))}
        </View>
      )}
    </Card>
  );
}
