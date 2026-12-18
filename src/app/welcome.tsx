import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { DEMO_URL, resetDemo } from '../api/demo';
import { useServers } from '../store/servers';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconName, T } from '../ui/kit';
import { usePalette } from '../ui/theme';

const features: { icon: IconName; title: string; text: string }[] = [
  { icon: 'cube', title: 'Containers', text: 'Start, stop, recreate, live logs and stats' },
  { icon: 'layers', title: 'Stacks', text: 'Edit compose files and redeploy from anywhere' },
  { icon: 'albums', title: 'Images, volumes, networks', text: 'Pull, prune and tidy up' },
  { icon: 'notifications', title: 'Alerts', text: 'Know when a container stops' },
];

/** Adds DockDeck's demo server (a made-up home lab, nothing leaves the phone) and opens it. */
export async function startDemo() {
  const servers = useServers.getState();
  resetDemo();
  const existing = servers.servers.find((s) => s.auth === 'demo');
  if (existing) servers.setActive(existing.id);
  else await servers.add({ name: 'Demo home lab', url: DEMO_URL, auth: 'demo' }, 'demo');
  router.replace('/(tabs)');
}

export default function Welcome() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <LinearGradient colors={[p.accentSoft, 'transparent']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 420 }} />
      <View style={{ flex: 1, paddingTop: insets.top + 56, paddingHorizontal: 28, gap: 28 }}>
        <Animated.View entering={FadeInDown.duration(500)} style={{ gap: 14 }}>
          <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="boat" size={38} color="#fff" />
          </View>
          <T size={34} weight="800">
            DockDeck
          </T>
          <T size={17} dim>
            Your Portainer servers, in your pocket.
          </T>
        </Animated.View>
        <View style={{ gap: 18 }}>
          {features.map((f, i) => (
            <Animated.View key={f.title} entering={FadeInDown.delay(150 + i * 90).duration(400)} style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={f.icon} size={22} color={p.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <T weight="700">{f.title}</T>
                <T size={14} dim>
                  {f.text}
                </T>
              </View>
            </Animated.View>
          ))}
        </View>
      </View>
      <Animated.View entering={FadeInUp.delay(500)} style={{ padding: 24, paddingBottom: insets.bottom + 24, gap: 10 }}>
        <Button title="Add your Portainer server" icon="add-circle" onPress={() => router.push('/server')} />
        <Button title="Try the demo" icon="play-circle" variant="soft" onPress={startDemo} />
        <T size={12} faint style={{ textAlign: 'center' }}>
          Your login stays on this phone, in its secure storage.
        </T>
      </Animated.View>
    </View>
  );
}
