import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';
import { useAction } from '../api/hooks';
import { containerName } from '../api/portainer';
import { ContainerSummary } from '../api/types';
import { SheetAction } from '../ui/kit';
import { confirm, showError, success } from './feedback';

type Target = { Id: string; State: string; Names?: string[]; Name?: string };

/** The things you can do to a container, for its ⋯ sheet and its detail screen. */
export function useContainerActions() {
  const act = useAction((api, env, v: { id: string; action: 'start' | 'stop' | 'restart' | 'kill' | 'pause' | 'unpause' }) =>
    api.containerAction(env, v.id, v.action),
  );
  const remove = useAction((api, env, v: { id: string; volumes: boolean }) => api.removeContainer(env, v.id, v.volumes));
  const recreate = useAction((api, env, v: { id: string; pull: boolean }) => api.recreateContainer(env, v.id, v.pull));
  const rename = useAction((api, env, v: { id: string; name: string }) => api.renameContainer(env, v.id, v.name));

  const run = async (p: Promise<unknown>) => {
    try {
      await p;
      success();
    } catch (e) {
      showError(e);
    }
  };

  const actions = (c: Target, after?: () => void): SheetAction[] => {
    const name = containerName(c);
    const running = c.State === 'running';
    const paused = c.State === 'paused';
    return [
      { label: 'Start', icon: 'play', tone: 'green', hidden: running || paused, onPress: () => run(act.mutateAsync({ id: c.Id, action: 'start' })) },
      { label: 'Stop', icon: 'stop', tone: 'amber', hidden: !running && !paused, onPress: () => run(act.mutateAsync({ id: c.Id, action: 'stop' })) },
      { label: 'Restart', icon: 'refresh', tone: 'accent', onPress: () => run(act.mutateAsync({ id: c.Id, action: 'restart' })) },
      { label: 'Pause', icon: 'pause', tone: 'blue', hidden: !running, onPress: () => run(act.mutateAsync({ id: c.Id, action: 'pause' })) },
      { label: 'Resume', icon: 'play-forward', tone: 'green', hidden: !paused, onPress: () => run(act.mutateAsync({ id: c.Id, action: 'unpause' })) },
      {
        label: 'Recreate',
        icon: 'construct',
        tone: 'accent',
        onPress: () =>
          Alert.alert(`Recreate ${name}?`, 'The container is replaced by a new one made the same way. Its volumes stay.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Recreate', onPress: () => run(recreate.mutateAsync({ id: c.Id, pull: false })) },
            { text: 'Pull latest image and recreate', onPress: () => run(recreate.mutateAsync({ id: c.Id, pull: true })) },
          ]),
      },
      { label: 'Logs', icon: 'document-text', tone: 'neutral', onPress: () => router.push({ pathname: '/container/[id]', params: { id: c.Id, tab: 'logs' } }) },
      { label: 'Stats', icon: 'speedometer', tone: 'neutral', hidden: !running, onPress: () => router.push({ pathname: '/container/[id]', params: { id: c.Id, tab: 'stats' } }) },
      {
        label: 'Rename',
        icon: 'pencil',
        tone: 'neutral',
        onPress: () =>
          Platform.OS === 'ios'
            ? Alert.prompt('Rename container', undefined, (value) => value && run(rename.mutateAsync({ id: c.Id, name: value.trim() })), 'plain-text', name)
            : router.push({ pathname: '/container/[id]', params: { id: c.Id, tab: 'details' } }),
      },
      { label: 'Kill', icon: 'flash', tone: 'red', hidden: !running, onPress: async () => (await confirm(`Kill ${name}?`, 'It stops at once, without a chance to shut down cleanly.', 'Kill')) && run(act.mutateAsync({ id: c.Id, action: 'kill' })) },
      {
        label: 'Remove',
        icon: 'trash',
        tone: 'red',
        onPress: () =>
          Alert.alert(`Remove ${name}?`, running ? 'It is running: it will be stopped and removed.' : 'The container is deleted.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => run(remove.mutateAsync({ id: c.Id, volumes: false })).then(after) },
            { text: 'Remove with its volumes', style: 'destructive', onPress: () => run(remove.mutateAsync({ id: c.Id, volumes: true })).then(after) },
          ]),
      },
    ];
  };

  const busy = act.isPending || remove.isPending || recreate.isPending || rename.isPending;
  return { actions, busy, act, rename };
}

export function stateTone(c: Pick<ContainerSummary, 'State' | 'Status'>): 'green' | 'red' | 'amber' | 'blue' | 'neutral' {
  if (/\(unhealthy\)/.test(c.Status)) return 'red';
  if (c.State === 'running') return /health: starting/.test(c.Status) ? 'amber' : 'green';
  if (c.State === 'paused') return 'blue';
  if (c.State === 'restarting') return 'amber';
  if (c.State === 'exited' && !/Exited \(0\)/.test(c.Status)) return 'red';
  return 'neutral';
}
