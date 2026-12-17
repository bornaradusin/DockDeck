import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useApi, useClient, useEnvId } from '../../api/hooks';
import { LogLine, containerName, cpuPercent, memoryUsed } from '../../api/portainer';
import { ContainerDetail } from '../../api/types';
import { stateTone, useContainerActions } from '../../lib/containerActions';
import { showError, success, tap } from '../../lib/feedback';
import { ago, bytes, dateTime, percent, shortId } from '../../lib/format';
import { AreaChart } from '../../ui/Chart';
import { Badge, Button, Card, Chips, Code, Empty, ErrorBox, Field, IconButton, KeyValue, Loading, Row, Screen, SearchBar, SectionTitle, Segmented, T, useSheet } from '../../ui/kit';
import { mono, radius, space, usePalette } from '../../ui/theme';

type Tab = 'overview' | 'logs' | 'stats' | 'details';

export default function ContainerScreen() {
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const p = usePalette();
  const [tab, setTab] = useState<Tab>(params.tab === 'logs' || params.tab === 'stats' || params.tab === 'details' ? params.tab : 'overview');
  const q = useApi(['container', params.id], (api, env) => api.container(env, params.id), { live: true });
  const { actions, busy } = useContainerActions();
  const { open, sheet } = useSheet();
  const c = q.data;
  const name = c ? containerName(c) : '';
  const summary = c ? { Id: c.Id, State: c.State.Status, Name: c.Name } : null;

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <Stack.Screen
        options={{
          title: name,
          headerRight: () => (summary ? <IconButton icon="ellipsis-horizontal-circle" onPress={() => open(name, actions(summary, () => router.back()), c?.Config.Image)} /> : null),
        }}
      />
      <View style={{ paddingHorizontal: space.lg, paddingBottom: 8 }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'logs', label: 'Logs' },
            { key: 'stats', label: 'Stats' },
            { key: 'details', label: 'Details' },
          ]}
        />
      </View>
      {q.isLoading ? (
        <Loading />
      ) : q.error || !c ? (
        <ErrorBox error={q.error ?? 'Not found'} onRetry={() => q.refetch()} />
      ) : tab === 'overview' ? (
        <Overview c={c} busy={busy} onAction={(label) => actions(summary!, () => router.back()).find((a) => a.label === label)?.onPress()} onRefresh={() => q.refetch()} />
      ) : tab === 'logs' ? (
        <Logs id={c.Id} name={name} />
      ) : tab === 'stats' ? (
        <Stats id={c.Id} running={c.State.Running} />
      ) : (
        <Details c={c} />
      )}
      {sheet}
    </View>
  );
}

