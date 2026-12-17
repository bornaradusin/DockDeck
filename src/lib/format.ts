export function bytes(n: number | undefined | null, digits = 1): string {
  if (n === undefined || n === null || !isFinite(n)) return '–';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = n;
  let u = 0;
  while (Math.abs(v) >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${v.toFixed(u === 0 ? 0 : digits)} ${units[u]}`;
}

export function ago(input: number | string | undefined): string {
  if (input === undefined) return '–';
  const t = typeof input === 'number' ? (input < 1e12 ? input * 1000 : input) : Date.parse(input);
  if (!isFinite(t) || t <= 0) return '–';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 60) return `${d}d ago`;
  return `${Math.round(d / 30)}mo ago`;
}

export function dateTime(input: number | string | undefined): string {
  if (input === undefined) return '–';
  const t = typeof input === 'number' ? (input < 1e12 ? input * 1000 : input) : Date.parse(input);
  if (!isFinite(t) || t <= 0) return '–';
  return new Date(t).toLocaleString();
}

export function shortId(id: string): string {
  return id.replace(/^sha256:/, '').slice(0, 12);
}

export function percent(n: number): string {
  return `${n < 10 ? n.toFixed(1) : Math.round(n)}%`;
}

/** "Up 3 hours (healthy)" → healthy / unhealthy / starting, or null. */
export function health(status: string): 'healthy' | 'unhealthy' | 'starting' | null {
  if (/\(healthy\)/.test(status)) return 'healthy';
  if (/\(unhealthy\)/.test(status)) return 'unhealthy';
  if (/health: starting/.test(status)) return 'starting';
  return null;
}
