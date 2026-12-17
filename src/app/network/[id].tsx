import { router, useLocalSearchParams } from 'expo-router';
import { useAction, useApi } from '../../api/hooks';
import { containerName } from '../../api/portainer';
import { confirm, showError, success } from '../../lib/feedback';
import { dateTime, shortId } from '../../lib/format';
import { Button, Card, ErrorBox, IconButton, KeyValue, Loading, Row, Screen, SectionTitle, T, useSheet } from '../../ui/kit';
import { usePalette } from '../../ui/theme';

const BUILTIN = ['bridge', 'host', 'none', 'ingress', 'docker_gwbridge'];

export default function NetworkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const q = useApi(['network', id], (api, env) => api.network(env, id), { live: true });
  const containers = useApi(['containers'], (api, env) => api.containers(env));
  const remove = useAction((api, env, _v: void) => api.removeNetwork(env, id));
  const connect = useAction((api, env, c: string) => api.connectNetwork(env, id, c));
  const disconnect = useAction((api, env, c: string) => api.disconnectNetwork(env, id, c));
  const { open, sheet } = useSheet();
  const n = q.data;
  if (q.isLoading) return <Loading />;
  if (q.error || !n) return <ErrorBox error={q.error ?? 'Not found'} />;
  const members = Object.entries(n.Containers ?? {});
  const builtin = BUILTIN.includes(n.Name);
  const others = (containers.data ?? []).filter((c) => !members.some(([cid]) => cid === c.Id));

  const run = (m: Promise<unknown>) => m.then(success, (e) => showError(e));

  return (
    <Screen onRefresh={() => q.refetch()}>
      <Card>
        <T size={17} weight="700">
          {n.Name}
        </T>
      </Card>
      <Card>
        <KeyValue k="ID" v={shortId(n.Id)} mono />
        <KeyValue k="Driver" v={n.Driver} />
        <KeyValue k="Scope" v={n.Scope} />
        {n.IPAM?.Config?.[0]?.Subnet && <KeyValue k="Subnet" v={n.IPAM.Config[0].Subnet} mono />}
        {n.IPAM?.Config?.[0]?.Gateway && <KeyValue k="Gateway" v={n.IPAM.Config[0].Gateway} mono />}
        <KeyValue k="Internal" v={n.Internal ? 'Yes' : 'No'} />
        <KeyValue k="Attachable" v={n.Attachable ? 'Yes' : 'No'} />
        <KeyValue k="Created" v={dateTime(n.Created)} last />
      </Card>
      <SectionTitle
        title={`Containers · ${members.length}`}
        action={
          !builtin || n.Name === 'bridge' ? (
            <IconButton
              icon="add-circle"
              onPress={() =>
                open(
                  'Connect a container',
                  others.map((c) => ({ label: containerName(c), icon: 'cube', tone: 'accent', onPress: () => run(connect.mutateAsync(c.Id)) })),
                  others.length ? undefined : 'Every container is connected already',
                )
              }
            />
          ) : undefined
        }
      />
      <Card>
        {members.length === 0 && <T dim>No container is connected.</T>}
        {members.map(([cid, m], i) => (
          <Row
            key={cid}
            last={i === members.length - 1}
            title={m.Name}
            subtitle={m.IPv4Address || 'no address'}
            onPress={() => router.push(`/container/${cid}`)}
            right={
              <IconButton
                icon="remove-circle-outline"
                color={p.red}
                onPress={async () => (await confirm(`Disconnect ${m.Name}?`, `It leaves ${n.Name}.`, 'Disconnect')) && run(disconnect.mutateAsync(cid))}
              />
            }
          />
        ))}
      </Card>
      {!builtin && (
        <Button
          title="Remove network"
          icon="trash"
          tone="red"
          variant="soft"
          loading={remove.isPending}
          disabled={members.length > 0}
          onPress={async () => {
            if (!(await confirm(`Remove ${n.Name}?`, 'The network is deleted.', 'Remove'))) return;
            remove.mutateAsync().then(
              () => (success(), router.back()),
              (e) => showError(e),
            );
          }}
        />
      )}
      {sheet}
    </Screen>
  );
}
