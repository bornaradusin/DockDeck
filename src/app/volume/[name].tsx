import { router, useLocalSearchParams } from 'expo-router';
import { useAction, useApi } from '../../api/hooks';
import { containerName } from '../../api/portainer';
import { confirm, showError, success } from '../../lib/feedback';
import { bytes, dateTime } from '../../lib/format';
import { Button, Card, ErrorBox, KeyValue, Loading, Row, Screen, SectionTitle, T } from '../../ui/kit';

export default function VolumeScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const q = useApi(['volume', name], (api, env) => api.volume(env, name));
  const containers = useApi(['containers'], (api, env) => api.containers(env));
  const remove = useAction((api, env, _v: void) => api.removeVolume(env, name));
  const v = q.data;
  if (q.isLoading) return <Loading />;
  if (q.error || !v) return <ErrorBox error={q.error ?? 'Not found'} />;
  const users = (containers.data ?? []).filter((c) => c.Mounts?.some((m) => m.Name === v.Name));
  const labels = Object.entries(v.Labels ?? {});
  return (
    <Screen>
      <Card>
        <T size={16} weight="700" mono selectable>
          {v.Name}
        </T>
      </Card>
      <Card>
        <KeyValue k="Driver" v={v.Driver} />
        <KeyValue k="Scope" v={v.Scope} />
        {v.CreatedAt && <KeyValue k="Created" v={dateTime(v.CreatedAt)} />}
        {v.UsageData && v.UsageData.Size >= 0 && <KeyValue k="Size" v={bytes(v.UsageData.Size)} />}
        <KeyValue k="On the host at" v={v.Mountpoint} mono last />
      </Card>
      <SectionTitle title="Used by" />
      <Card>
        {users.length === 0 && <T dim>No container uses it.</T>}
        {users.map((c, i) => (
          <Row key={c.Id} last={i === users.length - 1} title={containerName(c)} subtitle={c.Mounts?.find((m) => m.Name === v.Name)?.Destination} chevron onPress={() => router.push(`/container/${c.Id}`)} />
        ))}
      </Card>
      {labels.length > 0 && (
        <>
          <SectionTitle title="Labels" />
          <Card>
            {labels.map(([k, val], i) => (
              <KeyValue key={k} k={k} v={val} mono last={i === labels.length - 1} />
            ))}
          </Card>
        </>
      )}
      <Button
        title="Remove volume"
        icon="trash"
        tone="red"
        variant="soft"
        loading={remove.isPending}
        disabled={users.length > 0}
        onPress={async () => {
          if (!(await confirm(`Remove ${v.Name}?`, 'The volume and all its data are deleted. This can’t be undone.', 'Remove'))) return;
          remove.mutateAsync().then(
            () => (success(), router.back()),
            (e) => showError(e),
          );
        }}
      />
      {users.length > 0 && (
        <T size={12} faint style={{ textAlign: 'center' }}>
          Remove the containers using it first.
        </T>
      )}
    </Screen>
  );
}
