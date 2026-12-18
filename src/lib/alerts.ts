import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { Portainer, containerName } from '../api/portainer';
import { isKubernetes } from '../api/types';
import { Server } from '../store/servers';
import { health } from './format';

/** Every so often (the phone decides when, 15 minutes at the soonest) DockDeck looks at each
 * server's Docker environments and notifies you of a container that stopped or turned
 * unhealthy since the last look. What it saw is kept between looks. */
const TASK = 'dockdeck-alerts';
const SEEN = 'dockdeck.alerts.seen';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

type Seen = Record<string, 'up' | 'down' | 'unhealthy'>;

export async function checkServers(): Promise<number> {
  const raw = await SecureStore.getItemAsync('dockdeck.servers');
  if (!raw) return 0;
  const { servers } = JSON.parse(raw) as { servers: Server[] };
  const before: Seen = JSON.parse((await SecureStore.getItemAsync(SEEN)) ?? '{}');
  const now: Seen = {};
  const news: { title: string; body: string }[] = [];
  for (const server of servers) {
    if (server.auth === 'demo') continue;
    const api = new Portainer(server);
    let envs;
    try {
      envs = await api.environments();
    } catch {
      continue;
    }
    for (const env of envs) {
      if (isKubernetes(env) || env.Status !== 1) continue;
      let list;
      try {
        list = await api.containers(env.Id);
      } catch {
        continue;
      }
      for (const c of list) {
        const key = `${server.id}/${env.Id}/${containerName(c)}`;
        const state = c.State !== 'running' ? 'down' : health(c.Status) === 'unhealthy' ? 'unhealthy' : 'up';
        now[key] = state;
        const was = before[key];
        if (was === 'up' && state === 'down')
          news.push({ title: `${containerName(c)} stopped`, body: `${env.Name} on ${server.name}: ${c.Status}` });
        if (was === 'up' && state === 'unhealthy')
          news.push({ title: `${containerName(c)} is unhealthy`, body: `${env.Name} on ${server.name}` });
      }
    }
  }
  await SecureStore.setItemAsync(SEEN, JSON.stringify(now));
  for (const n of news.slice(0, 5)) await Notifications.scheduleNotificationAsync({ content: n, trigger: null });
  if (news.length > 5)
    await Notifications.scheduleNotificationAsync({ content: { title: `${news.length - 5} more containers changed`, body: 'Open DockDeck to see them' }, trigger: null });
  return news.length;
}

TaskManager.defineTask(TASK, async () => {
  try {
    await checkServers();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerAlerts(on: boolean) {
  const registered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (on && !registered) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  if (!on && registered) await BackgroundTask.unregisterTaskAsync(TASK);
}

export async function enableAlerts(): Promise<boolean> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  await checkServers().catch(() => 0); // the first look, so later ones have something to compare with
  return true;
}
