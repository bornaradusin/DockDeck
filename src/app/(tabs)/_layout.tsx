import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router/tabs';
import { ColorValue, Platform, StyleSheet } from 'react-native';
import { useEnvironments } from '../../ui/Header';
import { IconName } from '../../ui/kit';
import { usePalette } from '../../ui/theme';

const tab = (icon: IconName, active: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? active : icon} size={24} color={color as string} />;
  };

export default function TabsLayout() {
  const p = usePalette();
  // The Hosts tab only when there is more than one environment to compare.
  const several = (useEnvironments().data?.length ?? 0) > 1;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: p.accent,
        tabBarInactiveTintColor: p.textFaint,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          position: Platform.OS === 'ios' ? 'absolute' : 'relative',
          backgroundColor: Platform.OS === 'ios' ? 'transparent' : p.bgElevated,
          borderTopColor: p.separator,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 0,
        },
        tabBarBackground: Platform.OS === 'ios' ? () => <BlurView tint={p.dark ? 'dark' : 'light'} intensity={80} style={StyleSheet.absoluteFill} /> : undefined,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tab('grid-outline', 'grid') }} />
      <Tabs.Screen name="containers" options={{ title: 'Containers', tabBarIcon: tab('cube-outline', 'cube') }} />
      <Tabs.Screen name="stacks" options={{ title: 'Stacks', tabBarIcon: tab('layers-outline', 'layers') }} />
      <Tabs.Screen name="resources" options={{ title: 'Resources', tabBarIcon: tab('albums-outline', 'albums') }} />
      <Tabs.Screen name="hosts" options={{ title: 'Hosts', href: several ? undefined : null, tabBarIcon: tab('server-outline', 'server') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: tab('settings-outline', 'settings') }} />
    </Tabs>
  );
}
