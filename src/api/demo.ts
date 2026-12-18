// DockDeck's demo server: a made-up home lab that answers the requests the app makes to Portainer,
// so the app can be tried (and its screenshots taken) without a server. Nothing leaves the phone.
// Starting, stopping and removing things changes this in-memory lab until the app is closed.
import type {
  ContainerDetail,
  ContainerStats,
  ContainerSummary,
  DockerEvent,
  Environment,
  ImageSummary,
  Network,
  Stack,
  Template,
  Volume,
} from './types';

export const DEMO_URL = 'demo://dockdeck';

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const now = () => Math.floor(Date.now() / 1000);
const hours = (h: number) => now() - h * 3600;
const iso = (t: number) => new Date(t * 1000).toISOString();
const hex = (seed: string, len = 64) => {
  let h = 2166136261;
  let out = '';
  while (out.length < len) {
    for (const c of seed + out.length) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, len);
};

type Spec = {
  name: string;
  image: string;
  stack?: string;
  state?: 'running' | 'exited' | 'paused';
  health?: 'healthy' | 'unhealthy';
  up: number; // hours
  ports?: [number, number][];
  cpu: number; // typical %
  mem: number; // MB
  env?: string[];
  mounts?: [string, string][]; // volume or host path, container path
  network?: string;
  log: string[];
};

