import { router, useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';
import { useAction, useApi } from '../../api/hooks';
import { containerName } from '../../api/portainer';
import { showError, success } from '../../lib/feedback';
import { ago, bytes, dateTime, shortId } from '../../lib/format';
import { Badge, Button, Card, ErrorBox, KeyValue, Loading, Row, Screen, SectionTitle, T } from '../../ui/kit';

export default function ImageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi(['image', id], (api, env) => api.image(env, id));
  const history = useApi(['image-history', id], (api, env) => api.imageHistory(env, id));
  const containers = useApi(['containers'], (api, env) => api.containers(env));
  const remove = useAction((api, env, force: boolean) => api.removeImage(env, id, force));
  const pull = useAction((api, env, tag: string) => api.pullImage(env, tag));
  const img = q.data;
  if (q.isLoading) return <Loading />;
  if (q.error || !img) return <ErrorBox error={q.error ?? 'Not found'} />;
  const users = (containers.data ?? []).filter((c) => c.ImageID === img.Id);
  const tag = img.RepoTags?.[0];

  const doRemove = () =>
    Alert.alert('Remove this image?', users.length ? `${users.length} containers use it.` : 'It can be pulled again later.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: users.length ? 'Remove anyway' : 'Remove',
        style: 'destructive',
        onPress: () =>
          remove.mutateAsync(users.length > 0).then(
            () => (success(), router.back()),
            (e) => showError(e),
          ),
      },
    ]);

  return (
    <Screen>
      <Card style={{ gap: 6 }}>
        <T size={17} weight="700" mono selectable>
          {tag ?? shortId(img.Id)}
        </T>
        {img.RepoTags.slice(1).map((t) => (
          <T key={t} size={13} dim mono>
            {t}
          </T>
        ))}
      </Card>
      <Card>
        <KeyValue k="ID" v={shortId(img.Id)} mono />
        <KeyValue k="Size" v={bytes(img.Size)} />
        <KeyValue k="Created" v={`${dateTime(img.Created)} (${ago(img.Created)})`} />
        <KeyValue k="Platform" v={`${img.Os}/${img.Architecture}`} />
        <KeyValue k="Ports" v={Object.keys(img.Config.ExposedPorts ?? {}).join(', ') || '–'} last />
      </Card>
      {tag && (
        <Button
          title="Pull the newest version"
          icon="cloud-download"
          variant="soft"
          loading={pull.isPending}
          onPress={() =>
            pull.mutateAsync(tag).then(
              (status) => (success(), Alert.alert('Pulled', status)),
              (e) => showError(e),
            )
          }
        />
      )}
      {users.length > 0 && (
        <>
          <SectionTitle title="Used by" />
          <Card>
            {users.map((c, i) => (
              <Row key={c.Id} last={i === users.length - 1} title={containerName(c)} subtitle={c.Status} chevron onPress={() => router.push(`/container/${c.Id}`)} />
            ))}
          </Card>
        </>
      )}
      {history.data && (
        <>
          <SectionTitle title={`Layers · ${history.data.length}`} />
          <Card>
            {history.data.slice(0, 40).map((h, i, all) => (
              <Row
                key={`${h.Id}${i}`}
                last={i === all.length - 1}
                title={
                  <T size={12} mono lines={3}>
                    {h.CreatedBy.replace(/^\/bin\/sh -c (#\(nop\) )?/, '').trim() || '(empty)'}
                  </T>
                }
                right={h.Size ? <Badge label={bytes(h.Size)} /> : undefined}
              />
            ))}
          </Card>
        </>
      )}
      <Button title="Remove image" icon="trash" tone="red" variant="soft" loading={remove.isPending} onPress={doRemove} />
    </Screen>
  );
}
