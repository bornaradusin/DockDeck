import { router } from 'expo-router';
import { View } from 'react-native';
import { fleetTotals, useFleet, type Host } from '../../api/fleet';
import { busiest, totalUsage } from '../../api/usage';
import { success } from '../../lib/feedback';
import { useServers } from '../../store/servers';
import { TabHeader, useEnvironments } from '../../ui/Header';
import { Badge, Card, Empty, ErrorBox, IconTile, Loading, Screen, SectionTitle, T } from '../../ui/kit';
import { usePalette } from '../../ui/theme';
import { UsagePair } from '../../ui/Usage';

const kind = (t: number) => (t === 4 ? 'Edge agent' : t === 2 ? 'Agent' : t === 1 ? 'Docker' : t === 3 ? 'Azure' : 'Kubernetes');

/** Every environment on the server side by side: all of them added up, then each on its own. */
export default function Hosts() {
  const p = usePalette();
  const envs = useEnvironments();
  const fleet = useFleet(envs.data);
  const t = fleetTotals(fleet.data);
  const refresh = () => {
    envs.refetch();
    fleet.refetch();
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader title="Hosts" all />
      <Screen onRefresh={refresh} refreshing={fleet.isRefetching}>
        {envs.isLoading && <Loading label="Connecting…" />}
        {envs.error && <ErrorBox error={envs.error} onRetry={refresh} />}
        {envs.data?.length === 0 && <Empty icon="server-outline" title="No environments" message="Add one in Portainer first." />}
        {!!envs.data?.length && (
          <>
            <SectionTitle title="All environments" />
            <Card style={{ gap: 16 }}>
              <UsagePair
                cpu={t.cpuOfHost}
                coresUsed={t.coresUsed}
                cores={t.cores}
                memory={t.memoryOfHost}
                memoryUsed={t.memory}
                memTotal={t.memTotal}
                waiting={fleet.data ? undefined : 'Measuring…'}
              />
              {fleet.data && (
                <T size={13} dim style={{ textAlign: 'center' }}>
                  {t.hosts} of {envs.data.length} {envs.data.length === 1 ? 'environment' : 'environments'} up · {t.running} of {t.total} containers running
                  {t.unhealthy ? ` · ${t.unhealthy} unhealthy` : ''}
                </T>
              )}
            </Card>

            <SectionTitle title="Each environment" />
            {fleet.isLoading && <Loading label="Measuring every environment…" />}
            {fleet.data?.map((h, i) => <HostCard key={h.env.Id} host={h} delay={60 * (i + 1)} />)}
          </>
        )}
      </Screen>
    </View>
  );
}

function HostCard({ host: h, delay }: { host: Host; delay: number }) {
  const envId = useServers((s) => s.environmentId);
  const all = useServers((s) => s.all);
  const current = h.env.Id === envId && !all;
  const running = h.containers.filter((c) => c.State === 'running').length;
  const stopped = h.containers.length - running;
  const unhealthy = h.containers.filter((c) => /\(unhealthy\)/.test(c.Status)).length;
  const u = totalUsage(h.usage, h.cores, h.memTotal);
  const top = busiest(h.usage, h.containers, 1)[0];
  const open = () => {
    useServers.getState().setAll(false);
    useServers.getState().setEnvironment(h.env.Id);
    success();
    router.navigate('/');
  };
  return (
    <Card delay={delay} onPress={h.problem ? undefined : open} style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile icon={h.problem === 'Kubernetes' ? 'boat-outline' : 'server'} tone={h.problem ? 'neutral' : current ? 'accent' : 'blue'} />
        <View style={{ flex: 1, gap: 2 }}>
          <T size={17} weight="700" lines={1}>
            {h.env.Name}
          </T>
          <T size={13} dim lines={1}>
            {kind(h.env.Type)}
            {h.problem ? '' : ` · ${h.cores} cores`}
            {current ? ' · shown in the other tabs' : ''}
          </T>
        </View>
        {h.problem === 'Kubernetes' ? (
          <Badge label="Kubernetes" tone="blue" />
        ) : h.problem ? (
          <Badge label="Down" tone="red" />
        ) : (
          <Badge label="Up" tone="green" />
        )}
      </View>
      {h.problem && h.problem !== 'Kubernetes' && h.problem !== 'Down' && (
        <T size={13} dim>
          {h.problem}
        </T>
      )}
      {!h.problem && (
        <>
          <UsagePair cpu={u.cpuOfHost} coresUsed={u.coresUsed} cores={h.cores} memory={u.memoryOfHost} memoryUsed={u.memory} memTotal={h.memTotal} size={64} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Badge label={`${running} running`} tone="green" />
            {stopped > 0 && <Badge label={`${stopped} stopped`} tone="amber" />}
            {unhealthy > 0 && <Badge label={`${unhealthy} unhealthy`} tone="red" icon="warning" />}
            {top && <Badge label={`Busiest: ${top.name} ${top.cpu.toFixed(1)}%`} tone="neutral" />}
          </View>
        </>
      )}
    </Card>
  );
}
