// 12 信号合成的热度评分(0-100)。
//
// 信号分 3 组,权重总和 100:
//
//   A. Shopify store 健康度(只有 shopify landing 才贡献,否则全 0)— 40 分
//      A1 new_ratio          10  新品占比 new_30d / SKU
//      A2 new_abs             7  新品规模 log(new_30d)
//      A3 oos                10  断货适中度,钟形 5-20% 最优
//      A4 price_focus         5  价格段聚焦 (max-min)/median 越小越聚焦
//      A5 fast_test_match     8  广告开投 ≤ 14 天内有新品(指向产品或最新产品)
//
//   B. Page-level 投放强度(所有广告都算)— 35 分
//      B1 page_ad_count       8  page 下广告数
//      B2 page_max_days       8  page 下最长广告活跃天数
//      B3 distinct_creatives  6  page 下不同图/视频数(创意迭代)
//      B4 keyword_recall      6  page 被几个不同关键词命中
//      B5 product_concentration 7 该 page 多条广告集中打同一 product
//
//   C. Ad-level 成熟度(单条广告)— 25 分
//      C1 is_dpa              5  display_format = DPA/DCO(模板上量)
//      C2 cta_conversion      8  CTA = shop_now / order_now / buy_now / sign_up 等转化阶段
//      C3 utm_complexity      4  link_url query string 参数数 ≥ 5
//      C4 video_premium       8  是 video 广告(成本高 = 验证过)
//
//   (总 100,无 shopify 时最高约 60)

const VIDEO_FORMAT_RE = /VIDEO|VIDEO_AUTOPLAY/i;
const DPA_FORMAT_RE = /DPA|DCO|DYNAMIC/i;
const CTA_CONVERSION = new Set([
  'SHOP_NOW', 'BUY_NOW', 'ORDER_NOW', 'GET_OFFER', 'SUBSCRIBE',
  'SIGN_UP', 'INSTALL_NOW', 'DOWNLOAD', 'GET_QUOTE', 'CONTACT_US',
]);

export function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

// ---------- A. Shopify 信号 ----------

function s1NewRatio(new_30d, product_count) {
  if (!product_count || product_count <= 0 || new_30d == null) return 0;
  return clamp01(new_30d / product_count / 0.3);
}

function s2NewAbs(new_30d) {
  if (!new_30d || new_30d <= 0) return 0;
  return clamp01(Math.log10(new_30d + 1) / Math.log10(31));
}

function s3Oos(oos_rate) {
  if (oos_rate == null) return 0;
  return clamp01(1 - Math.abs(oos_rate - 0.10) / 0.20);
}

function s4PriceFocus(min, max, median) {
  if (min == null || max == null || !median || median <= 0) return 0;
  const spread = (max - min) / median;
  // spread <= 1.5 视为聚焦,>= 5 视为非常散
  return clamp01(1 - (spread - 1.5) / 3.5);
}

function s5FastTestMatch(ad, landing) {
  if (!landing || landing.platform !== 'shopify') return 0;
  if (!ad.delivery_start_time) return 0;
  const adStart = Date.parse(ad.delivery_start_time);
  if (Number.isNaN(adStart)) return 0;

  // 1) 优先:广告 link_url 指向具体 product,看那个 product 的 published_at
  let productAt = null;
  if (ad._product_handle && landing._products_map) {
    productAt = landing._products_map[ad._product_handle] || null;
  }
  // 2) 兜底:store 最新一次产品上架
  const refAt = productAt || landing.newest_product_at;
  if (!refAt) return 0;

  const days = Math.abs(adStart - Date.parse(refAt)) / 86400_000;
  // ≤ 7 天 = 1.0,14 天衰减到 0.5,30+ 天 = 0
  return clamp01(1 - days / 30) * (productAt ? 1 : 0.7); // 没指到具体产品时打 7 折
}

// ---------- B. Page 信号 ----------

function s6PageAdCount(adCount) {
  return clamp01((adCount || 0) / 10);
}

function s7PageMaxDays(maxDays) {
  return clamp01((maxDays || 0) / 90);
}

function s8DistinctCreatives(distinct, adCount) {
  if (!adCount) return 0;
  // 创意多样性比例;6 个以上视为高
  return clamp01((distinct || 0) / 6);
}

function s9KeywordRecall(kwCount) {
  if (!kwCount) return 0;
  // 1 个 = 0;3+ 个 = 1
  return clamp01((kwCount - 1) / 2);
}

function s10ProductConcentration(sameProductAds, pageAdCount) {
  if (!pageAdCount || pageAdCount < 2) return 0;
  // 同 page 内,该产品的广告占比;> 50% 视为强集中
  return clamp01((sameProductAds || 1) / pageAdCount / 0.5);
}

// ---------- C. Ad 信号 ----------

function s11IsDpa(displayFormat) {
  if (!displayFormat) return 0;
  return DPA_FORMAT_RE.test(displayFormat) ? 1 : 0;
}

