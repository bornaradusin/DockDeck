import { router } from 'expo-router';
import { useState } from 'react';
import { useAction } from '../../api/hooks';
import { showError, success } from '../../lib/feedback';
import { Button, Card, Field, Screen } from '../../ui/kit';

export default function NewVolume() {
  const [name, setName] = useState('');
  const [driver, setDriver] = useState('local');
  const create = useAction((api, env, _v: void) => api.createVolume(env, name.trim(), driver.trim() || 'local'));
  return (
    <Screen>
      <Card style={{ gap: 14 }}>
        <Field label="Name" value={name} onChangeText={setName} placeholder="my-data" />
        <Field label="Driver" value={driver} onChangeText={setDriver} />
        <Button
          title="Create volume"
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
      </Card>
    </Screen>
  );
}
