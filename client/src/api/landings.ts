export interface SnapshotRow {
  id: number;
  captured_at: number;
  product_count: number | null;
  new_7d: number | null;
  new_30d: number | null;
  oos_rate: number | null;
  oos_count: number | null;
  price_min: number | null;
  price_max: number | null;
  price_median: number | null;
  delta?: { product_count: number; oos_count: number; price_median: number } | null;
}

export interface ProductSummary {
  handle: string;
  title: string | null;
  price: number | null;
}

export interface MoverSummary extends ProductSummary {
  av_before: number;
  av_after: number;
  drop: number;
  oos_now: boolean;
}

export interface TrendingResult {
  domain: string;
  span_days: number;
  snapshots: number;
  counts: { movers: number; newcomers: number; gone_oos: number; restocked: number };
  movers: MoverSummary[];
  newcomers: ProductSummary[];
  gone_oos: ProductSummary[];
  restocked: ProductSummary[];
  message?: string;
}

export async function getHistory(domain: string, limit = 30): Promise<SnapshotRow[]> {
  const res = await fetch(`/api/landings/${encodeURIComponent(domain)}/history?limit=${limit}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body.data;
}

export async function getTrending(domain: string, lookback = 2): Promise<TrendingResult> {
  const res = await fetch(`/api/landings/${encodeURIComponent(domain)}/trending?lookback=${lookback}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function snapshotDomain(domain: string): Promise<{ products?: number; captured_at?: number; skipped?: boolean }> {
  const res = await fetch(`/api/landings/${encodeURIComponent(domain)}/snapshot`, { method: 'POST' });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export interface SnapshotLog {
  id: string;
  msg: string;
  level: 'info' | 'error';
  ts: number;
}

export function streamSnapshot(handlers: {
  onLog?: (l: SnapshotLog) => void;
  onQueue?: (q: { size: number; pending: number }) => void;
  onClose?: () => void;
}): () => void {
  const es = new EventSource('/api/landings/snapshot-stream');
  es.addEventListener('log', (e) => handlers.onLog?.(JSON.parse((e as MessageEvent).data)));
  es.addEventListener('queue', (e) => handlers.onQueue?.(JSON.parse((e as MessageEvent).data)));
  es.addEventListener('error', () => {
    // CLOSED 才是真断;CONNECTING 是瞬断自动重连,别关
    if (es.readyState === EventSource.CLOSED) {
      es.close();
      handlers.onClose?.();
    }
  });
  return () => es.close();
}

export async function snapshotAll(force = false): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/landings/snapshot-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}
