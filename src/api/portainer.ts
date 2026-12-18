import { Server, serverSecret } from '../store/servers';
import { demoFetch } from './demo';
import type {
  ContainerDetail,
  ContainerStats,
  ContainerSummary,
  DiskUsage,
  DockerEvent,
  DockerInfo,
  Environment,
  ImageDetail,
  ImageHistory,
  ImageSummary,
  Network,
  Stack,
  Template,
  Volume,
} from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Logins with a password get a token (JWT) from Portainer, kept in memory only. */
const tokens = new Map<string, string>();

export function normalizeUrl(input: string): string {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/\/+$/, '');
}

// No cookies, ever: Portainer answers a login with a browser cookie too, and a request that
// carries it is held to the browser's anti-forgery checks, which refuse the app ("Forbidden -
// referer not supplied"). DockDeck sends its own login with every request, so it needs none.
const NO_COOKIES = { credentials: 'omit' } as const;

async function login(server: Server, password: string): Promise<string> {
  const res = await fetch(`${server.url}/api/auth`, {
    ...NO_COOKIES,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ Username: server.username ?? '', Password: password }),
  });
  if (!res.ok) throw new ApiError(res.status === 422 || res.status === 401 ? 'Wrong username or password' : await errorText(res), res.status);
  const body = (await res.json()) as { jwt: string };
  tokens.set(server.id, body.jwt);
  return body.jwt;
}

async function errorText(res: Response): Promise<string> {
  try {
    const text = await res.text();
    try {
      const json = JSON.parse(text) as { message?: string; details?: string };
      return json.details || json.message || text || `HTTP ${res.status}`;
    } catch {
      return text || `HTTP ${res.status}`;
    }
  } catch {
    return `HTTP ${res.status}`;
  }
}

async function authHeaders(server: Server, secret: string): Promise<Record<string, string>> {
  if (server.auth === 'apikey') return { 'X-API-Key': secret };
  const jwt = tokens.get(server.id) ?? (await login(server, secret));
  return { Authorization: `Bearer ${jwt}` };
}

type Options = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  raw?: boolean;
  timeoutMs?: number;
};

/** A client for one server, as the screens use it. */
export class Portainer {
  constructor(
    public server: Server,
    private secretOverride?: string,
  ) {}

  private async secret(): Promise<string> {
    if (this.secretOverride !== undefined) return this.secretOverride;
    const s = await serverSecret(this.server.id);
    if (s === null) throw new ApiError('This server has no saved login', 401);
    return s;
  }

