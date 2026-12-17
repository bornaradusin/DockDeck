import Ionicons from '@expo/vector-icons/Ionicons';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as LocalAuthentication from 'expo-local-authentication';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { registerAlerts } from '../lib/alerts';
import { useServers } from '../store/servers';
import { useSettings } from '../store/settings';
import { Button, T } from '../ui/kit';
import { usePalette } from '../ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 3000, refetchOnWindowFocus: true },
  },
});

function Lock({ onUnlock }: { onUnlock: () => void }) {
  const p = usePalette();
  const unlock = useCallback(async () => {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock DockDeck' });
    if (r.success) onUnlock();
  }, [onUnlock]);
  useEffect(() => {
    unlock();
  }, [unlock]);
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <View style={{ width: 84, height: 84, borderRadius: 26, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="lock-closed" size={38} color={p.accent} />
      </View>
      <T size={20} weight="800">
        DockDeck is locked
      </T>
      <Button title="Unlock" icon="finger-print" onPress={unlock} />
    </View>
  );
}

function Root() {
  const p = usePalette();
  const settingsLoaded = useSettings((s) => s.loaded);
  const serversLoaded = useServers((s) => s.loaded);
  const lockOn = useSettings((s) => s.biometricLock);
  const alerts = useSettings((s) => s.alerts);
  const [locked, setLocked] = useState(true);
  const background = useRef(0);

  useEffect(() => {
    useSettings.getState().load();
    useServers.getState().load();
  }, []);

  useEffect(() => {
    if (settingsLoaded && serversLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [settingsLoaded, serversLoaded]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(p.bg).catch(() => {});
  }, [p.bg]);

  // Lock again after a minute in the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') background.current = Date.now();
      if (state === 'active' && background.current && Date.now() - background.current > 60000) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (settingsLoaded) registerAlerts(alerts).catch(() => {});
  }, [settingsLoaded, alerts]);

  if (!settingsLoaded || !serversLoaded) return <View style={{ flex: 1, backgroundColor: p.bg }} />;
  if (lockOn && locked) return <Lock onUnlock={() => setLocked(false)} />;

  const nav = p.dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...nav, colors: { ...nav.colors, background: p.bg, card: p.bgElevated, primary: p.accent, text: p.text, border: p.separator } }}>
      <StatusBar style={p.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: p.bg },
          headerShadowVisible: false,
          headerTintColor: p.accent,
          headerTitleStyle: { color: p.text, fontWeight: '700' },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: p.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="server" options={{ title: 'Server', presentation: 'modal' }} />
        <Stack.Screen name="environments" options={{ title: 'Environments', presentation: 'modal' }} />
        <Stack.Screen name="container/[id]" options={{ title: '' }} />
        <Stack.Screen name="stack/[id]" options={{ title: '' }} />
        <Stack.Screen name="stack/new" options={{ title: 'New stack', presentation: 'modal' }} />
        <Stack.Screen name="image/[id]" options={{ title: 'Image' }} />
        <Stack.Screen name="image/pull" options={{ title: 'Pull image', presentation: 'modal' }} />
        <Stack.Screen name="volume/[name]" options={{ title: 'Volume' }} />
        <Stack.Screen name="volume/new" options={{ title: 'New volume', presentation: 'modal' }} />
        <Stack.Screen name="network/[id]" options={{ title: 'Network' }} />
        <Stack.Screen name="network/new" options={{ title: 'New network', presentation: 'modal' }} />
        <Stack.Screen name="events" options={{ title: 'Events' }} />
        <Stack.Screen name="system" options={{ title: 'System' }} />
        <Stack.Screen name="templates" options={{ title: 'App templates' }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <Root />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
