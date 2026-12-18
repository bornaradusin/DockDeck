import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { Portainer, normalizeUrl } from '../api/portainer';
import { confirm, showError, success } from '../lib/feedback';
import { Server, useServers } from '../store/servers';
import { Button, Card, Field, Screen, Segmented, T } from '../ui/kit';

/** Adds a server, or edits one (?id=). The login is checked before it's saved. */
export default function ServerScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useServers((s) => s.servers.find((x) => x.id === id));
  const [name, setName] = useState(existing?.name ?? '');
  const [url, setUrl] = useState(existing?.url ?? '');
  const [auth, setAuth] = useState<Server['auth']>(existing?.auth ?? 'apikey');
  const [username, setUsername] = useState(existing?.username ?? 'admin');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<string | null>(null);

  const save = async () => {
    if (!url.trim()) return showError(new Error('Enter the address Portainer is at.'), 'No address');
    if (!existing && !secret) return showError(new Error(auth === 'apikey' ? 'Enter an API key.' : 'Enter the password.'), 'No login');
    setBusy(true);
    try {
      const full: Server = { id: existing?.id ?? 'new', name: name.trim(), url: normalizeUrl(url), auth, username: auth === 'password' ? username.trim() : undefined };
      // Check the login against the server first.
      const api = new Portainer(full, secret || undefined);
      const status = await api.status();
      if (secret || !existing) await api.environments();
      full.name = full.name || full.url.replace(/^https?:\/\//, '').replace(/:\d+$/, '');
      if (existing) await useServers.getState().update(full, secret || undefined);
      else await useServers.getState().add(full, secret);
      setChecked(status.Version);
      success();
      if (existing) router.back();
      else router.replace('/(tabs)');
    } catch (e) {
      showError(e, "Couldn't connect");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirm(`Remove ${existing.name}?`, 'Its saved login is deleted from this phone. Nothing changes on the server.', 'Remove'))) return;
    await useServers.getState().remove(existing.id);
    router.replace(useServers.getState().servers.length ? '/(tabs)' : '/welcome');
  };

  if (existing?.auth === 'demo') {
    return (
      <Screen>
        <Card style={{ gap: 8 }}>
          <T weight="700">{existing.name}</T>
          <T dim>DockDeck’s demo: a made-up home lab on this phone, to try the app with. Nothing you do here reaches a real server, and it starts fresh each time the app opens.</T>
        </Card>
        <Button title="Remove the demo" icon="trash" tone="red" variant="soft" onPress={remove} />
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Card style={{ gap: 16 }}>
          <Field label="Address" value={url} onChangeText={setUrl} placeholder="https://192.168.1.10:9443" keyboardType="url" hint="Portainer's address as you open it in a browser." />
          <Field label="Name (optional)" value={name} onChangeText={setName} placeholder="Home server" autoCapitalize="words" />
        </Card>
        <Card style={{ gap: 16 }}>
          <Segmented
            value={auth}
            onChange={setAuth}
            options={[
              { key: 'apikey', label: 'API key' },
              { key: 'password', label: 'Username & password' },
            ]}
          />
          {auth === 'password' && <Field label="Username" value={username} onChangeText={setUsername} />}
          <Field
            label={auth === 'apikey' ? 'API key' : 'Password'}
            value={secret}
            onChangeText={setSecret}
            secureTextEntry
            placeholder={existing ? 'Unchanged' : auth === 'apikey' ? 'ptr_…' : ''}
            hint={
              auth === 'apikey'
                ? 'In Portainer: your username (top right) › My account › Access tokens › Add access token.'
                : 'Portainer logs you out after a while; DockDeck logs in again by itself.'
            }
          />
        </Card>
        <Button title={existing ? 'Save' : 'Connect'} icon="link" loading={busy} onPress={save} />
        {checked && (
          <T dim style={{ textAlign: 'center' }}>
            Connected to Portainer {checked}
          </T>
        )}
        {existing && <Button title="Remove server" icon="trash" tone="red" variant="soft" onPress={remove} />}
        <View style={{ padding: 4 }}>
          <T size={12} faint>
            A server with a self-signed certificate (Portainer’s own, on port 9443) needs that certificate installed on the phone first: on Android in Settings › Security › Install a certificate › CA certificate; on iPhone as a profile, then turned on in Settings › General › About › Certificate Trust Settings. Or use its http address (port 9000).
          </T>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