const specs: Spec[] = [
  { name: 'traefik', image: 'traefik:v3.4', stack: 'proxy', health: 'healthy', up: 412, ports: [[80, 80], [443, 443]], cpu: 0.6, mem: 58, network: 'proxy', mounts: [['/var/run/docker.sock', '/var/run/docker.sock'], ['traefik-certs', '/letsencrypt']], log: ['Configuration loaded from flags.', 'Starting provider *docker.Provider', 'Server responded with a certificate for nas.home.example', 'Router jellyfin@docker serving on websecure'] },
  { name: 'portainer', image: 'portainer/portainer-ce:2.33.0', state: 'running', up: 412, ports: [[9443, 9443], [9000, 9000]], cpu: 0.3, mem: 74, mounts: [['portainer_data', '/data'], ['/var/run/docker.sock', '/var/run/docker.sock']], log: ['starting Portainer | version=2.33.0', 'starting HTTPS server | bind_address=:9443', 'starting HTTP server | bind_address=:9000'] },
  { name: 'jellyfin', image: 'jellyfin/jellyfin:10.11.4', stack: 'media', health: 'healthy', up: 96, ports: [[8096, 8096]], cpu: 18.4, mem: 1420, network: 'media', env: ['TZ=Europe/Dublin', 'JELLYFIN_PublishedServerUrl=https://jellyfin.home.example'], mounts: [['jellyfin-config', '/config'], ['/srv/media', '/media']], log: ['[INF] Main: Jellyfin version: 10.11.4', '[INF] App: Transcoding with hardware acceleration (VAAPI)', '[INF] Playback: User Sam started playing "The Expanse - S02E05"', '[INF] TaskManager: Scan Media Library Completed after 0 minute(s) and 41 seconds'] },
  { name: 'sonarr', image: 'lscr.io/linuxserver/sonarr:4.0.15', stack: 'media', up: 96, ports: [[8989, 8989]], cpu: 1.2, mem: 236, network: 'media', env: ['PUID=1000', 'PGID=1000', 'TZ=Europe/Dublin'], mounts: [['sonarr-config', '/config'], ['/srv/media/tv', '/tv']], log: ['[Info] RssSyncService: RSS Sync Completed. Reports found: 75, Reports grabbed: 1', '[Info] DownloadDecisionMaker: Processing 75 releases', '[Info] EpisodeImport: Imported "Severance S02E04" (1080p WEB-DL)'] },
  { name: 'radarr', image: 'lscr.io/linuxserver/radarr:5.27.5', stack: 'media', up: 96, ports: [[7878, 7878]], cpu: 0.9, mem: 214, network: 'media', env: ['PUID=1000', 'PGID=1000', 'TZ=Europe/Dublin'], mounts: [['radarr-config', '/config'], ['/srv/media/movies', '/movies']], log: ['[Info] RssSyncService: RSS Sync Completed. Reports found: 100, Reports grabbed: 0', '[Info] RefreshMovieService: Updating info for Dune: Part Two'] },
  { name: 'prowlarr', image: 'lscr.io/linuxserver/prowlarr:2.0.5', stack: 'media', up: 96, ports: [[9696, 9696]], cpu: 0.4, mem: 142, network: 'media', log: ['[Info] IndexerStatusCheck: All indexers available', '[Info] ApplicationService: Synced indexers to Sonarr, Radarr'] },
  { name: 'qbittorrent', image: 'lscr.io/linuxserver/qbittorrent:5.1.2', stack: 'media', up: 96, ports: [[8080, 8080]], cpu: 4.7, mem: 388, network: 'media', log: ['WebUI will be started shortly after internal preparations.', '(N) Successfully listening on IP. Port: TCP/6881', '(N) Torrent download finished. Torrent: "ubuntu-24.04.3-desktop-amd64.iso"'] },
  { name: 'homeassistant', image: 'ghcr.io/home-assistant/home-assistant:2025.12', stack: 'smart-home', up: 31, ports: [[8123, 8123]], cpu: 3.1, mem: 612, network: 'host', env: ['TZ=Europe/Dublin'], mounts: [['ha-config', '/config']], log: ['INFO (MainThread) [homeassistant.bootstrap] Home Assistant initialized in 14.2s', 'INFO (MainThread) [homeassistant.components.mqtt] Connected to MQTT server mosquitto:1883', 'WARNING (MainThread) [homeassistant.components.sensor] Updating sensor.garden_temperature took longer than the scheduled interval'] },
  { name: 'mosquitto', image: 'eclipse-mosquitto:2.0.22', stack: 'smart-home', up: 31, ports: [[1883, 1883]], cpu: 0.1, mem: 9, log: ['mosquitto version 2.0.22 running', 'New client connected from 172.20.0.4 as homeassistant', 'New client connected from 172.20.0.5 as zigbee2mqtt'] },
  { name: 'zigbee2mqtt', image: 'koenkk/zigbee2mqtt:2.6.3', stack: 'smart-home', health: 'unhealthy', up: 31, ports: [[8081, 8080]], cpu: 0.8, mem: 128, log: ['[info] z2m: Starting Zigbee2MQTT version 2.6.3', '[error] z2m: Adapter disconnected, retrying in 10s', '[warning] z2m: Device "kitchen_motion" did not respond to ping', '[error] z2m: Failed to ping adapter (Timeout)'] },
  { name: 'nextcloud', image: 'nextcloud:32-apache', stack: 'cloud', health: 'healthy', up: 220, ports: [[8443, 80]], cpu: 2.2, mem: 486, network: 'cloud', env: ['MYSQL_HOST=nextcloud-db', 'REDIS_HOST=nextcloud-redis', 'NEXTCLOUD_TRUSTED_DOMAINS=cloud.home.example'], mounts: [['nextcloud-data', '/var/www/html']], log: ['AH00558: apache2: Could not reliably determine the server\'s fully qualified domain name', '"GET /status.php HTTP/1.1" 200 1132', '"PROPFIND /remote.php/dav/files/sam/ HTTP/1.1" 207 2210'] },
  { name: 'nextcloud-db', image: 'mariadb:11.8', stack: 'cloud', health: 'healthy', up: 220, cpu: 0.7, mem: 312, network: 'cloud', env: ['MARIADB_DATABASE=nextcloud', 'MARIADB_USER=nextcloud', 'MARIADB_PASSWORD=••••••••'], mounts: [['nextcloud-db', '/var/lib/mysql']], log: ['[Note] mariadbd: ready for connections.', "[Note] InnoDB: Buffer pool(s) load completed"] },
  { name: 'nextcloud-redis', image: 'redis:8.2-alpine', stack: 'cloud', up: 220, cpu: 0.2, mem: 14, network: 'cloud', log: ['Ready to accept connections tcp', 'DB saved on disk'] },
  { name: 'grafana', image: 'grafana/grafana:12.3.0', stack: 'monitoring', up: 140, ports: [[3000, 3000]], cpu: 0.5, mem: 118, network: 'monitoring', mounts: [['grafana-data', '/var/lib/grafana']], log: ['logger=http.server msg="HTTP Server Listen" address=[::]:3000', 'logger=ngalert.scheduler msg="Evaluating rules" count=12'] },
  { name: 'prometheus', image: 'prom/prometheus:v3.7.3', stack: 'monitoring', up: 140, ports: [[9090, 9090]], cpu: 1.8, mem: 402, network: 'monitoring', mounts: [['prometheus-data', '/prometheus']], log: ['msg="Server is ready to receive web requests."', 'msg="Completed loading of configuration file" filename=/etc/prometheus/prometheus.yml', 'msg="Head GC completed" duration=41.2ms'] },
  { name: 'node-exporter', image: 'prom/node-exporter:v1.10.2', stack: 'monitoring', up: 140, cpu: 0.3, mem: 21, network: 'monitoring', log: ['msg="Listening on" address=[::]:9100'] },
  { name: 'uptime-kuma', image: 'louislam/uptime-kuma:2', up: 0, state: 'exited', ports: [[3001, 3001]], cpu: 0, mem: 0, log: ['[SERVER] INFO: Shutdown requested', '[SERVER] INFO: Stopped'] },
  { name: 'watchtower', image: 'containrrr/watchtower:1.7.1', state: 'exited', up: 0, cpu: 0, mem: 0, log: ['level=info msg="Session done" Failed=0 Scanned=17 Updated=2', 'level=info msg="Waiting for the notification goroutine to finish"'] },
];

// The second machine in the demo: a small Raspberry Pi with its own few containers.
const piSpecs: Spec[] = [
  { name: 'restic-backup', image: 'mazzolino/restic:1.8', stack: 'backup', up: 210, cpu: 6.5, mem: 180, mounts: [['/srv/backup', '/data']], log: ['Checking configured repository', 'snapshot 3f9a21c7 saved', 'Files: 214 new, 1832 changed, 412907 unmodified', 'Backup done in 0:04:12'] },
  { name: 'syncthing', image: 'syncthing/syncthing:2.0', stack: 'backup', health: 'healthy', up: 210, ports: [[8384, 8384]], cpu: 2.1, mem: 96, mounts: [['/srv/sync', '/var/syncthing']], log: ['INFO: Completed initial scan of sendreceive folder "Photos"', 'INFO: Established secure connection to laptop at 192.168.1.31:22000'] },
  { name: 'pihole', image: 'pihole/pihole:2025.11.0', up: 610, ports: [[53, 53], [8080, 80]], cpu: 0.8, mem: 124, log: ['INFO: FTL started', 'INFO: Blocking status is enabled', 'INFO: Gravity database updated: 181,402 domains'] },
];
const PI = { cores: 4, memory: 8 * GB };