function s12CtaConversion(ctaType) {
  if (!ctaType) return 0;
  return CTA_CONVERSION.has(String(ctaType).toUpperCase()) ? 1 : 0;
}

function s13UtmComplexity(url) {
  if (!url) return 0;
  try {
    const u = new URL(url);
    const n = Array.from(u.searchParams.keys()).length;
    if (n >= 5) return 1;
    return clamp01(n / 5);
  } catch {
    return 0;
  }
}

function s14VideoPremium(displayFormat, isVideo) {
  if (isVideo || (displayFormat && VIDEO_FORMAT_RE.test(displayFormat))) return 1;
  return 0;
}

export function levelOf(score) {
  if (score >= 75) return 'burning';
  if (score >= 55) return 'hot';
  if (score >= 30) return 'warm';
  return 'cold';
}

// ad 期望预先附:
//   ad._product_handle  (从 link_url 提)
// landing 期望预先附:
//   landing._products_map  (JSON parse 过的)
// pageStat = { ad_count, max_days, distinct_creatives, keyword_recall, product_handle_counts: Map }
export function computeHeat({ ad, landing, pageStat }) {
  const hasShopify = landing && landing.platform === 'shopify' && landing.product_count != null;

  const S1 = hasShopify ? s1NewRatio(landing.new_30d, landing.product_count) : 0;
  const S2 = hasShopify ? s2NewAbs(landing.new_30d) : 0;
  const S3 = hasShopify ? s3Oos(landing.oos_rate) : 0;
  const S4 = hasShopify ? s4PriceFocus(landing.price_min, landing.price_max, landing.price_median) : 0;
  const S5 = hasShopify ? s5FastTestMatch(ad, landing) : 0;

  const S6 = s6PageAdCount(pageStat?.ad_count);
  const S7 = s7PageMaxDays(pageStat?.max_days);
  const S8 = s8DistinctCreatives(pageStat?.distinct_creatives, pageStat?.ad_count);
  const S9 = s9KeywordRecall(pageStat?.keyword_recall);
  const sameProductAds = ad._product_handle && pageStat?.product_handle_counts
    ? pageStat.product_handle_counts.get(ad._product_handle) || 0
    : 0;
  const S10 = s10ProductConcentration(sameProductAds, pageStat?.ad_count);

  const S11 = s11IsDpa(ad.display_format);
  const S12 = s12CtaConversion(ad.cta_type);
  const S13 = s13UtmComplexity(ad.link_url);
  const S14 = s14VideoPremium(ad.display_format, ad.is_video);

  // 权重(总 100):A=40, B=35, C=25
  const score = Math.round(
    S1 * 10 + S2 * 7 + S3 * 10 + S4 * 5 + S5 * 8 +
    S6 * 8 + S7 * 8 + S8 * 6 + S9 * 6 + S10 * 7 +
    S11 * 5 + S12 * 8 + S13 * 4 + S14 * 8
  );

  return {
    score,
    level: levelOf(score),
    source: hasShopify ? 'full' : 'page-only',
    breakdown: {
      new_ratio: S1,
      new_abs: S2,
      oos: S3,
      price_focus: S4,
      fast_test: S5,
      page_ad_count: S6,
      page_max_days: S7,
      distinct_creatives: S8,
      keyword_recall: S9,
      product_concentration: S10,
      is_dpa: S11,
      cta_conversion: S12,
      utm_complexity: S13,
      video_premium: S14,
    },
  };
}

// 一次性算 page 统计:{ page_id => { ad_count, max_days, distinct_creatives, keyword_recall, product_handle_counts } }
// rows 期望:{ page_id, total_active_seconds, image_url, video_url, keyword, _product_handle }
export function buildPageStats(rows) {
  const tmp = new Map();
  for (const r of rows) {
    if (!r.page_id) continue;
    let cur = tmp.get(r.page_id);
    if (!cur) {
      cur = {
        ad_count: 0,
        max_days: 0,
        _creatives: new Set(),
        _keywords: new Set(),
        product_handle_counts: new Map(),
      };
      tmp.set(r.page_id, cur);
    }
    cur.ad_count++;
    const days = r.total_active_seconds ? Math.floor(r.total_active_seconds / 86400) : 0;
    if (days > cur.max_days) cur.max_days = days;
    const creative = r.video_url || r.image_url;
    if (creative) cur._creatives.add(creative);
    if (r.keyword) cur._keywords.add(r.keyword);
    if (r._product_handle) {
      cur.product_handle_counts.set(
        r._product_handle,
        (cur.product_handle_counts.get(r._product_handle) || 0) + 1,
      );
    }
  }
  // 收尾:Set → 计数
  const out = new Map();
  for (const [k, v] of tmp) {
    out.set(k, {
      ad_count: v.ad_count,
      max_days: v.max_days,
      distinct_creatives: v._creatives.size,
      keyword_recall: v._keywords.size,
      product_handle_counts: v.product_handle_counts,
    });
  }
  return out;
}
