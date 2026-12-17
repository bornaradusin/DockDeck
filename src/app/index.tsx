import { Redirect } from 'expo-router';
import { useServers } from '../store/servers';

export default function Index() {
  const hasServer = useServers((s) => s.servers.length > 0);
  return <Redirect href={hasServer ? '/(tabs)' : '/welcome'} />;
}