type Live = Spec & { id: string; state: 'running' | 'exited' | 'paused'; started: number };

let lab: { containers: Live[]; pi: Live[]; stacks: Stack[]; volumes: Volume[]; networks: Network[]; images: ImageSummary[] } | null = null;

function build() {
  const containers: Live[] = specs.map((s) => ({ ...s, id: hex(s.name), state: s.state ?? 'running', started: hours(s.up || 30) }));
  const stackNames = ['proxy', 'media', 'smart-home', 'cloud', 'monitoring'];
  const stacks: Stack[] = stackNames.map((name, i) => ({
    Id: i + 1,
    Name: name,
    Type: 2,
    EndpointId: 1,
    Status: 1,
    Env: name === 'media' ? [{ name: 'TZ', value: 'Europe/Dublin' }, { name: 'MEDIA_ROOT', value: '/srv/media' }, { name: 'PUID', value: '1000' }] : name === 'cloud' ? [{ name: 'DOMAIN', value: 'cloud.home.example' }] : [],
    CreationDate: hours(24 * (60 - i * 9)),
    UpdateDate: hours(24 * (3 + i)),
    CreatedBy: 'admin',
    UpdatedBy: 'admin',
    GitConfig: name === 'monitoring' ? { URL: 'https://github.com/example/homelab', ReferenceName: 'refs/heads/main', ConfigFilePath: 'monitoring/compose.yaml', ConfigHash: hex('git', 40) } : null,
  }));
  stacks.push({ Id: 6, Name: 'paperless', Type: 2, EndpointId: 1, Status: 2, Env: [], CreationDate: hours(24 * 20), UpdateDate: hours(24 * 9), CreatedBy: 'admin' });
  const volNames = ['portainer_data', 'traefik-certs', 'jellyfin-config', 'sonarr-config', 'radarr-config', 'ha-config', 'nextcloud-data', 'nextcloud-db', 'grafana-data', 'prometheus-data', 'paperless-media'];
  const volumes: Volume[] = volNames.map((n, i) => ({
    Name: n,
    Driver: 'local',
    Mountpoint: `/var/lib/docker/volumes/${n}/_data`,
    CreatedAt: iso(hours(24 * (40 - i * 3))),
    Labels: n.includes('-') && !n.startsWith('paperless') ? { 'com.docker.compose.project': stackFor(n) } : null,
    Scope: 'local',
    UsageData: { Size: [12, 1, 2400, 180, 160, 640, 182000, 2900, 90, 8800, 0][i] * MB, RefCount: n === 'paperless-media' ? 0 : 1 },
  }));
  const net = (name: string, subnet: string, members: string[]): Network => ({
    Id: hex(`net-${name}`),
    Name: name,
    Driver: name === 'host' ? 'host' : name === 'none' ? 'null' : 'bridge',
    Scope: 'local',
    Internal: false,
    Attachable: false,
    Created: iso(hours(24 * 50)),
    IPAM: subnet ? { Config: [{ Subnet: subnet, Gateway: subnet.replace(/0\/\d+$/, '1') }] } : { Config: [] },
    Containers: Object.fromEntries(
      members.map((m, i) => {
        const c = containers.find((x) => x.name === m)!;
        return [c.id, { Name: m, IPv4Address: subnet ? `${subnet.replace(/0\/\d+$/, String(i + 2))}/${subnet.split('/')[1]}` : '', MacAddress: `02:42:ac:${(i + 16).toString(16)}:00:0${i + 2}` }];
      }),
    ),
    Labels: {},
  });
  const networks: Network[] = [
    net('bridge', '172.17.0.0/16', ['portainer']),
    net('host', '', ['homeassistant']),
    net('none', '', []),
    net('proxy', '172.18.0.0/16', ['traefik']),
    net('media', '172.19.0.0/16', ['jellyfin', 'sonarr', 'radarr', 'prowlarr', 'qbittorrent']),
    net('cloud', '172.21.0.0/16', ['nextcloud', 'nextcloud-db', 'nextcloud-redis']),
    net('monitoring', '172.22.0.0/16', ['grafana', 'prometheus', 'node-exporter']),
  ];
  const imageTags = [...new Set(specs.map((s) => s.image))];
  const sizes = [178, 412, 1530, 214, 220, 190, 205, 1790, 18, 410, 1320, 412, 41, 640, 330, 26, 470, 17];
  const images: ImageSummary[] = imageTags.map((tag, i) => ({
    Id: `sha256:${hex(`img-${tag}`)}`,
    RepoTags: [tag],
    RepoDigests: [`${tag.split(':')[0]}@sha256:${hex(`dig-${tag}`)}`],
    Created: hours(24 * (5 + i * 2)),
    Size: (sizes[i] ?? 120) * MB,
    Containers: specs.filter((s) => s.image === tag).length,
  }));
  images.push({ Id: `sha256:${hex('old-jellyfin')}`, RepoTags: ['jellyfin/jellyfin:10.11.3'], RepoDigests: [], Created: hours(24 * 30), Size: 1510 * MB, Containers: 0 });
  images.push({ Id: `sha256:${hex('dangling')}`, RepoTags: null, RepoDigests: [], Created: hours(24 * 41), Size: 96 * MB, Containers: 0 });
  const pi: Live[] = piSpecs.map((s) => ({ ...s, id: hex(s.name), state: s.state ?? 'running', started: hours(s.up) }));
  return { containers, pi, stacks, volumes, networks, images };
}

