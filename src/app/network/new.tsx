import { router } from 'expo-router';
import { useState } from 'react';
import { Switch } from 'react-native';
import { useAction } from '../../api/hooks';
import { showError, success } from '../../lib/feedback';
import { Button, Card, Field, Row, Screen, Segmented } from '../../ui/kit';
import { usePalette } from '../../ui/theme';

export default function NewNetwork() {
  const p = usePalette();
  const [name, setName] = useState('');
  const [driver, setDriver] = useState<'bridge' | 'overlay' | 'macvlan'>('bridge');
  const [subnet, setSubnet] = useState('');
  const [gateway, setGateway] = useState('');
  const [internal, setInternal] = useState(false);
  const [attachable, setAttachable] = useState(true);
  const create = useAction((api, env, _v: void) =>
    api.createNetwork(env, { Name: name.trim(), Driver: driver, Internal: internal, Attachable: driver === 'overlay' ? attachable : undefined, Subnet: subnet.trim() || undefined, Gateway: gateway.trim() || undefined }),
  );
  return (
    <Screen>
      <Card style={{ gap: 14 }}>
        <Field label="Name" value={name} onChangeText={setName} placeholder="my-network" />
        <Segmented
          value={driver}
          onChange={setDriver}
          options={[
            { key: 'bridge', label: 'Bridge' },
            { key: 'overlay', label: 'Overlay' },
            { key: 'macvlan', label: 'Macvlan' },
          ]}
        />
        <Field label="Subnet (optional)" value={subnet} onChangeText={setSubnet} placeholder="172.30.0.0/16" />
        <Field label="Gateway (optional)" value={gateway} onChangeText={setGateway} placeholder="172.30.0.1" />
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        <Row title="Internal" subtitle="No way out to the internet" right={<Switch value={internal} onValueChange={setInternal} trackColor={{ true: p.accent }} />} last={driver !== 'overlay'} />
        {driver === 'overlay' && <Row title="Attachable" subtitle="Standalone containers can join" right={<Switch value={attachable} onValueChange={setAttachable} trackColor={{ true: p.accent }} />} last />}
      </Card>
      <Button
        title="Create network"
        icon="add"
        loading={create.isPending}
        disabled={!name.trim()}
        onPress={() =>
          create.mutateAsync().then(
            () => (success(), router.back()),
            (e) => showError(e),
          )
        }
      />
    </Screen>
  );
}
