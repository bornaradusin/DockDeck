import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { useAction, useApi } from '../../api/hooks';
import { showError, success } from '../../lib/feedback';
import { CodeEditor, textToEnv } from '../../ui/CodeEditor';
import { Button, Card, Field, Screen, SectionTitle, Segmented, T } from '../../ui/kit';

const SAMPLE = `services:
  app:
    image: nginx:latest
    restart: unless-stopped
    ports:
      - "8080:80"
`;

/** A new stack: a compose file typed or pasted here, or one from a Git repository. A template
 * opens this with its compose file (?compose=) or repository (?repo=&file=) filled in. */
export default function NewStack() {
  const params = useLocalSearchParams<{ name?: string; compose?: string; repo?: string; file?: string; env?: string }>();
  const [mode, setMode] = useState<'editor' | 'git'>(params.repo ? 'git' : 'editor');
  const [name, setName] = useState(params.name ?? '');
  const [content, setContent] = useState(params.compose ?? SAMPLE);
  const [env, setEnv] = useState(params.env ?? '');
  const [repo, setRepo] = useState(params.repo ?? '');
  const [ref, setRef] = useState('refs/heads/main');
  const [path, setPath] = useState(params.file ?? 'docker-compose.yml');
  const [user, setUser] = useState('');
  const [token, setToken] = useState('');
  const info = useApi(['info'], (api, id) => api.info(id));

  const create = useAction(async (api, envId: number, _v: void) => {
    let swarm: string | null = null;
    if (info.data?.Swarm?.LocalNodeState === 'active' && info.data.Swarm.ControlAvailable) {
      // A Swarm manager: Portainer wants the cluster's id.
      const s = await api.json<{ ID: string }>(`/api/endpoints/${envId}/docker/swarm`).catch(() => null);
      swarm = s?.ID ?? null;
    }
    const vars = textToEnv(env);
    if (mode === 'git') return api.createGitStack(envId, swarm, name.trim(), { url: repo.trim(), ref: ref.trim(), path: path.trim(), username: user || undefined, password: token || undefined }, vars);
    return api.createStack(envId, swarm, name.trim(), content, vars);
  });

  const submit = async () => {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(name.trim())) return showError(new Error('Use lower-case letters, digits, - and _ only, starting with a letter or digit.'), 'Stack name');
    try {
      await create.mutateAsync();
      success();
      router.back();
    } catch (e) {
      showError(e, "Couldn't deploy the stack");
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Screen>
        <Field label="Name" value={name} onChangeText={(t) => setName(t.toLowerCase())} placeholder="my-app" />
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { key: 'editor', label: 'Compose file' },
            { key: 'git', label: 'Git repository' },
          ]}
        />
        {mode === 'editor' ? (
          <CodeEditor value={content} onChange={setContent} minHeight={300} />
        ) : (
          <Card style={{ gap: 14 }}>
            <Field label="Repository URL" value={repo} onChangeText={setRepo} placeholder="https://github.com/you/repo" keyboardType="url" />
            <Field label="Reference" value={ref} onChangeText={setRef} hint="A branch as refs/heads/<name>, or a tag as refs/tags/<name>." />
            <Field label="Compose file path" value={path} onChangeText={setPath} />
            <Field label="Username (private repository)" value={user} onChangeText={setUser} />
            <Field label="Token or password" value={token} onChangeText={setToken} secureTextEntry />
          </Card>
        )}
        <SectionTitle title="Variables" />
        <Field value={env} onChangeText={setEnv} multiline placeholder={'KEY=value, one a line'} style={{ minHeight: 90, fontFamily: 'monospace', textAlignVertical: 'top' }} />
        <Button title="Deploy the stack" icon="rocket" loading={create.isPending} onPress={submit} />
        <T size={12} faint style={{ textAlign: 'center' }}>
          Deploying pulls the images, which can take a few minutes.
        </T>
      </Screen>
    </KeyboardAvoidingView>
  );
}