function stackFor(volume: string) {
  if (/jellyfin|sonarr|radarr/.test(volume)) return 'media';
  if (/nextcloud/.test(volume)) return 'cloud';
  if (/grafana|prometheus/.test(volume)) return 'monitoring';
  if (/traefik/.test(volume)) return 'proxy';
  if (/ha-/.test(volume)) return 'smart-home';
  return 'demo';
}

function state() {
  if (!lab) lab = build();
  return lab;
}

function status(c: Live) {
  if (c.state === 'exited') return `Exited (0) ${Math.max(1, Math.round((now() - c.started) / 3600))} hours ago`;
  if (c.state === 'paused') return 'Up (Paused)';
  const h = Math.round((now() - c.started) / 3600);
  const up = h >= 48 ? `${Math.round(h / 24)} days` : h >= 1 ? `${h} hours` : 'Less than a second';
  return `Up ${up}${c.health ? ` (${c.health})` : ''}`;
}

const labels = (c: Live): Record<string, string> =>
  c.stack ? { 'com.docker.compose.project': c.stack, 'com.docker.compose.service': c.name.replace(`${c.stack}-`, '') } : {};

function summary(c: Live): ContainerSummary {
  return {
    Id: c.id,
    Names: [`/${c.name}`],
    Image: c.image,
    ImageID: `sha256:${hex(`img-${c.image}`)}`,
    Command: '/init',
    Created: c.started - 600,
    State: c.state,
    Status: status(c),
    Ports: (c.ports ?? []).map(([pub, priv]) => ({ IP: '0.0.0.0', PrivatePort: priv, PublicPort: c.state === 'running' ? pub : undefined, Type: 'tcp' })),
    Labels: labels(c),
    Mounts: (c.mounts ?? []).map(([src, dst]) => ({ Type: src.startsWith('/') ? 'bind' : 'volume', Name: src.startsWith('/') ? undefined : src, Source: src.startsWith('/') ? src : `/var/lib/docker/volumes/${src}/_data`, Destination: dst })),
  };
}

