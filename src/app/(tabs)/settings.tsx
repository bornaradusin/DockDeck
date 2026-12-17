import Constants from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { Alert, Linking, Switch, View } from 'react-native';
import { enableAlerts } from '../../lib/alerts';
import { showError, success } from '../../lib/feedback';
import { useServers } from '../../store/servers';
import { useSettings } from '../../store/settings';
import { TabHeader } from '../../ui/Header';
import { Badge, Button, Card, IconTile, Row, Screen, SectionTitle, Segmented, T } from '../../ui/kit';
import { usePalette } from '../../ui/theme';

export default function Settings() {
  const p = usePalette();
  const servers = useServers((s) => s.servers);
  const activeId = useServers((s) => s.activeId);
  const s = useSettings();

  const toggleLock = async (on: boolean) => {
    if (on) {
      const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
      if (!ok) return Alert.alert('Not set up', 'Set up Face ID, Touch ID or a fingerprint on the phone first.');
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on the lock' });
      if (!r.success) return;
    }
    s.setBiometricLock(on);
    success();
  };

  const toggleAlerts = async (on: boolean) => {
    try {
      if (on && !(await enableAlerts())) return Alert.alert('Notifications are off', 'Allow notifications for DockDeck in the phone’s settings.');
      s.setAlerts(on);
      success();
    } catch (e) {
      showError(e);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TabHeader title="Settings" />
      <Screen>
        <SectionTitle title="Servers" />
        <Card style={{ paddingVertical: 4 }}>
          {servers.map((sv) => (
            <Row
              key={sv.id}
              left={<IconTile icon="server" tone={sv.id === activeId ? 'accent' : 'neutral'} />}
              title={sv.name}
              subtitle={sv.url}
              right={sv.id === activeId ? <Badge label="In use" tone="accent" /> : <Button title="Use" small variant="soft" onPress={() => (useServers.getState().setActive(sv.id), success())} />}
              onPress={() => router.push({ pathname: '/server', params: { id: sv.id } })}
            />
          ))}
          <Row left={<IconTile icon="add" tone="green" />} title="Add a server" onPress={() => router.push('/server')} last />
        </Card>

        <SectionTitle title="Appearance" />
        <Card style={{ gap: 12 }}>
          <Segmented
            value={s.theme}
            onChange={s.setTheme}
            options={[
              { key: 'system', label: 'Automatic' },
              { key: 'dark', label: 'Dark' },
              { key: 'light', label: 'Light' },
            ]}
          />
        </Card>

        <SectionTitle title="Refreshing" />
        <Card style={{ gap: 10 }}>
          <T size={14} dim>
            How often open screens update by themselves.
          </T>
          <Segmented
            value={String(s.refreshSeconds) as '5' | '10' | '30' | '0'}
            onChange={(v) => s.setRefreshSeconds(Number(v))}
            options={[
              { key: '5', label: '5 s' },
              { key: '10', label: '10 s' },
              { key: '30', label: '30 s' },
              { key: '0', label: 'Off' },
            ]}
          />
        </Card>

        <SectionTitle title="Security and alerts" />
        <Card style={{ paddingVertical: 4 }}>
          <Row
            left={<IconTile icon="finger-print" tone="blue" />}
            title="Lock DockDeck"
            subtitle="Face ID or fingerprint to open it"
            right={<Switch value={s.biometricLock} onValueChange={toggleLock} trackColor={{ true: p.accent }} />}
          />
          <Row
            left={<IconTile icon="notifications" tone="amber" />}
            title="Container alerts"
            subtitle="A notification when a container stops or turns unhealthy. The phone checks every 15 minutes or so."
            right={<Switch value={s.alerts} onValueChange={toggleAlerts} trackColor={{ true: p.accent }} />}
            last
          />
        </Card>

        <SectionTitle title="About" />
        <Card style={{ paddingVertical: 4 }}>
          <Row title="DockDeck" subtitle={`Version ${Constants.expoConfig?.version ?? '?'}`} left={<IconTile icon="boat" />} />
          <Row title="Source and releases" subtitle="github.com/bornaradusin/DockDeck" chevron onPress={() => Linking.openURL('https://github.com/bornaradusin/DockDeck')} last />
        </Card>
        <T size={12} faint style={{ textAlign: 'center' }}>
          DockDeck isn’t made by Portainer. Portainer is a trademark of Portainer.io.
        </T>
      </Screen>
    </View>
  );
}
