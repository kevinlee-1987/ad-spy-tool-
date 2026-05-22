import db from '../db.js';
import { generateJSON, modelOf } from '../llm/index.js';
import { domainOf, productHandleOf } from './shopifyWorker.js';

const PRODUCT_FETCH_TIMEOUT = 12_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; AdSpyToolBot/0.1)';

// 抓某个 Shopify product 的详情(标题、描述、价格、变体)用于 LLM 上下文
async function fetchProductDetail(domain, handle) {
  if (!domain || !handle) return null;
  const url = `https://${domain}/products/${handle}.json`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), PRODUCT_FETCH_TIMEOUT);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    const body = await res.json().catch(() => null);
    const p = body?.product;
    if (!p) return null;
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const prices = variants.map((v) => parseFloat(v.price)).filter((x) => !Number.isNaN(x) && x > 0);
    return {
      title: p.title,
      handle: p.handle,
      vendor: p.vendor,
      product_type: p.product_type,
      tags: Array.isArray(p.tags) ? p.tags : (typeof p.tags === 'string' ? p.tags.split(',').map((x) => x.trim()) : []),
      body_html_excerpt: stripHtml(p.body_html).slice(0, 800),
      published_at: p.published_at,
      created_at: p.created_at,
      variants_count: variants.length,
      price_min: prices.length ? Math.min(...prices) : null,
      price_max: prices.length ? Math.max(...prices) : null,
      compare_at_price: variants[0]?.compare_at_price || null,
      available: variants.some((v) => v.available),
      oos: variants.length > 0 && variants.every((v) => v.available === false),
      images_count: Array.isArray(p.images) ? p.images.length : 0,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function stripHtml(s) {
  if (!s) return '';
  return String(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

const ANALYSIS_SCHEMA = `
You are an expert ecommerce ad analyst helping an indie store operator evaluate competitor ads on Facebook/Instagram.

Given the AD + LANDING PAGE + PRODUCT context below, return a JSON object with these exact keys:

{
  "product_assessment": {
    "summary": "1-2 sentences: what this product is and who it's for",
    "selling_potential": "high" | "medium" | "low",
    "reasoning": "why this potential rating, 2-3 sentences"
  },
  "creative_breakdown": {
    "hook": "the main attention-grabber in the ad copy/visuals, 1 sentence",
    "value_prop": "core value proposition being sold, 1 sentence",
    "cta_strength": "evaluation of CTA fit, 1 sentence",
    "what_works": ["3-5 bullet items, specific elements worth copying"],
    "what_to_improve": ["2-4 bullets, weaknesses if you were to replicate"]
  },
  "store_assessment": {
    "maturity": "early" | "growing" | "established",
    "specialization": "vertical they focus on, 1 sentence",
    "follow_worthy": true | false,
    "notes": "1-2 sentences on what makes this store interesting (or not)"
  },
  "opportunity_for_you": {
    "should_copy": true | false,
    "angle_to_differentiate": "if you were to sell similar product, what unique angle to take, 1-2 sentences",
    "next_steps": ["2-4 concrete action items: keywords to test / creatives to make / product types to source"]
  },
  "red_flags": ["0-4 items: potential pitfalls or signs this isn't actually selling well"]
}

Be specific and actionable. Avoid generic platitudes. Write in 中文 (Chinese).
Return ONLY the JSON object, no markdown, no commentary.
`.trim();

function buildPrompt({ ad, landing, tag, productDetail, heat }) {
  const ctx = {
    ad: {
      page_name: ad.page_name,
      body_text: (ad.body_text || '').slice(0, 1500),
      cta_text: ad.cta_text,
      cta_type: ad.cta_type,
      link_url: ad.link_url,
      display_format: ad.display_format,
      is_video: !!ad.is_video,
      countries: ad.countries,
      delivery_start: ad.delivery_start_time,
      delivery_stop: ad.delivery_stop_time,
      is_active: !!ad.is_active,
      total_active_days: ad.total_active_seconds ? Math.floor(ad.total_active_seconds / 86400) : null,
    },
    llm_tag: tag ? {
      category: tag.category,
      creative_type: tag.creative_type,
      selling_point: tag.selling_point,
      price_range: tag.price_range,
    } : null,
    heat: heat ? { score: heat.score, level: heat.level, source: heat.source } : null,
    landing: landing ? {
      domain: landing.domain,
      platform: landing.platform,
      product_count: landing.product_count,
      price_range_usd: [landing.price_min, landing.price_max],
      price_median_usd: landing.price_median,
      new_products_7d: landing.new_7d,
      new_products_30d: landing.new_30d,
      new_products_90d: landing.new_90d,
      out_of_stock_pct: landing.oos_rate != null ? Math.round(landing.oos_rate * 100) : null,
      newest_product_at: landing.newest_product_at,
    } : null,
    landing_product: productDetail,
  };

  return `${ANALYSIS_SCHEMA}

CONTEXT:
${JSON.stringify(ctx, null, 2)}

Now produce the JSON analysis.`;
}

export async function analyzeAd({ adId, provider, apiKey, force = false }) {
  const ad = db.prepare('SELECT * FROM ads WHERE ad_id=?').get(adId);
  if (!ad) throw new Error('ad not found');

  // 缓存
  if (!force) {
    const cached = db.prepare('SELECT * FROM ad_analyses WHERE ad_id=?').get(adId);
    if (cached) {
      return {
        analysis: JSON.parse(cached.analysis),
        provider: cached.provider,
        model: cached.model,
        created_at: cached.created_at,
        cached: true,
      };
    }
  }

  if (!apiKey) throw new Error('LLM API key 缺失');

  // 拉 landing
  const domain = domainOf(ad.link_url);
  const landing = domain ? db.prepare('SELECT * FROM landing_pages WHERE domain=?').get(domain) : null;
  // 拉 tag
  const tag = db.prepare('SELECT * FROM ad_tags WHERE ad_id=?').get(adId);
  // 拉 product detail(Shopify only)
  let productDetail = null;
  if (landing?.platform === 'shopify') {
    const handle = productHandleOf(ad.link_url);
    if (handle) {
      productDetail = await fetchProductDetail(domain, handle);
    }
    // 如果没有具体产品,用 top_product 兜底
    if (!productDetail && landing.top_product) {
      try {
        const tp = JSON.parse(landing.top_product);
        if (tp?.handle) productDetail = await fetchProductDetail(domain, tp.handle);
      } catch {}
    }
  }

  // 拼 heat(从已有 heatScore 重新算 — 但这里没有 pageStats,简化跳过 heat,或者只传基本指标)
  const heat = null; // 简化,heat 在卡片上能看到,分析里不必再算

  // 解析 countries / parsing
  let countries = null;
  try { countries = ad.countries ? JSON.parse(ad.countries) : null; } catch {}
  const adForPrompt = { ...ad, countries };

  const prompt = buildPrompt({ ad: adForPrompt, landing, tag, productDetail, heat });
  const result = await generateJSON({ provider, apiKey, prompt, timeoutMs: 60_000 });

  const now = Date.now();
  db.prepare(`
    INSERT OR REPLACE INTO ad_analyses (ad_id, user_id, analysis, provider, model, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(adId, ad.user_id, JSON.stringify(result), provider, modelOf(provider), now);

  return {
    analysis: result,
    provider,
    model: modelOf(provider),
    created_at: now,
    cached: false,
  };
}

export function getCachedAnalysis(adId) {
  const row = db.prepare('SELECT * FROM ad_analyses WHERE ad_id=?').get(adId);
  if (!row) return null;
  return {
    analysis: JSON.parse(row.analysis),
    provider: row.provider,
    model: row.model,
    created_at: row.created_at,
  };
}
