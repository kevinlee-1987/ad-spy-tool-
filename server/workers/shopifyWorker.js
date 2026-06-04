import db from '../db.js';
import { bus, LOG_EVT } from '../queue.js';
import { isPublicUrl } from '../lib/netGuard.js';

const USER_AGENT = 'Mozilla/5.0 (compatible; AdSpyToolBot/0.1)';
const REQ_TIMEOUT = 15_000;
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024; // 防恶意 domain 返超大 body 撑爆内存
const REQ_DELAY_MS = 1500;            // 同一域名翻页之间
const DOMAIN_DELAY_MS = 500;          // 不同域名之间
const MAX_PAGES = 10;                 // Shopify 翻页上限(250/页 × 10 = 2500 个产品,Shopify 硬上限)
const CACHE_FRESH_MS = 24 * 60 * 60 * 1000; // 24h 内不重抓

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(taskId, msg, level = 'info') {
  bus.emit(LOG_EVT, { id: taskId || 'shopify', msg, level, ts: Date.now() });
}

export function domainOf(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

// 从 link_url 提取 Shopify product handle: /products/some-handle?utm=... → "some-handle"
export function productHandleOf(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const m = u.pathname.match(/\/products\/([^/?#.]+)/);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

async function fetchJSON(url) {
  if (!isPublicUrl(url)) return { ok: false, status: 0, reason: 'blocked: 非公网地址' };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), REQ_TIMEOUT);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!res.ok) return { ok: false, status: res.status };
    if (Number(res.headers.get('content-length') || 0) > MAX_RESPONSE_BYTES) {
      return { ok: false, status: 413, reason: 'too-large' };
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return { ok: false, status: 415, reason: 'not-json' };
    const body = await res.json().catch(() => null);
    return { ok: true, body };
  } catch (e) {
    return { ok: false, status: 0, reason: e.message };
  } finally {
    clearTimeout(t);
  }
}

async function fetchHTML(url) {
  if (!isPublicUrl(url)) return { ok: false, status: 0, reason: 'blocked: 非公网地址' };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), REQ_TIMEOUT);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,*/*' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!res.ok) return { ok: false, status: res.status };
    const text = await res.text();
    return { ok: true, text, headers: res.headers };
  } catch (e) {
    return { ok: false, status: 0, reason: e.message };
  } finally {
    clearTimeout(t);
  }
}

// 检测建站平台。先看首页 HTML 里的指纹。
async function detectPlatform(domain) {
  const r = await fetchHTML(`https://${domain}/`);
  if (!r.ok) return { platform: 'unknown', reason: `home ${r.status}` };
  const html = r.text.toLowerCase();
  const xPoweredBy = r.headers.get('x-powered-by') || '';
  const xShopify = r.headers.get('x-shopid') || r.headers.get('x-shardid');

  if (xShopify || html.includes('cdn.shopify.com') || html.includes('shopify.theme') || html.includes('window.shopify')) return { platform: 'shopify' };
  if (html.includes('woocommerce') || /wp-content\/plugins\/woocommerce/.test(html)) return { platform: 'woocommerce' };
  if (html.includes('shoplazza') || html.includes('cdn.shoplazza')) return { platform: 'shoplazza' };
  if (html.includes('shopline') || html.includes('cdn.shoplineapp')) return { platform: 'shopline' };
  if (xPoweredBy && xPoweredBy.toLowerCase().includes('shopify')) return { platform: 'shopify' };
  return { platform: 'unknown' };
}

// 抓 Shopify /products.json 翻页拿全
async function scrapeShopifyProducts(domain) {
  const products = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await fetchJSON(`https://${domain}/products.json?limit=250&page=${page}`);
    if (!r.ok) break;
    const arr = Array.isArray(r.body?.products) ? r.body.products : [];
    if (arr.length === 0) break;
    products.push(...arr);
    if (arr.length < 250) break;
    await sleep(REQ_DELAY_MS);
  }
  return products;
}

function median(nums) {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function summarizeProducts(products) {
  const now = Date.now();
  const D = 86400_000;
  let new7 = 0, new30 = 0, new90 = 0;
  const prices = [];
  let oos = 0;
  let currency = null;

  let topProduct = null;
  let topScore = -Infinity;
  let newestAt = null;                 // ISO 日期字符串,最近一次产品上架
  const productsMap = {};              // handle -> published_at_iso(给 heat 的 fast_test_match 用)

  for (const p of products) {
    const pub = p.published_at || p.created_at;
    if (pub && p.handle) {
      productsMap[p.handle] = pub;
      if (!newestAt || Date.parse(pub) > Date.parse(newestAt)) newestAt = pub;
      const age = now - Date.parse(pub);
      if (age < 7 * D) new7++;
      if (age < 30 * D) new30++;
      if (age < 90 * D) new90++;
    }
    const variants = Array.isArray(p.variants) ? p.variants : [];
    if (variants.length > 0 && variants.every((v) => v.available === false)) oos++;
    for (const v of variants) {
      const pr = parseFloat(v.price);
      if (!Number.isNaN(pr) && pr > 0) prices.push(pr);
      if (!currency && v.compare_at_price !== undefined) {
        // shopify products.json 不直接带 currency,留空
      }
    }
    // top product = published 较新 + 多个 variant(粗略)
    const recencyScore = pub ? Math.max(0, 90 - (now - Date.parse(pub)) / D) : 0;
    const score = recencyScore + (variants.length || 0);
    if (score > topScore) {
      topScore = score;
      topProduct = {
        title: p.title,
        handle: p.handle,
        price: variants[0]?.price ? parseFloat(variants[0].price) : null,
        image: p.images?.[0]?.src || null,
        url: `https://${'__DOMAIN__'}/products/${p.handle}`, // 占位,外面替换
      };
    }
  }

  return {
    product_count: products.length,
    price_min: prices.length ? Math.min(...prices) : null,
    price_max: prices.length ? Math.max(...prices) : null,
    price_median: median(prices),
    price_currency: currency,
    new_7d: new7,
    new_30d: new30,
    new_90d: new90,
    oos_rate: products.length ? oos / products.length : null,
    top_product: topProduct,
    newest_product_at: newestAt,
    products_map: productsMap,
  };
}

const getStmt = () => db.prepare('SELECT * FROM landing_pages WHERE domain=?');
const upsertStmt = () =>
  db.prepare(`
INSERT INTO landing_pages (domain, platform, product_count, price_min, price_max, price_median, price_currency,
  new_7d, new_30d, new_90d, oos_rate, top_product, newest_product_at, products_map, scraped_at, error)
VALUES (@domain, @platform, @product_count, @price_min, @price_max, @price_median, @price_currency,
  @new_7d, @new_30d, @new_90d, @oos_rate, @top_product, @newest_product_at, @products_map, @scraped_at, @error)
ON CONFLICT(domain) DO UPDATE SET
  platform          = excluded.platform,
  product_count     = excluded.product_count,
  price_min         = excluded.price_min,
  price_max         = excluded.price_max,
  price_median      = excluded.price_median,
  price_currency    = excluded.price_currency,
  new_7d            = excluded.new_7d,
  new_30d           = excluded.new_30d,
  new_90d           = excluded.new_90d,
  oos_rate          = excluded.oos_rate,
  top_product       = excluded.top_product,
  newest_product_at = excluded.newest_product_at,
  products_map      = excluded.products_map,
  scraped_at        = excluded.scraped_at,
  error             = excluded.error
`);

export async function scrapeDomain(domain, { taskId, force = false } = {}) {
  const get = getStmt();
  const existing = get.get(domain);
  if (!force && existing && existing.scraped_at && Date.now() - existing.scraped_at < CACHE_FRESH_MS) {
    return { domain, skipped: true, cached: existing };
  }

  const upsert = upsertStmt();
  const baseRow = {
    domain,
    platform: 'unknown',
    product_count: null,
    price_min: null,
    price_max: null,
    price_median: null,
    price_currency: null,
    new_7d: null,
    new_30d: null,
    new_90d: null,
    oos_rate: null,
    top_product: null,
    newest_product_at: null,
    products_map: null,
    scraped_at: Date.now(),
    error: null,
  };

  try {
    const det = await detectPlatform(domain);
    baseRow.platform = det.platform;
    if (det.platform !== 'shopify') {
      upsert.run(baseRow);
      return { domain, platform: det.platform, scraped: false };
    }

    const products = await scrapeShopifyProducts(domain);
    const summary = summarizeProducts(products);
    if (summary.top_product?.url) summary.top_product.url = summary.top_product.url.replace('__DOMAIN__', domain);
    upsert.run({
      ...baseRow,
      product_count: summary.product_count,
      price_min: summary.price_min,
      price_max: summary.price_max,
      price_median: summary.price_median,
      price_currency: summary.price_currency,
      new_7d: summary.new_7d,
      new_30d: summary.new_30d,
      new_90d: summary.new_90d,
      oos_rate: summary.oos_rate,
      top_product: summary.top_product ? JSON.stringify(summary.top_product) : null,
      newest_product_at: summary.newest_product_at || null,
      products_map: summary.products_map ? JSON.stringify(summary.products_map) : null,
    });
    return { domain, platform: 'shopify', scraped: true, summary };
  } catch (e) {
    upsert.run({ ...baseRow, error: e.message || String(e) });
    log(taskId, `${domain} 抓取失败: ${e.message}`, 'error');
    return { domain, error: e.message };
  }
}

// 对某个任务下"所有去重 domain"批量抓取
export async function scrapeTaskLandings({ taskId, force = false }) {
  const rows = db.prepare(`SELECT DISTINCT link_url FROM ads WHERE task_id = ? AND link_url IS NOT NULL`).all(taskId);
  const domains = Array.from(new Set(rows.map((r) => domainOf(r.link_url)).filter(Boolean)));
  if (domains.length === 0) {
    log(taskId, '没有可抓取的落地页 domain');
    return { total: 0 };
  }

  log(taskId, `开始抓取落地页:${domains.length} 个 domain`);
  let shopify = 0, other = 0, skipped = 0, failed = 0;
  for (let i = 0; i < domains.length; i++) {
    const d = domains[i];
    const r = await scrapeDomain(d, { taskId, force });
    if (r.skipped) skipped++;
    else if (r.platform === 'shopify') shopify++;
    else if (r.error) failed++;
    else other++;
    if ((i + 1) % 5 === 0 || i === domains.length - 1) {
      log(taskId, `[landing ${i + 1}/${domains.length}] shopify=${shopify} other=${other} skipped=${skipped} failed=${failed}`);
    }
    await sleep(DOMAIN_DELAY_MS);
  }

  log(taskId, `落地页抓取完成: shopify=${shopify} other=${other} skipped=${skipped} failed=${failed}`);
  return { total: domains.length, shopify, other, skipped, failed };
}