  async request(path: string, opts: Options = {}, retried = false): Promise<Response> {
    if (this.server.auth === 'demo') {
      const res = await demoFetch(path, opts);
      if (!res.ok) throw new ApiError(await errorText(res), res.status);
      return res;
    }
    const secret = await this.secret();
    const headers: Record<string, string> = { ...(await authHeaders(this.server, secret)) };
    let body: string | undefined;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    }
    const qs = opts.query
      ? Object.entries(opts.query)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
          .join('&')
      : '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);
    let res: Response;
    try {
      res = await fetch(`${this.server.url}${path}${qs ? `?${qs}` : ''}`, {
        ...NO_COOKIES,
        method: opts.method ?? 'GET',
        headers,
        body,
        signal: controller.signal,
      });
    } catch (e) {
      throw new ApiError(
        controller.signal.aborted ? 'The server took too long to answer' : `Can't reach ${this.server.url}: ${(e as Error).message}`,
        0,
      );
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 401 && this.server.auth === 'password' && !retried) {
      tokens.delete(this.server.id);
      return this.request(path, opts, true);
    }
    if (!res.ok) throw new ApiError(await errorText(res), res.status);
    return res;
  }

  async json<T>(path: string, opts: Options = {}): Promise<T> {
    const res = await this.request(path, opts);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  // ---- Portainer itself ----

  status() {
    return this.json<{ Version: string; InstanceID?: string }>('/api/status');
  }
  me() {
    return this.json<{ Id: number; Username: string; Role: number }>('/api/users/me');
  }
  environments() {
    return this.json<Environment[]>('/api/endpoints', { query: { excludeSnapshots: false } });
  }
  environment(id: number) {
    return this.json<Environment>(`/api/endpoints/${id}`);
  }
  snapshot(id: number) {
    return this.request(`/api/endpoints/${id}/snapshot`, { method: 'POST' });
  }
  templates() {
    return this.json<{ templates: Template[] } | Template[]>('/api/templates').then((t) => (Array.isArray(t) ? t : t.templates));
  }

  // ---- Docker, through Portainer's proxy ----

  private d(env: number, path: string) {
    return `/api/endpoints/${env}/docker${path}`;
  }

  info(env: number) {
    return this.json<DockerInfo>(this.d(env, '/info'));
  }
  version(env: number) {
    return this.json<{ Version: string; ApiVersion: string; Os: string; Arch: string }>(this.d(env, '/version'));
  }
  diskUsage(env: number) {
    return this.json<DiskUsage>(this.d(env, '/system/df'), { timeoutMs: 60000 });
  }

  containers(env: number) {
    return this.json<ContainerSummary[]>(this.d(env, '/containers/json'), { query: { all: 1 } });
  }
  container(env: number, id: string) {
    return this.json<ContainerDetail>(this.d(env, `/containers/${id}/json`));
  }
  containerAction(env: number, id: string, action: 'start' | 'stop' | 'restart' | 'kill' | 'pause' | 'unpause') {
    return this.request(this.d(env, `/containers/${id}/${action}`), { method: 'POST', timeoutMs: 120000 });
  }
  removeContainer(env: number, id: string, volumes = false) {
    return this.request(this.d(env, `/containers/${id}`), { method: 'DELETE', query: { force: true, v: volumes } });
  }
  renameContainer(env: number, id: string, name: string) {
    return this.request(this.d(env, `/containers/${id}/rename`), { method: 'POST', query: { name } });
  }
  /** Portainer's own recreate: the same container from its image, pulled again if asked. */
  recreateContainer(env: number, id: string, pullImage: boolean) {
    return this.request(`/api/docker/${env}/containers/${id}/recreate`, {
      method: 'POST',
      body: { PullImage: pullImage },
      timeoutMs: 600000,
    });
  }
  pruneContainers(env: number) {
    return this.json<{ SpaceReclaimed: number; ContainersDeleted: string[] | null }>(this.d(env, '/containers/prune'), { method: 'POST' });
  }
  async stats(env: number, id: string) {
    return this.json<ContainerStats>(this.d(env, `/containers/${id}/stats`), { query: { stream: false } });
  }
  /** A container's log, as lines; Docker's 8-byte frame headers removed when it has no TTY. */
  async logs(env: number, id: string, opts: { tail?: number; since?: number; timestamps?: boolean }) {
    const res = await this.request(this.d(env, `/containers/${id}/logs`), {
      query: { stdout: 1, stderr: 1, timestamps: opts.timestamps ?? true, tail: opts.tail ?? 500, since: opts.since },
    });
    const buf = new Uint8Array(await res.arrayBuffer());
    return demuxLogs(buf);
  }
  top(env: number, id: string) {
    return this.json<{ Titles: string[]; Processes: string[][] }>(this.d(env, `/containers/${id}/top`));
  }

  images(env: number) {
    return this.json<ImageSummary[]>(this.d(env, '/images/json'));
  }
  image(env: number, id: string) {
    return this.json<ImageDetail>(this.d(env, `/images/${encodeURIComponent(id)}/json`));
  }
  imageHistory(env: number, id: string) {
    return this.json<ImageHistory[]>(this.d(env, `/images/${encodeURIComponent(id)}/history`));
  }
  removeImage(env: number, id: string, force = false) {
    return this.request(this.d(env, `/images/${encodeURIComponent(id)}`), { method: 'DELETE', query: { force } });
  }
  /** Pulls an image; Docker answers with progress lines, the last of which may be an error. */
  async pullImage(env: number, image: string) {
    const [fromImage, tag] = splitImage(image);
    const res = await this.request(this.d(env, '/images/create'), {
      method: 'POST',
      query: { fromImage, tag },
      timeoutMs: 1800000,
    });
    const text = await res.text();
    const lines = text
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l) as { status?: string; error?: string };
        } catch {
          return {};
        }
      });
    const failed = lines.find((l) => l.error);
    if (failed?.error) throw new ApiError(failed.error, 500);
    return lines[lines.length - 1]?.status ?? 'Pulled';
  }
  pruneImages(env: number, all: boolean) {
    return this.json<{ SpaceReclaimed: number; ImagesDeleted: unknown[] | null }>(this.d(env, '/images/prune'), {
      method: 'POST',
      query: { filters: JSON.stringify({ dangling: [all ? 'false' : 'true'] }) },
      timeoutMs: 300000,
    });
  }

  volumes(env: number) {
    return this.json<{ Volumes: Volume[] | null }>(this.d(env, '/volumes')).then((v) => v.Volumes ?? []);
  }
  volume(env: number, name: string) {
    return this.json<Volume>(this.d(env, `/volumes/${encodeURIComponent(name)}`));
  }
  createVolume(env: number, name: string, driver = 'local') {
    return this.json<Volume>(this.d(env, '/volumes/create'), { method: 'POST', body: { Name: name, Driver: driver } });
  }
  removeVolume(env: number, name: string) {
    return this.request(this.d(env, `/volumes/${encodeURIComponent(name)}`), { method: 'DELETE' });
  }
  pruneVolumes(env: number) {
    return this.json<{ SpaceReclaimed: number; VolumesDeleted: string[] | null }>(this.d(env, '/volumes/prune'), {
      method: 'POST',
      query: { filters: JSON.stringify({ all: ['true'] }) },
    });
  }

  networks(env: number) {
    return this.json<Network[]>(this.d(env, '/networks'));
  }
  network(env: number, id: string) {
    return this.json<Network>(this.d(env, `/networks/${id}`));
  }
  createNetwork(env: number, body: { Name: string; Driver: string; Internal?: boolean; Attachable?: boolean; Subnet?: string; Gateway?: string }) {
    const { Subnet, Gateway, ...rest } = body;
    return this.json<{ Id: string }>(this.d(env, '/networks/create'), {
      method: 'POST',
      body: { ...rest, CheckDuplicate: true, IPAM: Subnet ? { Config: [{ Subnet, Gateway: Gateway || undefined }] } : undefined },
    });
  }
  removeNetwork(env: number, id: string) {
    return this.request(this.d(env, `/networks/${id}`), { method: 'DELETE' });
  }
  connectNetwork(env: number, id: string, container: string) {
    return this.request(this.d(env, `/networks/${id}/connect`), { method: 'POST', body: { Container: container } });
  }
  disconnectNetwork(env: number, id: string, container: string) {
    return this.request(this.d(env, `/networks/${id}/disconnect`), { method: 'POST', body: { Container: container, Force: true } });
  }
  pruneNetworks(env: number) {
    return this.json<{ NetworksDeleted: string[] | null }>(this.d(env, '/networks/prune'), { method: 'POST' });
  }
  pruneBuildCache(env: number) {
    return this.json<{ SpaceReclaimed: number }>(this.d(env, '/build/prune'), { method: 'POST', timeoutMs: 300000 });
  }

  /** Docker's events of the last `seconds`, newest first. */
  async events(env: number, seconds: number) {
    const now = Math.floor(Date.now() / 1000);
    const res = await this.request(this.d(env, '/events'), { query: { since: now - seconds, until: now } });
    const text = await res.text();
    return text
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l) as DockerEvent;
        } catch {
          return null;
        }
      })
      .filter((e): e is DockerEvent => !!e)
      .reverse();
  }

  // ---- Stacks (Portainer's own) ----

  stacks() {
    return this.json<Stack[]>('/api/stacks');
  }
  stack(id: number) {
    return this.json<Stack>(`/api/stacks/${id}`);
  }
  stackFile(id: number) {
    return this.json<{ StackFileContent: string }>(`/api/stacks/${id}/file`).then((f) => f.StackFileContent);
  }
  updateStack(stack: Stack, content: string, env: { name: string; value: string }[], pullImage: boolean, prune: boolean) {
    return this.json<Stack>(`/api/stacks/${stack.Id}`, {
      method: 'PUT',
      query: { endpointId: stack.EndpointId },
      body: { StackFileContent: content, Env: env, Prune: prune, PullImage: pullImage },
      timeoutMs: 900000,
    });
  }
  redeployGitStack(stack: Stack, env: { name: string; value: string }[], pullImage: boolean, prune: boolean) {
    return this.json<Stack>(`/api/stacks/${stack.Id}/git/redeploy`, {
      method: 'PUT',
      query: { endpointId: stack.EndpointId },
      body: { Env: env, PullImage: pullImage, Prune: prune, RepositoryReferenceName: stack.GitConfig?.ReferenceName },
      timeoutMs: 900000,
    });
  }
  startStack(stack: Stack) {
    return this.request(`/api/stacks/${stack.Id}/start`, { method: 'POST', query: { endpointId: stack.EndpointId }, timeoutMs: 600000 });
  }
  stopStack(stack: Stack) {
    return this.request(`/api/stacks/${stack.Id}/stop`, { method: 'POST', query: { endpointId: stack.EndpointId }, timeoutMs: 600000 });
  }
  removeStack(stack: Stack) {
    return this.request(`/api/stacks/${stack.Id}`, { method: 'DELETE', query: { endpointId: stack.EndpointId }, timeoutMs: 600000 });
  }
  async createStack(env: number, swarmId: string | null, name: string, content: string, vars: { name: string; value: string }[]) {
    const body: Record<string, unknown> = { Name: name, StackFileContent: content, Env: vars };
    if (swarmId) body.SwarmID = swarmId;
    try {
      return await this.json<Stack>(`/api/stacks/create/${swarmId ? 'swarm' : 'standalone'}/string`, {
        method: 'POST',
        query: { endpointId: env },
        body,
        timeoutMs: 900000,
      });
    } catch (e) {
      // Portainer before 2.19 has only the older form.
      if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 405)) throw e;
      return this.json<Stack>('/api/stacks', {
        method: 'POST',
        query: { type: swarmId ? 1 : 2, method: 'string', endpointId: env },
        body,
        timeoutMs: 900000,
      });
    }
  }
  async createGitStack(
    env: number,
    swarmId: string | null,
    name: string,
    git: { url: string; ref: string; path: string; username?: string; password?: string },
    vars: { name: string; value: string }[],
  ) {
    const body: Record<string, unknown> = {
      Name: name,
      RepositoryURL: git.url,
      RepositoryReferenceName: git.ref || 'refs/heads/main',
      ComposeFile: git.path || 'docker-compose.yml',
      RepositoryAuthentication: !!git.username,
      RepositoryUsername: git.username,
      RepositoryPassword: git.password,
      Env: vars,
    };
    if (swarmId) body.SwarmID = swarmId;
    return this.json<Stack>(`/api/stacks/create/${swarmId ? 'swarm' : 'standalone'}/repository`, {
      method: 'POST',
      query: { endpointId: env },
      body,
      timeoutMs: 900000,
    });
  }
}