function Overview({ c, busy, onAction, onRefresh }: { c: ContainerDetail; busy: boolean; onAction: (label: string) => void; onRefresh: () => void }) {
  const p = usePalette();
  const status = c.State.Health ? `${c.State.Status} (${c.State.Health.Status})` : c.State.Status;
  const tone = stateTone({ State: c.State.Status, Status: c.State.Health ? `(${c.State.Health.Status})` : c.State.ExitCode ? 'Exited (1)' : 'Exited (0)' });
  const running = c.State.Running;
  const ports = Object.entries(c.NetworkSettings.Ports ?? {}).flatMap(([inside, binds]) => (binds ?? []).map((b) => `${b.HostIp && b.HostIp !== '0.0.0.0' ? `${b.HostIp}:` : ''}${b.HostPort} → ${inside}`));
  const uniquePorts = [...new Set(ports)];
  const stack = c.Config.Labels?.['com.docker.compose.project'];
  return (
    <Screen onRefresh={onRefresh}>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Badge label={status} tone={tone} icon={running ? 'pulse' : 'stop'} />
          <T size={13} dim>
            {running ? `up since ${ago(c.State.StartedAt)}` : c.State.FinishedAt.startsWith('0001') ? 'never started' : `stopped ${ago(c.State.FinishedAt)}`}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {running ? (
            <Button title="Stop" icon="stop" tone="amber" variant="soft" small style={{ flex: 1 }} loading={busy} onPress={() => onAction('Stop')} />
          ) : (
            <Button title="Start" icon="play" tone="green" variant="soft" small style={{ flex: 1 }} loading={busy} onPress={() => onAction('Start')} />
          )}
          <Button title="Restart" icon="refresh" variant="soft" small style={{ flex: 1 }} disabled={busy} onPress={() => onAction('Restart')} />
          <Button title="Recreate" icon="construct" variant="soft" tone="blue" small style={{ flex: 1 }} disabled={busy} onPress={() => onAction('Recreate')} />
        </View>
      </Card>
      <Card>
        <KeyValue k="Image" v={c.Config.Image} mono />
        <KeyValue k="Container ID" v={shortId(c.Id)} mono />
        {stack && (
          <Row title="Stack" right={<T weight="600" color={p.accent}>{stack}</T>} />
        )}
        <KeyValue k="Created" v={dateTime(c.Created)} />
        <KeyValue k="Restart policy" v={c.HostConfig.RestartPolicy?.Name || 'no'} />
        <KeyValue k="Restarts" v={String(c.RestartCount)} />
        {!running && <KeyValue k="Exit code" v={String(c.State.ExitCode)} />}
        <KeyValue k="Network mode" v={c.HostConfig.NetworkMode ?? '–'} last />
      </Card>
      {uniquePorts.length > 0 && (
        <>
          <SectionTitle title="Ports" />
          <Card>
            {uniquePorts.map((pt, i) => (
              <KeyValue key={pt} k={pt.split(' → ')[1]} v={pt.split(' → ')[0]} mono last={i === uniquePorts.length - 1} />
            ))}
          </Card>
        </>
      )}
      {c.State.Health?.Log?.length ? (
        <>
          <SectionTitle title="Health checks" />
          <Card>
            {c.State.Health.Log.slice(-3)
              .reverse()
              .map((h, i, all) => (
                <Row
                  key={h.Start}
                  last={i === all.length - 1}
                  title={<T size={13} mono lines={3}>{h.Output.trim() || '(no output)'}</T>}
                  subtitle={ago(h.Start)}
                  right={<Badge label={h.ExitCode === 0 ? 'Passed' : 'Failed'} tone={h.ExitCode === 0 ? 'green' : 'red'} />}
                />
              ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Logs({ id, name }: { id: string; name: string }) {
  const p = usePalette();
  const api = useClient();
  const env = useEnvId();
  const [lines, setLines] = useState<LogLine[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [follow, setFollow] = useState(true);
  const [tail, setTail] = useState<'200' | '1000' | '5000'>('1000');
  const [search, setSearch] = useState('');
  const [times, setTimes] = useState(false);
  const [wrap, setWrap] = useState(true);
  const list = useRef<FlatList<LogLine>>(null);
  const last = useRef<number>(0);

  // The first load, then every 2 s only what came since (Docker's "since", in seconds).
  useEffect(() => {
    if (!api || env === null) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async (first: boolean) => {
      try {
        const now = Math.floor(Date.now() / 1000);
        const got = await api.logs(env, id, first ? { tail: Number(tail) } : { tail: 5000, since: last.current });
        last.current = now;
        if (stop) return;
        setError(null);
        setLines((old) => {
          const next = first ? got : dedupe(old, got);
          return next.length > 20000 ? next.slice(-20000) : next;
        });
      } catch (e) {
        if (!stop) setError(e);
      }
      if (!stop && follow) timer = setTimeout(() => load(false), 2000);
    };
    load(lines.length === 0 || last.current === 0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, env, id, tail, follow]);


  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return s ? lines.filter((l) => l.text.toLowerCase().includes(s)) : lines;
  }, [lines, search]);

  useEffect(() => {
    if (follow && !search && shown.length) setTimeout(() => list.current?.scrollToEnd({ animated: false }), 50);
  }, [shown.length, follow, search]);

  const share = async () => {
    try {
      const file = new File(Paths.cache, `${name}-logs.txt`);
      file.write(lines.map((l) => `${l.time ?? ''} ${l.text}`).join('\n'));
      await Sharing.shareAsync(file.uri, { mimeType: 'text/plain' });
    } catch (e) {
      showError(e);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space.lg, gap: 8, paddingBottom: 8 }}>
        <SearchBar value={search} onChange={setSearch} placeholder="Search the log" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Chips
            value={tail}
            onChange={(t) => {
              last.current = 0;
              setLines([]);
              setTail(t);
            }}
            options={[
              { key: '200', label: '200' },
              { key: '1000', label: '1k' },
              { key: '5000', label: '5k' },
            ]}
          />
          <View style={{ flex: 1 }} />
          <IconButton icon={times ? 'time' : 'time-outline'} onPress={() => setTimes(!times)} />
          <IconButton icon={wrap ? 'return-down-back' : 'arrow-forward'} onPress={() => setWrap(!wrap)} />
          <IconButton icon="copy-outline" onPress={() => Clipboard.setStringAsync(shown.map((l) => l.text).join('\n')).then(success)} />
          <IconButton icon="share-outline" onPress={share} />
          <IconButton icon={follow ? 'pause-circle' : 'play-circle'} color={follow ? p.green : p.textDim} onPress={() => setFollow(!follow)} />
        </View>
      </View>
      {error ? <ErrorBox error={error} /> : null}
      <FlatList
        ref={list}
        data={shown}
        keyExtractor={(_, i) => String(i)}
        style={{ flex: 1, backgroundColor: p.dark ? '#06080C' : '#0E1116', marginHorizontal: space.md, borderRadius: radius.lg }}
        contentContainerStyle={{ padding: 10, paddingBottom: 40 }}
        initialNumToRender={60}
        windowSize={11}
        onScrollBeginDrag={() => follow && setFollow(false)}
        horizontal={false}
        ListEmptyComponent={<T faint style={{ padding: 20, textAlign: 'center' }}>{search ? 'No line matches.' : 'No log lines yet.'}</T>}
        renderItem={({ item }) => (
          <Text
            selectable
            numberOfLines={wrap ? undefined : 1}
            style={{ fontFamily: mono, fontSize: 11.5, lineHeight: 16, color: item.stream === 'err' ? '#FF8A95' : /\b(error|fatal|panic|exception)\b/i.test(item.text) ? '#FF8A95' : /\bwarn(ing)?\b/i.test(item.text) ? '#FFCB6B' : '#D5DCE8' }}>
            {times && item.time ? <Text style={{ color: '#5F6B82' }}>{item.time.slice(11, 19)} </Text> : null}
            {item.text}
          </Text>
        )}
      />
      {!follow && (
        <Pressable
          onPress={() => {
            tap();
            setFollow(true);
          }}
          style={{ position: 'absolute', bottom: 30, alignSelf: 'center', backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Ionicons name="arrow-down" size={15} color="#fff" />
          <T size={13} weight="700" color="#fff">
            Follow
          </T>
        </Pressable>
      )}
    </View>
  );
}

function dedupe(old: LogLine[], got: LogLine[]): LogLine[] {
  if (!got.length) return old;
  // "since" is in whole seconds, so the last second's lines may come again.
  const tail = new Set(old.slice(-300).map((l) => `${l.time}|${l.text}`));
  return [...old, ...got.filter((l) => !tail.has(`${l.time}|${l.text}`))];
}

function Stats({ id, running }: { id: string; running: boolean }) {
  const p = usePalette();
  const [hist, setHist] = useState<{ cpu: number; mem: number; rx: number; tx: number; t: number }[]>([]);
  const q = useApi(['stats', id], (api, env) => api.stats(env, id), { interval: 3000, enabled: running });
  const top = useApi(['top', id], (api, env) => api.top(env, id), { interval: 10000, enabled: running });
  // Each new reading is added to the history while rendering (React's "adjust state on change").
  const [seen, setSeen] = useState(q.data);
  if (q.data !== seen) {
    setSeen(q.data);
    const s = q.data;
    if (s) {
      const nets = Object.values(s.networks ?? {});
      setHist((h) => [...h.slice(-59), { cpu: cpuPercent(s), mem: memoryUsed(s), rx: nets.reduce((a, n) => a + n.rx_bytes, 0), tx: nets.reduce((a, n) => a + n.tx_bytes, 0), t: Date.parse(s.read) || Date.now() }]);
    }
  }
  if (!running) return <Empty icon="speedometer-outline" title="Not running" message="Start the container to see its stats." />;
  if (q.error) return <ErrorBox error={q.error} />;
  const s = q.data;
  const nowH = hist[hist.length - 1];
  const limit = s?.memory_stats.limit ?? 0;
  const rate = (k: 'rx' | 'tx') =>
    hist.slice(1).map((h, i) => Math.max(0, (h[k] - hist[i][k]) / Math.max(1, (h.t - hist[i].t) / 1000)));
  const rx = rate('rx');
  const tx = rate('tx');
  const io = (s?.blkio_stats?.io_service_bytes_recursive ?? []).reduce(
    (a, e) => ({ read: a.read + (/read/i.test(e.op) ? e.value : 0), write: a.write + (/write/i.test(e.op) ? e.value : 0) }),
    { read: 0, write: 0 },
  );
  return (
    <Screen>
      {!s && <Loading label="Reading stats…" />}
      {s && (
        <>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T weight="700">CPU</T>
              <T weight="700" color={p.accent}>
                {percent(nowH?.cpu ?? 0)}
              </T>
            </View>
            <AreaChart values={hist.map((h) => h.cpu)} max={100 * (s.cpu_stats.online_cpus ?? 1) >= 100 ? undefined : 100} color={p.accent} />
          </Card>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T weight="700">Memory</T>
              <T weight="700" color={p.green}>
                {bytes(nowH?.mem)} {limit ? `of ${bytes(limit)}` : ''}
              </T>
            </View>
            <AreaChart values={hist.map((h) => h.mem)} color={p.green} />
          </Card>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T weight="700">Network</T>
              <T size={13} dim>
                ↓ {bytes(rx[rx.length - 1] ?? 0)}/s · ↑ {bytes(tx[tx.length - 1] ?? 0)}/s
              </T>
            </View>
            <AreaChart values={rx} color={p.blue} height={50} />
            <AreaChart values={tx} color={p.amber} height={50} />
          </Card>
          <Card>
            <KeyValue k="Processes" v={String(s.pids_stats?.current ?? '–')} />
            <KeyValue k="Disk read" v={bytes(io.read)} />
            <KeyValue k="Disk written" v={bytes(io.write)} />
            <KeyValue k="Received in total" v={bytes(nowH?.rx)} />
            <KeyValue k="Sent in total" v={bytes(nowH?.tx)} last />
          </Card>
          {top.data && (
            <>
              <SectionTitle title="Processes" />
              <Card style={{ paddingVertical: 6 }}>
                {top.data.Processes.slice(0, 30).map((proc, i, all) => {
                  const cmd = proc[top.data!.Titles.indexOf('CMD')] ?? proc[proc.length - 1];
                  const pid = proc[top.data!.Titles.indexOf('PID')] ?? '';
                  return (
                    <Row key={`${pid}${i}`} last={i === all.length - 1} title={<T size={13} mono lines={1}>{cmd}</T>} right={<T size={12} faint mono>{pid}</T>} />
                  );
                })}
              </Card>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

function Details({ c }: { c: ContainerDetail }) {
  const [rename, setRename] = useState(containerName(c));
  const { rename: doRename } = useContainerActions();
  const [showEnv, setShowEnv] = useState(false);
  const env = c.Config.Env ?? [];
  const labels = Object.entries(c.Config.Labels ?? {});
  return (
    <Screen>
      <SectionTitle title="Environment" action={<Button title={showEnv ? 'Hide values' : 'Show values'} small variant="ghost" onPress={() => setShowEnv(!showEnv)} />} />
      <Card>
        {env.length === 0 && <T dim>None</T>}
        {env.map((e, i) => {
          const at = e.indexOf('=');
          const k = at < 0 ? e : e.slice(0, at);
          const v = at < 0 ? '' : e.slice(at + 1);
          return <KeyValue key={k + i} k={k} v={showEnv ? v : v ? '••••••' : ''} mono last={i === env.length - 1} />;
        })}
      </Card>
      <SectionTitle title="Volumes and mounts" />
      <Card>
        {c.Mounts.length === 0 && <T dim>None</T>}
        {c.Mounts.map((m, i) => (
          <Row
            key={m.Destination}
            last={i === c.Mounts.length - 1}
            title={<T size={14} mono lines={1}>{m.Destination}</T>}
            subtitle={`${m.Type === 'volume' ? `volume ${m.Name}` : m.Source}${m.RW ? '' : ' · read-only'}`}
            onPress={m.Type === 'volume' && m.Name ? () => router.push({ pathname: '/volume/[name]', params: { name: m.Name! } }) : undefined}
            chevron={m.Type === 'volume'}
          />
        ))}
      </Card>
      <SectionTitle title="Networks" />
      <Card>
        {Object.entries(c.NetworkSettings.Networks).map(([n, net], i, all) => (
          <Row
            key={n}
            last={i === all.length - 1}
            title={n}
            subtitle={`${net.IPAddress || 'no address'}${net.Gateway ? ` · gateway ${net.Gateway}` : ''}`}
            chevron
            onPress={() => router.push({ pathname: '/network/[id]', params: { id: net.NetworkID } })}
          />
        ))}
      </Card>
      <SectionTitle title="Command" />
      <Code>{[...(c.Config.Entrypoint ?? []), ...(c.Config.Cmd ?? [])].join(' ') || '(image default)'}</Code>
      {labels.length > 0 && (
        <>
          <SectionTitle title="Labels" />
          <Card>
            {labels.map(([k, v], i) => (
              <View key={k} style={{ paddingVertical: 7, gap: 2 }}>
                <T size={12} dim mono>
                  {k}
                </T>
                <T size={13} mono selectable>
                  {v}
                </T>
                {i < labels.length - 1 && null}
              </View>
            ))}
          </Card>
        </>
      )}
      <SectionTitle title="Rename" />
      <Card style={{ gap: 10 }}>
        <Field value={rename} onChangeText={setRename} />
        <Button
          title="Rename"
          small
          variant="soft"
          loading={doRename.isPending}
          disabled={!rename.trim() || rename === containerName(c)}
          onPress={() => doRename.mutateAsync({ id: c.Id, name: rename.trim() }).then(success, (e) => showError(e))}
        />
      </Card>
    </Screen>
  );
}
