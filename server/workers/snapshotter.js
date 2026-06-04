import db from '../db.js';
import { bus, LOG_EVT, snapshotQueue } from '../queue.js';
import { isPublicUrl } from '../lib/netGuard.js';

const USER_AGENT = 'Mozilla/5.0 (compatible; AdSpyToolBot/0.1)';
const REQ_TIMEOUT = 15_000;
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024; // 防恶意 domain 返超大 body 撑爆内存
const PAGE_DELAY_MS = 1500;
const DOMAIN_DELAY_MS = 500;
const MAX_PAGES = 10;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(msg, level = 'info') {
  // 用 id='snapshot' 走 SSE 总线 + console mirror
  bus.emit(LOG_EVT, { id: 'snapshot', msg, level, ts: Date.now() });
}

async function fetchJSON(url) {
  if (!isPublicUrl(url)) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), REQ_TIMEOUT);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!res.ok) return null;
    if (Number(res.headers.get('content-length') || 0) > MAX_RESPONSE_BYTES) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function median(nums) {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

async function fetchAllProducts(domain) {
  const products = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await fetchJSON(`https://${domain}/products.json?limit=250&page=${page}`);
    const arr = Array.isArray(body?.products) ? body.products : [];
    if (arr.length === 0) break;
    products.push(...arr);
    if (arr.length < 250) break;
    await sleep(PAGE_DELAY_MS);
  }
  return products;
}

function buildSnapshotRow(domain, products) {
  const now = Date.now();
  const D = 86400_000;
  let new7 = 0, new30 = 0, new90 = 0, oos = 0;
  const prices = [];
  const state = {};

  for (const p of products) {
    if (!p.handle) continue;
    const pub = p.published_at || p.created_at;
    if (pub) {
      const age = now - Date.parse(pub);
      if (age < 7 * D) new7++;
      if (age < 30 * D) new30++;
      if (age < 90 * D) new90++;
    }
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const availCount = variants.filter((v) => v.available !== false).length;
    if (variants.length > 0 && availCount === 0) oos++;
    const firstPrice = variants[0]?.price ? parseFloat(variants[0].price) : null;
    for (const v of variants) {
      const pr = parseFloat(v.price);
      if (!Number.isNaN(pr) && pr > 0) prices.push(pr);
    }
    state[p.handle] = {
      ts: p.title || null,
      p: firstPrice,
      av: availCount,
      tv: variants.length,
    };
  }

  return {
    domain,
    captured_at: now,
    product_count: products.length,
    new_7d: new7,
    new_30d: new30,
    new_90d: new90,
    oos_rate: products.length ? oos / products.length : null,
    oos_count: oos,
    price_min: prices.length ? Math.min(...prices) : null,
    price_max: prices.length ? Math.max(...prices) : null,
    price_median: median(prices),
    products_state: JSON.stringify(state),
  };
}

const insertSnap = () =>
  db.prepare(`
INSERT INTO landing_snapshots
  (domain, captured_at, product_count, new_7d, new_30d, new_90d, oos_rate, oos_count, price_min, price_max, price_median, products_state)
VALUES
  (@domain, @captured_at, @product_count, @new_7d, @new_30d, @new_90d, @oos_rate, @oos_count, @price_min, @price_max, @price_median, @products_state)
`);

export async function snapshotDomain(domain) {
  const products = await fetchAllProducts(domain);
  if (products.length === 0) return { domain, skipped: true, reason: 'no products' };
  const row = buildSnapshotRow(domain, products);
  insertSnap().run(row);
  return { domain, products: products.length, captured_at: row.captured_at };
}

// 抓所有 Shopify domain。如果 sinceMs 给了,只抓上次 < sinceMs 的(避免短时间重复)
export async function snapshotAllShopifyDomains({ minIntervalMs = 20 * 3600_000 } = {}) {
  const rows = db.prepare(`SELECT domain FROM landing_pages WHERE platform = 'shopify'`).all();
  const domains = rows.map((r) => r.domain);
  if (domains.length === 0) {
    log('没有已知 Shopify domain,跳过');
    return { total: 0, skipped: 0, done: 0, failed: 0 };
  }

  log(`开始全量快照,${domains.length} 个 Shopify domain`);
  let done = 0, skipped = 0, failed = 0;
  for (let i = 0; i < domains.length; i++) {
    const d = domains[i];
    // 看上次快照
    const last = db.prepare('SELECT captured_at FROM landing_snapshots WHERE domain=? ORDER BY captured_at DESC LIMIT 1').get(d);
    if (last && Date.now() - last.captured_at < minIntervalMs) {
      skipped++;
      continue;
    }
    try {
      const r = await snapshotDomain(d);
      if (r.skipped) skipped++;
      else done++;
    } catch (e) {
      failed++;
      log(`${d} 快照失败: ${e.message}`, 'error');
    }
    if ((i + 1) % 5 === 0) log(`[${i + 1}/${domains.length}] done=${done} skipped=${skipped} failed=${failed}`);
    await sleep(DOMAIN_DELAY_MS);
  }
  log(`全量快照完成: done=${done} skipped=${skipped} failed=${failed}`);
  return { total: domains.length, done, skipped, failed };
}

// 全量快照入队:用独立 snapshotQueue,且加 isRunning 守卫——上一轮没跑完不重复入队,
// 否则 setInterval 每 24h 无条件 add 会在长任务上堆积重复全量快照。
let _snapshotRunning = false;
export function enqueueFullSnapshot(opts = {}) {
  if (_snapshotRunning || snapshotQueue.size > 0 || snapshotQueue.pending > 0) {
    log('上一轮全量快照还在跑,跳过本轮入队');
    return false;
  }
  snapshotQueue.add(async () => {
    _snapshotRunning = true;
    try {
      await snapshotAllShopifyDomains({ minIntervalMs: 20 * 3600_000, ...opts });
    } finally {
      _snapshotRunning = false;
    }
  });
  return true;
}

// 启动后台调度:每 N 小时一次。启动时如果 >= 20h 没快照,先跑一次。
let _scheduled = false;
export function startScheduler({ intervalHours = 24 } = {}) {
  if (_scheduled) return;
  _scheduled = true;
  const intervalMs = intervalHours * 3600_000;

  const last = db.prepare('SELECT captured_at FROM landing_snapshots ORDER BY captured_at DESC LIMIT 1').get();
  const sinceLast = last ? Date.now() - last.captured_at : Infinity;
  // 启动延迟 30 秒,避免抢占启动期资源
  setTimeout(() => {
    if (sinceLast >= 20 * 3600_000) enqueueFullSnapshot();
  }, 30_000);

  setInterval(() => enqueueFullSnapshot(), intervalMs);

  console.log(`[snapshotter] scheduled every ${intervalHours}h (start in 30s if needed)`);
}
