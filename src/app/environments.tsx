import { router } from 'expo-router';
import { useApi } from '../api/hooks';
import { isKubernetes } from '../api/types';
import { success } from '../lib/feedback';
import { bytes } from '../lib/format';
import { useServers } from '../store/servers';
import { Badge, Card, ErrorBox, IconTile, Loading, Row, Screen, SectionTitle } from '../ui/kit';

const kind = (t: number) => (t === 4 ? 'Edge agent' : t === 2 ? 'Agent' : t === 1 ? 'Docker' : t === 3 ? 'Azure' : 'Kubernetes');

/** Picks the server and the environment on it the app shows. */
export default function Environments() {
  const servers = useServers((s) => s.servers);
  const activeId = useServers((s) => s.activeId);
  const envId = useServers((s) => s.environmentId);
  const q = useApi(['environments'], (api) => api.environments(), { needsEnv: false });
  return (
    <Screen onRefresh={() => q.refetch()}>
      {servers.length > 1 && (
        <>
          <SectionTitle title="Server" />
          <Card style={{ paddingVertical: 4 }}>
            {servers.map((s, i) => (
              <Row
                key={s.id}
                last={i === servers.length - 1}
                left={<IconTile icon="server" tone={s.id === activeId ? 'accent' : 'neutral'} />}
                title={s.name}
                subtitle={s.url}
                right={s.id === activeId ? <Badge label="✓" tone="accent" /> : undefined}
                onPress={() => (useServers.getState().setActive(s.id), success())}
              />
            ))}
          </Card>
        </>
      )}
      <SectionTitle title="Environment" />
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <Card style={{ paddingVertical: 4 }}>
          {q.data.map((e, i) => {
            const s = e.Snapshots?.[0];
            return (
              <Row
                key={e.Id}
                last={i === q.data!.length - 1}
                left={<IconTile icon={isKubernetes(e) ? 'boat-outline' : s?.Swarm ? 'git-network' : 'cube'} tone={e.Id === envId ? 'accent' : 'neutral'} />}
                title={e.Name}
                subtitle={`${kind(e.Type)}${s ? ` · ${s.RunningContainerCount} running · ${s.TotalCPU} CPU · ${bytes(s.TotalMemory)}` : ''}`}
                right={<Badge label={e.Status === 1 ? 'Up' : 'Down'} tone={e.Status === 1 ? 'green' : 'red'} />}
                onPress={() => {
                  useServers.getState().setEnvironment(e.Id);
                  success();
                  router.back();
                }}
              />
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