export function splitImage(image: string): [string, string] {
  const at = image.indexOf('@');
  if (at > 0) return [image, ''];
  const slash = image.lastIndexOf('/');
  const colon = image.lastIndexOf(':');
  if (colon > slash) return [image.slice(0, colon), image.slice(colon + 1)];
  return [image, 'latest'];
}

export type LogLine = { stream: 'out' | 'err'; time?: string; text: string };

/** Docker's log stream without a TTY: frames of [stream, 0, 0, 0, size (4 bytes, big-endian)]. */
export function demuxLogs(buf: Uint8Array): LogLine[] {
  const framed = buf.length >= 8 && (buf[0] === 1 || buf[0] === 2 || buf[0] === 0) && buf[1] === 0 && buf[2] === 0 && buf[3] === 0;
  const chunks: { stream: 'out' | 'err'; bytes: Uint8Array }[] = [];
  if (framed) {
    let at = 0;
    while (at + 8 <= buf.length) {
      const size = ((buf[at + 4] << 24) | (buf[at + 5] << 16) | (buf[at + 6] << 8) | buf[at + 7]) >>> 0;
      const stream = buf[at] === 2 ? 'err' : 'out';
      chunks.push({ stream, bytes: buf.subarray(at + 8, Math.min(buf.length, at + 8 + size)) });
      at += 8 + size;
    }
  } else {
    chunks.push({ stream: 'out', bytes: buf });
  }
  const lines: LogLine[] = [];
  for (const c of chunks) {
    for (const raw of utf8(c.bytes).split('\n')) {
      if (!raw) continue;
      const line = raw.replace(/\r$/, '').replace(/\u001b\[[0-9;]*m/g, '');
      const m = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z?)\s(.*)$/.exec(line);
      lines.push(m ? { stream: c.stream, time: m[1], text: m[2] } : { stream: c.stream, text: line });
    }
  }
  return lines;
}

