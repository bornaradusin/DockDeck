import { useState } from 'react';
import { useApi } from '../api/hooks';
import { ago, shortId } from '../lib/format';
import { Badge, Card, Chips, Empty, ErrorBox, IconName, IconTile, Loading, Row, Screen, T } from '../ui/kit';

const icons: Record<string, IconName> = { container: 'cube', image: 'albums', volume: 'server', network: 'git-network', service: 'git-network', node: 'hardware-chip' };

function tone(action: string): 'green' | 'red' | 'amber' | 'accent' | 'neutral' {
  if (/^(start|create|pull|connect|unpause)/.test(action)) return 'green';
  if (/^(die|kill|oom|destroy|delete|remove)/.test(action)) return 'red';
  if (/^(stop|pause|disconnect|health_status: unhealthy)/.test(action)) return 'amber';
  if (/^(restart|update)/.test(action)) return 'accent';
  return 'neutral';
}

export default function Events() {
  const [hours, setHours] = useState<'1' | '6' | '24'>('1');
  const q = useApi(['events', hours], (api, env) => api.events(env, Number(hours) * 3600), { live: true });
  const shown = (q.data ?? []).filter((e) => !/^exec_/.test(e.Action));
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Chips
        value={hours}
        onChange={setHours}
        options={[
          { key: '1', label: 'Last hour' },
          { key: '6', label: '6 hours' },
          { key: '24', label: '24 hours' },
        ]}
      />
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.data && shown.length === 0 && <Empty icon="pulse-outline" title="Quiet" message="Nothing happened in this time." />}
      {shown.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {shown.slice(0, 300).map((e, i, all) => {
            const name = e.Actor.Attributes?.name ?? e.Actor.Attributes?.image ?? shortId(e.Actor.ID);
            return (
              <Row
                key={`${e.timeNano}${i}`}
                last={i === all.length - 1}
                left={<IconTile icon={icons[e.Type] ?? 'ellipse'} tone={tone(e.Action)} size={30} />}
                title={
                  <T weight="500" lines={1}>
                    {name}
                  </T>
                }
                subtitle={`${e.Type} · ${ago(e.time)}`}
                right={<Badge label={e.Action.split(':')[0]} tone={tone(e.Action)} />}
              />
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
