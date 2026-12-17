import { router } from 'expo-router';
import { useState } from 'react';
import { useAction } from '../../api/hooks';
import { showError, success } from '../../lib/feedback';
import { Badge, Button, Card, Field, Screen, T } from '../../ui/kit';

export default function PullImage() {
  const [image, setImage] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const pull = useAction((api, env, name: string) => api.pullImage(env, name));
  const go = async () => {
    try {
      const status = await pull.mutateAsync(image.trim());
      success();
      setDone(status);
    } catch (e) {
      showError(e, "Couldn't pull it");
    }
  };
  return (
    <Screen>
      <Card style={{ gap: 12 }}>
        <Field label="Image" value={image} onChangeText={setImage} placeholder="nginx:latest" hint="From Docker Hub by default; another registry as ghcr.io/owner/name:tag." onSubmitEditing={go} returnKeyType="go" />
        <Button title="Pull" icon="cloud-download" loading={pull.isPending} disabled={!image.trim()} onPress={go} />
      </Card>
      {pull.isPending && <T dim style={{ textAlign: 'center' }}>Pulling… a big image takes a while.</T>}
      {done && (
        <>
          <Badge label={done} tone="green" icon="checkmark-circle" />
          <Button title="Done" variant="ghost" onPress={() => router.back()} />
        </>
      )}
    </Screen>
  );
}