/** UTF-8 to text without relying on TextDecoder, which not every JS engine on phones has. */
export function utf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let cp: number;
    if (b < 0x80) cp = b;
    else if (b >= 0xc0 && b < 0xe0) cp = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
    else if (b >= 0xe0 && b < 0xf0) cp = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    else if (b >= 0xf0) cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    else cp = 0xfffd;
    out += String.fromCodePoint(cp);
  }
  return out;
}

export function containerName(c: { Names?: string[]; Name?: string }): string {
  const n = c.Names?.[0] ?? c.Name ?? '';
  return n.replace(/^\//, '');
}

export function cpuPercent(s: ContainerStats): number {
  const cpu = s.cpu_stats.cpu_usage.total_usage - s.precpu_stats.cpu_usage.total_usage;
  const sys = (s.cpu_stats.system_cpu_usage ?? 0) - (s.precpu_stats.system_cpu_usage ?? 0);
  const n = s.cpu_stats.online_cpus ?? 1;
  return sys > 0 && cpu >= 0 ? (cpu / sys) * n * 100 : 0;
}

export function memoryUsed(s: ContainerStats): number {
  const usage = s.memory_stats.usage ?? 0;
  const cache = s.memory_stats.stats?.inactive_file ?? s.memory_stats.stats?.cache ?? 0;
  return Math.max(0, usage - cache);
}
