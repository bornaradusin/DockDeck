import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApi } from '../api/hooks';
import { isKubernetes } from '../api/types';
import { tap } from '../lib/feedback';
import { useActiveServer, useServers } from '../store/servers';
import { T } from './kit';
import { usePalette } from './theme';

/** The environments of the active server; picks the first Docker one when none is chosen. */
export function useEnvironments() {
  const q = useApi(['environments'], (api) => api.environments(), { needsEnv: false, live: true });
  const envId = useServers((s) => s.environmentId);
  useEffect(() => {
    const list = q.data;
    if (!list?.length) return;
    if (envId === null || !list.some((e) => e.Id === envId)) {
      const first = list.find((e) => !isKubernetes(e) && e.Status === 1) ?? list.find((e) => !isKubernetes(e)) ?? list[0];
      useServers.getState().setEnvironment(first.Id);
    }
  }, [q.data, envId]);
  const all = useServers((s) => s.all);
  return {
    ...q,
    current: q.data?.find((e) => e.Id === envId) ?? null,
    /** All environments chosen, and there is more than one. */
    showAll: all && (q.data?.length ?? 0) > 1,
  };
}

/** A tab's big title, with the server and environment under it (tap to switch). */
export function TabHeader({ title, right, all }: { title: string; right?: ReactNode; /** The tab can show every environment at once. */ all?: boolean }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const server = useActiveServer();
  const { current, showAll } = useEnvironments();
  const everything = all && showAll;
  return (
    <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 18, paddingBottom: 6, backgroundColor: p.bg, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T size={30} weight="800">
          {title}
        </T>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>{right}</View>
      </View>
      <Pressable
        onPress={() => {
          tap();
          router.push('/environments');
        }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1, alignSelf: 'flex-start' })}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: current?.Status === 1 ? p.green : current ? p.red : p.textFaint }} />
        <T size={14} dim weight="500" lines={1}>
          {server?.name ?? 'No server'}
          {everything ? '  ·  All environments' : current ? `  ·  ${current.Name}` : ''}
        </T>
        <Ionicons name="chevron-down" size={14} color={p.textDim} />
      </Pressable>
    </View>
  );
}
