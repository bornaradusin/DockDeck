import { router } from 'expo-router';
import { View } from 'react-native';
import { useApi } from '../../api/hooks';
import { fleetTotals, useFleet, type Host } from '../../api/fleet';
import { busiest, totalUsage, useUsage } from '../../api/usage';
import { isKubernetes } from '../../api/types';
import { bytes, dateTime } from '../../lib/format';
import { success } from '../../lib/feedback';
import { useActiveServer, useServers } from '../../store/servers';
import { Ring } from '../../ui/Chart';
import { TabHeader, useEnvironments } from '../../ui/Header';
import { Badge, Button, Card, Empty, ErrorBox, IconTile, Loading, Row, Screen, SectionTitle, Stat, T } from '../../ui/kit';
import { usePalette } from '../../ui/theme';
import { UsagePair, useLoadColor } from '../../ui/Usage';

/** Opens another tab, with what to show there; `at` makes a second tap apply it again. */
function go(tab: 'containers' | 'stacks' | 'resources', params: Record<string, string> = {}) {
  router.navigate({ pathname: `/${tab}`, params: { ...params, at: String(Date.now()) } });
}

export default function Home() {
  const p = usePalette();
  const server = useActiveServer();
  const envs = useEnvironments();
  const env = envs.current;
  const everything = envs.showAll;
  const docker = !everything && !!env && !isKubernetes(env) && env.Status === 1;
  const info = useApi(['info'], (api, id) => api.info(id), { live: true, enabled: docker });
  const df = useApi(['df'], (api, id) => api.diskUsage(id), { enabled: docker, interval: 120000 });
  const containers = useApi(['containers'], (api, id) => api.containers(id), { live: true, enabled: docker });
  const version = useApi(['status'], (api) => api.status(), { needsEnv: false });
  const usage = useUsage(containers.data, docker);
  const several = (envs.data?.length ?? 0) > 1;
  const fleet = useFleet(envs.data, several);
  const ft = fleetTotals(fleet.data);
  const allContainers = (fleet.data ?? []).flatMap((h) => h.containers.map((c) => ({ c, env: h.env })));
  const allUnhealthy = allContainers.filter(({ c }) => /\(unhealthy\)/.test(c.Status));
  const snaps = (envs.data ?? []).map((e) => e.Snapshots?.[0]).filter((s) => !!s);

  if (!server) return <Empty title="No server" message="Add your Portainer server in Settings." />;

  const refresh = () => {
    envs.refetch();
    info.refetch();
    df.refetch();
    containers.refetch();
    if (several) fleet.refetch();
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
      <TabHeader title="Home" all />
      <Screen onRefresh={refresh} refreshing={envs.isRefetching}>
        {envs.isLoading && <Loading label="Connecting…" />}
        {envs.error && <ErrorBox error={envs.error} onRetry={refresh} />}
        {everything && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Stat label="Running" onPress={() => go('containers', { filter: 'running' })} value={fleet.data ? ft.running : '–'} icon="play-circle" tone="green" sub={fleet.data ? `of ${ft.total} containers` : undefined} />
              <Stat
                onPress={() => go('containers', { filter: ft.unhealthy ? 'unhealthy' : 'stopped' })}
                label={ft.unhealthy ? 'Unhealthy' : 'Stopped'}
                value={fleet.data ? ft.unhealthy || ft.total - ft.running : '–'}
                icon={ft.unhealthy ? 'warning' : 'stop-circle'}
                tone={ft.unhealthy ? 'red' : ft.total - ft.running ? 'amber' : 'neutral'}
                sub={ft.unhealthy ? `${ft.total - ft.running} stopped` : undefined}
              />
              <Stat label="Stacks" onPress={() => go('stacks')} value={snaps.reduce((a, s) => a + s.StackCount, 0)} icon="layers" tone="accent" sub={`on ${envs.data?.length ?? 0} environments`} />
              <Stat label="Images" onPress={() => go('resources', { kind: 'images' })} value={snaps.reduce((a, s) => a + s.ImageCount, 0)} icon="albums" tone="blue" sub={`${snaps.reduce((a, s) => a + s.VolumeCount, 0)} volumes`} />
            </View>
            {allUnhealthy.length > 0 && (
              <>
                <SectionTitle title="Needs attention" />
                <Card delay={160}>
                  {allUnhealthy.map(({ c, env: e }, i) => (
                    <Row
                      key={`${e.Id}/${c.Id}`}
                      last={i === allUnhealthy.length - 1}
                      title={c.Names[0]?.replace(/^\//, '')}
                      subtitle={`${e.Name} · ${c.Status}`}
                      right={<Badge label="Unhealthy" tone="red" />}
                      chevron
                      onPress={() => {
                        useServers.getState().setEnvironment(e.Id);
                        router.push(`/container/${c.Id}`);
                      }}
                    />
                  ))}
                </Card>
              </>
            )}
          </>
        )}
        {!everything && env && !docker && (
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
              <Stat label="Running" onPress={() => go('containers', { filter: 'running' })} value={containers.data ? running : '–'} icon="play-circle" tone="green" sub={containers.data ? `of ${list.length} containers` : undefined} />
              <Stat
                onPress={() => go('containers', { filter: unhealthy ? 'unhealthy' : 'stopped' })}
                label={unhealthy ? 'Unhealthy' : 'Stopped'}
                value={containers.data ? (unhealthy || stopped) : '–'}
                icon={unhealthy ? 'warning' : 'stop-circle'}
                tone={unhealthy ? 'red' : stopped ? 'amber' : 'neutral'}
                sub={unhealthy ? `${stopped} stopped` : undefined}
              />
              <Stat label="Stacks" onPress={() => go('stacks')} value={snap?.StackCount ?? '–'} icon="layers" tone="accent" />
              <Stat label="Images" onPress={() => go('resources', { kind: 'images' })} value={info.data?.Images ?? snap?.ImageCount ?? '–'} icon="albums" tone="blue" sub={snap ? `${snap.VolumeCount} volumes` : undefined} />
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

        {several && (
          <>
            <SectionTitle title="All environments" action={<Button title="See all" small variant="ghost" onPress={() => router.navigate('/hosts')} />} />
            <AllEnvironments hosts={fleet.data} loading={fleet.isLoading} />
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
  const t = totalUsage(usage, cores, memTotal);
  return (
    <Card delay={140} style={{ gap: 16 }}>
      <UsagePair
        cpu={t.cpuOfHost}
        coresUsed={t.coresUsed}
        cores={cores}
        memory={t.memoryOfHost}
        memoryUsed={t.memory}
        memTotal={memTotal}
        waiting={usage ? undefined : loading ? 'Measuring…' : '–'}
      />
      {top.length > 0 && (
        <View>
          {top.map((c, i) => (
            <Row
              key={c.id}
              last={i === top.length - 1}
              title={c.name}
              subtitle={`${c.cpu.toFixed(1)}% CPU · ${bytes(c.memory)}`}
              left={<Ring value={Math.min(100, c.cpu)} size={36} stroke={4} label="" />}
              chevron
              onPress={() => router.push(`/container/${c.id}`)}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

/** Every environment's usage added up, then a line for each: tap one to show it in the other tabs. */
function AllEnvironments({ hosts, loading }: { hosts: Host[] | undefined; loading: boolean }) {
  const p = usePalette();
  const color = useLoadColor();
  const envId = useServers((s) => s.environmentId);
  const all = useServers((s) => s.all);
  const t = fleetTotals(hosts);
  return (
    <Card delay={240} style={{ gap: 14 }}>
      <UsagePair
        cpu={t.cpuOfHost}
        coresUsed={t.coresUsed}
        cores={t.cores}
        memory={t.memoryOfHost}
        memoryUsed={t.memory}
        memTotal={t.memTotal}
        size={80}
        waiting={hosts ? undefined : loading ? 'Measuring…' : '–'}
      />
      {hosts && (
        <View>
          {hosts.map((h, i) => {
            const u = totalUsage(h.usage, h.cores, h.memTotal);
            const running = h.containers.filter((c) => c.State === 'running').length;
            return (
              <Row
                key={h.env.Id}
                last={i === hosts.length - 1}
                left={h.problem ? <IconTile icon="server" tone="neutral" size={36} /> : <Ring value={u.cpuOfHost} size={36} stroke={4} color={color(u.cpuOfHost, p.accent)} label="" />}
                title={h.env.Name}
                subtitle={
                  h.problem
                    ? h.problem === 'Kubernetes' || h.problem === 'Down'
                      ? h.problem
                      : 'Not reachable'
                    : `${Math.round(u.cpuOfHost)}% CPU · ${bytes(u.memory)} of ${bytes(h.memTotal)} · ${running} running`
                }
                right={h.env.Id === envId && !all ? <Badge label="Shown" tone="accent" /> : h.problem ? <Badge label={h.problem === 'Kubernetes' ? 'Kubernetes' : 'Down'} tone={h.problem === 'Kubernetes' ? 'blue' : 'red'} /> : undefined}
                onPress={
                  h.problem
                    ? undefined
                    : () => {
                        useServers.getState().setAll(false);
                        useServers.getState().setEnvironment(h.env.Id);
                        success();
                      }
                }
              />
            );
          })}
        </View>
      )}
    </Card>
  );
}
