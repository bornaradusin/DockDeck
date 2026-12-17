import { Stack as Nav, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Switch, View } from 'react-native';
import { useAction, useApi } from '../../api/hooks';
import { containerName } from '../../api/portainer';
import { stateTone } from '../../lib/containerActions';
import { confirm, showError, success } from '../../lib/feedback';
import { dateTime } from '../../lib/format';
import { CodeEditor, envToText, textToEnv } from '../../ui/CodeEditor';
import { Badge, Button, Card, Dot, ErrorBox, Field, KeyValue, Loading, Row, Screen, SectionTitle, Segmented, T } from '../../ui/kit';
import { usePalette } from '../../ui/theme';

type Tab = 'overview' | 'editor' | 'env';

export default function StackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const stackId = Number(id);
  const [tab, setTab] = useState<Tab>('overview');
  const q = useApi(['stack', stackId], (api) => api.stack(stackId), { live: true });
  const file = useApi(['stack-file', stackId], (api) => api.stackFile(stackId), { enabled: !!q.data });
  const containers = useApi(['containers'], (api, env) => api.containers(env), { live: true });
  // What you typed, or else the stack's own file and variables.
  const [typedContent, setContent] = useState<string | null>(null);
  const [typedEnv, setEnv] = useState<string | null>(null);
  const [pull, setPull] = useState(true);
  const [prune, setPrune] = useState(false);
  const s = q.data;
  const content = typedContent ?? file.data ?? null;
  const env = typedEnv ?? (s ? envToText(s.Env) : null);

  const update = useAction((api, _env: number, _v: void) => api.updateStack(s!, content ?? '', textToEnv(env ?? ''), pull, prune));
  const redeploy = useAction((api, _env: number, _v: void) => api.redeployGitStack(s!, textToEnv(env ?? ''), pull, prune));
  const start = useAction((api, _env: number, _v: void) => api.startStack(s!));
  const stop = useAction((api, _env: number, _v: void) => api.stopStack(s!));
  const remove = useAction((api, _env: number, _v: void) => api.removeStack(s!));
  const busy = update.isPending || redeploy.isPending || start.isPending || stop.isPending || remove.isPending;

  const run = async (m: { mutateAsync: (v: void) => Promise<unknown> }, done?: string) => {
    try {
      await m.mutateAsync();
      success();
      if (done === 'back') router.back();
    } catch (e) {
      showError(e);
    }
  };

  if (q.isLoading) return <Loading />;
  if (q.error || !s) return <ErrorBox error={q.error ?? 'Not found'} onRetry={() => q.refetch()} />;

  const mine = (containers.data ?? []).filter(
    (c) => c.Labels?.['com.docker.compose.project'] === s.Name || c.Labels?.['com.docker.stack.namespace'] === s.Name,
  );
  const active = s.Status === 1;
  const changed = (content !== null && file.data !== undefined && content !== file.data) || (env !== null && env !== envToText(s.Env));

  const deploy = async () => {
    if (!(await confirm(`Update ${s.Name}?`, pull ? 'The stack is deployed again with your changes, pulling its images first.' : 'The stack is deployed again with your changes.', 'Update', false))) return;
    run(update);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Nav.Screen options={{ title: s.Name }} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'editor', label: s.GitConfig ? 'Compose' : 'Editor' },
            { key: 'env', label: 'Variables' },
          ]}
        />
      </View>
      {tab === 'overview' && (
        <Screen onRefresh={() => (q.refetch(), containers.refetch())}>
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Badge label={active ? 'Active' : 'Stopped'} tone={active ? 'green' : 'neutral'} />
              <Badge label={s.Type === 1 ? 'Swarm' : 'Compose'} tone="blue" />
              {s.GitConfig && <Badge label="Git" tone="accent" icon="git-branch" />}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {active ? (
                <Button title="Stop" icon="stop" tone="amber" variant="soft" small style={{ flex: 1 }} loading={stop.isPending} disabled={busy} onPress={async () => (await confirm(`Stop ${s.Name}?`, 'All its containers stop.', 'Stop')) && run(stop)} />
              ) : (
                <Button title="Start" icon="play" tone="green" variant="soft" small style={{ flex: 1 }} loading={start.isPending} disabled={busy} onPress={() => run(start)} />
              )}
              {s.GitConfig ? (
                <Button title="Pull and redeploy" icon="git-pull-request" variant="soft" small style={{ flex: 1.4 }} loading={redeploy.isPending} disabled={busy} onPress={async () => (await confirm(`Redeploy ${s.Name}?`, 'The newest compose file is pulled from Git and deployed.', 'Redeploy', false)) && run(redeploy)} />
              ) : (
                <Button title="Pull and redeploy" icon="cloud-download" variant="soft" small style={{ flex: 1.4 }} loading={update.isPending} disabled={busy || content === null} onPress={deploy} />
              )}
            </View>
          </Card>
          <SectionTitle title={`Containers · ${mine.filter((c) => c.State === 'running').length}/${mine.length} running`} />
          <Card>
            {mine.length === 0 && <T dim>No containers.</T>}
            {mine.map((c, i) => (
              <Row
                key={c.Id}
                last={i === mine.length - 1}
                left={<Dot tone={stateTone(c)} />}
                title={containerName(c)}
                subtitle={c.Status}
                chevron
                onPress={() => router.push(`/container/${c.Id}`)}
              />
            ))}
          </Card>
          <Card>
            {s.GitConfig && <KeyValue k="Repository" v={s.GitConfig.URL.replace(/^https?:\/\//, '')} />}
            {s.GitConfig && <KeyValue k="Reference" v={s.GitConfig.ReferenceName} mono />}
            {s.GitConfig && <KeyValue k="Compose file" v={s.GitConfig.ConfigFilePath} mono />}
            <KeyValue k="Created" v={`${dateTime(s.CreationDate)}${s.CreatedBy ? ` by ${s.CreatedBy}` : ''}`} />
            <KeyValue k="Updated" v={s.UpdateDate ? `${dateTime(s.UpdateDate)}${s.UpdatedBy ? ` by ${s.UpdatedBy}` : ''}` : '–'} last />
          </Card>
          <Button title="Delete stack" icon="trash" tone="red" variant="soft" disabled={busy} onPress={async () => (await confirm(`Delete ${s.Name}?`, 'Its containers are removed. Named volumes stay.', 'Delete')) && run(remove, 'back')} />
        </Screen>
      )}
      {tab === 'editor' && (
        <Screen>
          {file.isLoading || content === null ? (
            <Loading />
          ) : (
            <>
              {s.GitConfig && <T dim size={13}>This stack’s compose file comes from Git: change it there, then Pull and redeploy.</T>}
              <CodeEditor value={content} onChange={s.GitConfig ? undefined : setContent} editable={!s.GitConfig} />
              {!s.GitConfig && <DeployOptions pull={pull} setPull={setPull} prune={prune} setPrune={setPrune} />}
              {!s.GitConfig && <Button title="Update the stack" icon="rocket" loading={update.isPending} disabled={!changed || busy} onPress={deploy} />}
              {!s.GitConfig && changed && <Button title="Undo changes" icon="arrow-undo" variant="ghost" onPress={() => (setContent(null), setEnv(null))} />}
            </>
          )}
        </Screen>
      )}
      {tab === 'env' && (
        <Screen>
          <T dim size={13}>
            One variable a line, as KEY=value. They’re used where the compose file says ${'{'}KEY{'}'}.
          </T>
          <Field value={env ?? ''} onChangeText={setEnv} multiline style={{ minHeight: 220, fontFamily: 'monospace', textAlignVertical: 'top' }} placeholder="TZ=Europe/Dublin" />
          <DeployOptions pull={pull} setPull={setPull} prune={prune} setPrune={setPrune} />
          <Button
            title={s.GitConfig ? 'Save and redeploy' : 'Update the stack'}
            icon="rocket"
            loading={update.isPending || redeploy.isPending}
            disabled={!changed || busy || (!s.GitConfig && content === null)}
            onPress={() => (s.GitConfig ? run(redeploy) : deploy())}
          />
        </Screen>
      )}
    </KeyboardAvoidingView>
  );
}

export function DeployOptions({ pull, setPull, prune, setPrune }: { pull: boolean; setPull: (v: boolean) => void; prune: boolean; setPrune: (v: boolean) => void }) {
  const p = usePalette();
  return (
    <Card style={{ paddingVertical: 4 }}>
      <Row title="Pull the images again" subtitle="Get each image's newest version" right={<Switch value={pull} onValueChange={setPull} trackColor={{ true: p.accent }} />} />
      <Row title="Remove services no longer in the file" right={<Switch value={prune} onValueChange={setPrune} trackColor={{ true: p.accent }} />} last />
    </Card>
  );
}