function detail(c: Live): ContainerDetail {
  const nets = state().networks.filter((n) => n.Containers?.[c.id]);
  return {
    Id: c.id,
    Name: `/${c.name}`,
    Created: iso(c.started - 600),
    Image: `sha256:${hex(`img-${c.image}`)}`,
    RestartCount: c.health === 'unhealthy' ? 3 : 0,
    State: {
      Status: c.state,
      Running: c.state !== 'exited',
      Paused: c.state === 'paused',
      Restarting: false,
      ExitCode: 0,
      StartedAt: iso(c.started),
      FinishedAt: c.state === 'exited' ? iso(c.started + 3600) : '0001-01-01T00:00:00Z',
      Health: c.health
        ? {
            Status: c.health,
            FailingStreak: c.health === 'unhealthy' ? 4 : 0,
            Log: [{ Start: iso(now() - 30), ExitCode: c.health === 'unhealthy' ? 1 : 0, Output: c.health === 'unhealthy' ? 'Error: Adapter not responding' : 'OK' }],
          }
        : undefined,
    },
    Config: {
      Image: c.image,
      Hostname: c.id.slice(0, 12),
      Env: [...(c.env ?? []), 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'],
      Cmd: null,
      Entrypoint: ['/init'],
      Labels: { ...labels(c), 'org.opencontainers.image.source': `https://github.com/${c.image.split(':')[0].split('/').slice(-2).join('/')}` },
      Tty: false,
      WorkingDir: '/',
    },
    HostConfig: {
      RestartPolicy: { Name: 'unless-stopped', MaximumRetryCount: 0 },
      PortBindings: Object.fromEntries((c.ports ?? []).map(([pub, priv]) => [`${priv}/tcp`, [{ HostIp: '', HostPort: String(pub) }]])),
      NetworkMode: c.network ?? 'bridge',
      Privileged: false,
      Memory: c.name === 'jellyfin' ? 4 * GB : 0,
      NanoCpus: 0,
    },
    Mounts: summary(c).Mounts!.map((m) => ({ ...m, Mode: '', RW: true })),
    NetworkSettings: {
      Networks: Object.fromEntries(nets.map((n) => [n.Name, { IPAddress: n.Containers![c.id].IPv4Address.split('/')[0], Gateway: n.IPAM?.Config?.[0]?.Gateway ?? '', MacAddress: n.Containers![c.id].MacAddress, NetworkID: n.Id }])),
      Ports: Object.fromEntries((c.ports ?? []).map(([pub, priv]) => [`${priv}/tcp`, [{ HostIp: '0.0.0.0', HostPort: String(pub) }]])),
    },
  };
}

// Running totals so CPU and network read as live from one reading to the next.
const counters = new Map<string, { cpu: number; sys: number; rx: number; tx: number }>();

function stats(c: Live, host = { cores: 8, memory: 32 * GB }): ContainerStats {
  const wave = Math.sin(Date.now() / 9000 + c.name.length) * 0.35 + (Math.random() - 0.5) * 0.3 + 1;
  const pct = Math.max(0.05, c.cpu * wave);
  const prev = counters.get(c.id) ?? { cpu: 5e11, sys: 9e13, rx: 4e9, tx: 1.2e9 };
  const sysDelta = 1e10;
  const next = {
    cpu: prev.cpu + (pct / 100) * sysDelta / host.cores,
    sys: prev.sys + sysDelta,
    rx: prev.rx + Math.round((c.cpu * 60000 + 4000) * wave),
    tx: prev.tx + Math.round((c.cpu * 21000 + 2000) * wave),
  };
  counters.set(c.id, next);
  return {
    read: new Date().toISOString(),
    cpu_stats: { cpu_usage: { total_usage: next.cpu }, system_cpu_usage: next.sys, online_cpus: host.cores },
    precpu_stats: { cpu_usage: { total_usage: prev.cpu }, system_cpu_usage: prev.sys },
    memory_stats: { usage: Math.round(c.mem * MB * (0.97 + Math.random() * 0.06)), limit: c.name === 'jellyfin' ? 4 * GB : host.memory, stats: { inactive_file: 4 * MB } },
    networks: { eth0: { rx_bytes: next.rx, tx_bytes: next.tx } },
    blkio_stats: { io_service_bytes_recursive: [{ op: 'read', value: 210 * MB }, { op: 'write', value: 88 * MB }] },
    pids_stats: { current: Math.max(3, Math.round(c.mem / 20)) },
  };
}

// A log line: mostly the container's own messages, mixed with requests and housekeeping that
// change from line to line, so a log reads like a real one.
const paths = ['/api/health', '/api/v1/status', '/', '/api/queue', '/api/system/status', '/metrics', '/api/items?limit=50', '/socket.io/'];
function line(c: Live, n: number) {
  const r = (k: number) => Math.abs(Math.sin(n * 12.9898 + c.name.length * 78.233 + k) * 43758.5453) % 1;
  const pick = r(1);
  if (pick < 0.45) return c.log[Math.floor(r(2) * c.log.length)];
  if (pick < 0.8) {
    const code = r(3) < 0.93 ? 200 : r(4) < 0.5 ? 304 : 404;
    return `[INFO] ${r(5) < 0.8 ? 'GET' : 'POST'} ${paths[Math.floor(r(6) * paths.length)]} ${code} ${Math.round(2 + r(7) * 180)}ms`;
  }
  if (pick < 0.92) return `[DEBUG] Scheduled job "${['cleanup', 'refresh', 'backup', 'sync'][Math.floor(r(8) * 4)]}" finished in ${(r(9) * 4).toFixed(2)}s`;
  return `[WARN] Slow response from upstream (${Math.round(900 + r(10) * 2400)}ms), retrying`;
}

function logs(c: Live, since?: number) {
  const lines: string[] = [];
  const start = since ? since : now() - 3600;
  const count = since ? (c.state === 'running' && Math.random() < 0.6 ? 1 + Math.floor(Math.random() * 2) : 0) : 120;
  for (let i = 0; i < count; i++) {
    const t = since ? now() : start + Math.round((i / count) * 3590);
    lines.push(`${new Date(t * 1000).toISOString()} ${line(c, since ? t + i : i)}`);
  }
  return lines.join('\n') + (lines.length ? '\n' : '');
}

const environments = (): Environment[] => {
  const cs = state().containers;
  const running = cs.filter((c) => c.state === 'running').length;
  return [
    {
      Id: 1,
      Name: 'homelab',
      Type: 1,
      URL: 'unix:///var/run/docker.sock',
      Status: 1,
      Snapshots: [
        { Time: now(), DockerVersion: '28.5.1', Swarm: false, TotalCPU: 8, TotalMemory: 32 * GB, RunningContainerCount: running, StoppedContainerCount: cs.length - running, HealthyContainerCount: cs.filter((c) => c.health === 'healthy').length, UnhealthyContainerCount: cs.filter((c) => c.health === 'unhealthy').length, VolumeCount: state().volumes.length, ImageCount: state().images.length, ServiceCount: 0, StackCount: state().stacks.length },
      ],
    },
    {
      Id: 2,
      Name: 'backup-pi',
      Type: 2,
      URL: 'tcp://192.168.1.20:9001',
      Status: 1,
      Snapshots: [{ Time: now(), DockerVersion: '28.5.1', Swarm: false, TotalCPU: PI.cores, TotalMemory: PI.memory, RunningContainerCount: state().pi.length, StoppedContainerCount: 0, HealthyContainerCount: 1, UnhealthyContainerCount: 0, VolumeCount: 4, ImageCount: 3, ServiceCount: 0, StackCount: 1 }],
    },
  ];
};

const templates: Template[] = [
  { id: 1, type: 1, title: 'Nginx', description: 'High performance web server', categories: ['webserver'], image: 'nginx:latest' },
  { id: 2, type: 3, title: 'WordPress', description: 'WordPress with MySQL', categories: ['CMS'], repository: { url: 'https://github.com/portainer/templates', stackfile: 'stacks/wordpress/docker-compose.yml' }, env: [{ name: 'MYSQL_DATABASE_PASSWORD', label: 'Database root password' }] },
  { id: 3, type: 1, title: 'Redis', description: 'Open-source in-memory data store', categories: ['database'], image: 'redis:latest' },
  { id: 4, type: 1, title: 'PostgreSQL', description: 'The world’s most advanced open-source database', categories: ['database'], image: 'postgres:latest' },
  { id: 5, type: 1, title: 'Gitea', description: 'Self-hosted Git service', categories: ['development'], image: 'gitea/gitea:latest' },
];

function composeFor(stack: Stack) {
  const members = state().containers.filter((c) => c.stack === stack.Name);
  if (!members.length) return 'services:\n  paperless:\n    image: ghcr.io/paperless-ngx/paperless-ngx:latest\n    restart: unless-stopped\n    volumes:\n      - paperless-media:/usr/src/paperless/media\n\nvolumes:\n  paperless-media:\n';
  let out = 'services:\n';
  for (const c of members) {
    out += `  ${c.name}:\n    image: ${c.image}\n    container_name: ${c.name}\n    restart: unless-stopped\n`;
    if (c.env?.length) out += `    environment:\n${c.env.map((e) => `      - ${e.startsWith('TZ=') ? 'TZ=${TZ}' : e}`).join('\n')}\n`;
    if (c.ports?.length) out += `    ports:\n${c.ports.map(([a, b]) => `      - "${a}:${b}"`).join('\n')}\n`;
    if (c.mounts?.length) out += `    volumes:\n${c.mounts.map(([a, b]) => `      - ${a.startsWith('/srv/media') ? a.replace('/srv/media', '${MEDIA_ROOT}') : a}:${b}`).join('\n')}\n`;
  }
  const vols = [...new Set(members.flatMap((c) => (c.mounts ?? []).map(([a]) => a).filter((a) => !a.startsWith('/'))))];
  if (vols.length) out += `\nvolumes:\n${vols.map((v) => `  ${v}:`).join('\n')}\n`;
  return out;
}

function events(): DockerEvent[] {
  const cs = state().containers;
  const pick = ['jellyfin', 'sonarr', 'zigbee2mqtt', 'watchtower', 'nextcloud', 'radarr', 'uptime-kuma', 'grafana'];
  const actions = ['start', 'pull', 'health_status: unhealthy', 'die', 'exec_start: php occ', 'restart', 'stop', 'start'];
  return pick.map((name, i) => {
    const c = cs.find((x) => x.name === name)!;
    const t = now() - (i + 1) * 1700;
    const image = actions[i] === 'pull';
    return {
      Type: image ? 'image' : 'container',
      Action: actions[i],
      Actor: { ID: image ? c.image : c.id, Attributes: (image ? { name: c.image } : { name, image: c.image }) as Record<string, string> },
      time: t,
      timeNano: t * 1e9,
    };
  });
}

// ---- The request router ----

type Opts = { method?: string; body?: unknown; query?: Record<string, string | number | boolean | undefined> };

class NotFound extends Error {}

function route(path: string, opts: Opts): unknown {
  const method = (opts.method ?? 'GET').toUpperCase();
  const s = state();
  let m: RegExpExecArray | null;

  if (path === '/api/status') return { Version: '2.33.0 (demo)', InstanceID: 'demo' };
  if (path === '/api/users/me') return { Id: 1, Username: 'admin', Role: 1 };
  if (path === '/api/endpoints') return environments();
  if ((m = /^\/api\/endpoints\/(\d+)$/.exec(path))) return environments().find((e) => e.Id === Number(m![1]));
  if (/^\/api\/endpoints\/\d+\/snapshot$/.test(path)) return '';
  if (path === '/api/templates') return { templates };

  if (path === '/api/stacks') {
    if (method === 'POST') return addStack(opts.body);
    return s.stacks;
  }
  if (/^\/api\/stacks\/create\//.test(path)) return addStack(opts.body);
  if ((m = /^\/api\/stacks\/(\d+)(\/[a-z/]+)?$/.exec(path))) {
    const stack = s.stacks.find((x) => x.Id === Number(m![1]));
    if (!stack) throw new NotFound('No such stack');
    const sub = m[2] ?? '';
    if (sub === '/file') return { StackFileContent: composeFor(stack) };
    if (sub === '/start' || sub === '/stop') {
      stack.Status = sub === '/start' ? 1 : 2;
      for (const c of s.containers.filter((x) => x.stack === stack.Name)) {
        c.state = sub === '/start' ? 'running' : 'exited';
        c.started = now();
      }
      return '';
    }
    if (method === 'DELETE') {
      s.stacks = s.stacks.filter((x) => x !== stack);
      s.containers = s.containers.filter((x) => x.stack !== stack.Name);
      return '';
    }
    if (method === 'PUT') {
      const body = (opts.body ?? {}) as { Env?: Stack['Env'] };
      if (body.Env) stack.Env = body.Env;
      stack.UpdateDate = now();
      for (const c of s.containers.filter((x) => x.stack === stack.Name)) c.started = now();
      return stack;
    }
    return stack;
  }

  if (!(m = /^\/api\/(?:endpoints|docker)\/(\d+)(?:\/docker)?(\/.*)$/.exec(path))) throw new NotFound(`Not in the demo: ${path}`);
  const d = m[2];
  if (Number(m[1]) === 2) {
    // The Pi: its own containers for the lists and usage; anything else is shared with homelab.
    if (d === '/info') return { Name: 'backup-pi', ServerVersion: '28.5.1', OperatingSystem: 'Debian GNU/Linux 13 (trixie)', KernelVersion: '6.12.47-v8+', Architecture: 'aarch64', NCPU: PI.cores, MemTotal: PI.memory, Containers: s.pi.length, ContainersRunning: s.pi.length, ContainersPaused: 0, ContainersStopped: 0, Images: s.pi.length, Driver: 'overlay2', DockerRootDir: '/var/lib/docker', Swarm: { LocalNodeState: 'inactive' } };
    if (d === '/containers/json') return s.pi.map(summary);
    const st = /^\/containers\/([^/]+)\/stats$/.exec(d);
    const one = st && s.pi.find((x) => x.id === st[1] || x.id.startsWith(st[1]));
    if (one) return stats(one, PI);
  }
  const c = (id: string) => {
    const found = [...s.containers, ...s.pi].find((x) => x.id === id || x.id.startsWith(id) || x.name === id);
    if (!found) throw new NotFound('No such container');
    return found;
  };

  if (d === '/info') {
    const running = s.containers.filter((x) => x.state === 'running').length;
    return { Name: 'homelab', ServerVersion: '28.5.1', OperatingSystem: 'Debian GNU/Linux 13 (trixie)', KernelVersion: '6.12.48-amd64', Architecture: 'x86_64', NCPU: 8, MemTotal: 32 * GB, Containers: s.containers.length, ContainersRunning: running, ContainersPaused: s.containers.filter((x) => x.state === 'paused').length, ContainersStopped: s.containers.filter((x) => x.state === 'exited').length, Images: s.images.length, Driver: 'overlay2', DockerRootDir: '/var/lib/docker', Swarm: { LocalNodeState: 'inactive' } };
  }
  if (d === '/version') return { Version: '28.5.1', ApiVersion: '1.51', Os: 'linux', Arch: 'amd64' };
  if (d === '/swarm') throw new NotFound('This node is not a swarm manager');
  if (d === '/system/df') {
    return {
      LayersSize: s.images.reduce((a, i) => a + i.Size, 0) * 0.82,
      Images: s.images.map((i) => ({ Size: i.Size, SharedSize: 0, Containers: i.Containers })),
      Containers: s.containers.map((x) => ({ SizeRw: x.mem * 1024 * 40 })),
      Volumes: s.volumes.map((v) => ({ UsageData: { Size: v.UsageData?.Size ?? 0 } })),
      BuildCache: [{ Size: 1.4 * GB, InUse: false }, { Size: 320 * MB, InUse: false }],
    };
  }
  if (d === '/events') return events().reverse().map((e) => JSON.stringify(e)).join('\n');

  if (d === '/containers/json') return s.containers.map(summary);
  if (d === '/containers/prune') {
    const gone = s.containers.filter((x) => x.state === 'exited');
    s.containers = s.containers.filter((x) => x.state !== 'exited');
    return { SpaceReclaimed: gone.length * 12 * MB, ContainersDeleted: gone.map((x) => x.id) };
  }
  if ((m = /^\/containers\/([^/]+)\/recreate$/.exec(d))) {
    c(m[1]).started = now();
    return '';
  }
  if ((m = /^\/containers\/([^/]+)(?:\/([a-z]+))?$/.exec(d))) {
    const ct = c(m[1]);
    const action = m[2];
    if (!action && method === 'DELETE') {
      s.containers = s.containers.filter((x) => x !== ct);
      return '';
    }
    if (action === 'json') return detail(ct);
    if (action === 'stats') return stats(ct);
    if (action === 'logs') return logs(ct, opts.query?.since ? Number(opts.query.since) : undefined);
    if (action === 'top') {
      return ct.state === 'running'
        ? { Titles: ['UID', 'PID', 'PPID', 'C', 'STIME', 'TTY', 'TIME', 'CMD'], Processes: [['root', '2101', '2080', '0', '09:12', '?', '00:00:01', '/init'], ['abc', '2214', '2101', '2', '09:12', '?', '00:14:32', ct.name]] }
        : { Titles: [], Processes: [] };
    }
    if (action === 'start' || action === 'restart' || action === 'unpause') {
      ct.state = 'running';
      if (action !== 'unpause') ct.started = now();
      return '';
    }
    if (action === 'stop' || action === 'kill') {
      ct.state = 'exited';
      ct.started = now();
      return '';
    }
    if (action === 'pause') {
      ct.state = 'paused';
      return '';
    }
    if (action === 'rename') {
      ct.name = String(opts.query?.name ?? ct.name);
      return '';
    }
  }

  if (d === '/images/json') return s.images;
  if (d === '/images/create') {
    const tag = `${opts.query?.fromImage}:${opts.query?.tag || 'latest'}`;
    if (!s.images.some((i) => i.RepoTags?.includes(tag))) s.images.unshift({ Id: `sha256:${hex(`img-${tag}`)}`, RepoTags: [tag], RepoDigests: [], Created: now(), Size: 140 * MB, Containers: 0 });
    return [`{"status":"Pulling from ${opts.query?.fromImage}"}`, '{"status":"Digest: sha256:' + hex(tag) + '"}', `{"status":"Status: Downloaded newer image for ${tag}"}`].join('\n');
  }
  if (d === '/images/prune') {
    const gone = s.images.filter((i) => i.Containers === 0);
    s.images = s.images.filter((i) => i.Containers > 0);
    return { SpaceReclaimed: gone.reduce((a, i) => a + i.Size, 0), ImagesDeleted: gone.map((i) => ({ Deleted: i.Id })) };
  }
  if ((m = /^\/images\/(.+?)(\/json|\/history)?$/.exec(d))) {
    const id = decodeURIComponent(m[1]);
    const img = s.images.find((i) => i.Id === id || i.Id.startsWith(id) || i.RepoTags?.includes(id));
    if (!img) throw new NotFound('No such image');
    if (method === 'DELETE') {
      s.images = s.images.filter((i) => i !== img);
      return [];
    }
    if (m[2] === '/history') {
      return [
        { Id: img.Id, Created: img.Created, CreatedBy: '/bin/sh -c #(nop)  CMD ["/init"]', Size: 0, Comment: '' },
        { Id: '<missing>', Created: img.Created - 60, CreatedBy: 'COPY root/ / # buildkit', Size: Math.round(img.Size * 0.18), Comment: 'buildkit.dockerfile.v0' },
        { Id: '<missing>', Created: img.Created - 120, CreatedBy: 'RUN apt-get update && apt-get install -y …', Size: Math.round(img.Size * 0.52), Comment: 'buildkit.dockerfile.v0' },
        { Id: '<missing>', Created: img.Created - 86400 * 9, CreatedBy: '/bin/sh -c #(nop) ADD file:debian-trixie in /', Size: Math.round(img.Size * 0.3), Comment: '' },
      ];
    }
    return { Id: img.Id, RepoTags: img.RepoTags ?? [], Created: iso(img.Created), Size: img.Size, Architecture: 'amd64', Os: 'linux', Config: { Env: ['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'], Cmd: null, Entrypoint: ['/init'], ExposedPorts: { '8080/tcp': {} }, Labels: { maintainer: 'demo' } } };
  }

  if (d === '/volumes') return { Volumes: s.volumes };
  if (d === '/volumes/create') {
    const body = opts.body as { Name: string; Driver: string };
    const v: Volume = { Name: body.Name, Driver: body.Driver || 'local', Mountpoint: `/var/lib/docker/volumes/${body.Name}/_data`, CreatedAt: iso(now()), Labels: null, Scope: 'local', UsageData: { Size: 0, RefCount: 0 } };
    s.volumes.unshift(v);
    return v;
  }
  if (d === '/volumes/prune') {
    const gone = s.volumes.filter((v) => !v.UsageData?.RefCount);
    s.volumes = s.volumes.filter((v) => v.UsageData?.RefCount);
    return { SpaceReclaimed: gone.reduce((a, v) => a + (v.UsageData?.Size ?? 0), 0), VolumesDeleted: gone.map((v) => v.Name) };
  }
  if ((m = /^\/volumes\/(.+)$/.exec(d))) {
    const name = decodeURIComponent(m[1]);
    const v = s.volumes.find((x) => x.Name === name);
    if (!v) throw new NotFound('No such volume');
    if (method === 'DELETE') {
      s.volumes = s.volumes.filter((x) => x !== v);
      return '';
    }
    return v;
  }

  if (d === '/networks') return s.networks;
  if (d === '/networks/create') {
    const body = opts.body as { Name: string; Driver: string; IPAM?: { Config: { Subnet: string; Gateway?: string }[] } };
    const n: Network = { Id: hex(`net-${body.Name}`), Name: body.Name, Driver: body.Driver || 'bridge', Scope: 'local', Internal: false, Attachable: false, Created: iso(now()), IPAM: { Config: body.IPAM?.Config ?? [{ Subnet: '172.30.0.0/16', Gateway: '172.30.0.1' }] }, Containers: {}, Labels: {} };
    s.networks.push(n);
    return { Id: n.Id };
  }
  if (d === '/networks/prune') {
    const gone = s.networks.filter((n) => !['bridge', 'host', 'none'].includes(n.Name) && !Object.keys(n.Containers ?? {}).length);
    s.networks = s.networks.filter((n) => !gone.includes(n));
    return { NetworksDeleted: gone.map((n) => n.Name) };
  }
  if ((m = /^\/networks\/([^/]+)(?:\/(connect|disconnect))?$/.exec(d))) {
    const n = s.networks.find((x) => x.Id === m![1] || x.Id.startsWith(m![1]) || x.Name === m![1]);
    if (!n) throw new NotFound('No such network');
    if (method === 'DELETE') {
      s.networks = s.networks.filter((x) => x !== n);
      return '';
    }
    if (m[2]) {
      const ct = c((opts.body as { Container: string }).Container);
      n.Containers = { ...(n.Containers ?? {}) };
      if (m[2] === 'connect') n.Containers[ct.id] = { Name: ct.name, IPv4Address: '172.30.0.9/16', MacAddress: '02:42:ac:1e:00:09' };
      else delete n.Containers[ct.id];
      return '';
    }
    return n;
  }
  if (d === '/build/prune') return { SpaceReclaimed: Math.round(1.72 * GB) };

  throw new NotFound(`Not in the demo: ${path}`);
}

function addStack(body: unknown) {
  const s = state();
  const b = (body ?? {}) as { Name?: string; Env?: Stack['Env'] };
  const stack: Stack = { Id: Math.max(0, ...s.stacks.map((x) => x.Id)) + 1, Name: b.Name || 'new-stack', Type: 2, EndpointId: 1, Status: 1, Env: b.Env ?? [], CreationDate: now(), UpdateDate: now(), CreatedBy: 'admin' };
  s.stacks.push(stack);
  return stack;
}

/** Answers one request as Portainer would, as a minimal fetch Response. */
export async function demoFetch(path: string, opts: Opts): Promise<Response> {
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180));
  let status = 200;
  let text: string;
  try {
    const out = route(path, opts);
    text = typeof out === 'string' ? out : JSON.stringify(out ?? null);
  } catch (e) {
    status = 404;
    text = JSON.stringify({ message: (e as Error).message });
  }
  const bytes = () => {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).buffer;
    const b = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) b[i] = text.charCodeAt(i) & 0xff;
    return b.buffer;
  };
  return {
    ok: status < 400,
    status,
    text: async () => text,
    json: async () => JSON.parse(text),
    arrayBuffer: async () => bytes(),
  } as unknown as Response;
}

export function resetDemo() {
  lab = null;
  counters.clear();
}
