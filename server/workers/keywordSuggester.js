import db from '../db.js';
import { generateJSON, modelOf } from '../llm/index.js';
import { domainOf } from './shopifyWorker.js';
import { computeHeat, buildPageStats } from '../heatScore.js';

// 从库里高分广告 + 已知关键词出发,让 LLM 建议下一批 long-tail 关键词
const PROMPT_SCHEMA = `
You are an expert ecommerce keyword strategist helping an indie store operator find FB/IG ad inspiration.

Given:
- The keywords already used (so you avoid duplicates)
- A sample of the user's best ads (high heat score, shopify stores) — these reveal what's working
- The categories most-represented in their library

Suggest 12-20 NEW long-tail keywords they should try next. Aim for:
- Specific product names or use-cases, not generic brand names or retail chains
- Mix of: adjacent niches (similar products, different angle) + deeper drilling (more specific use-cases)
- Avoid retail chain brand names (chewy, petco, walmart, etc.)
- English keywords, lowercase

Return ONLY this JSON shape:
{
  "suggestions": [
    {
      "keyword": "cat backpack window",
      "reason": "1 short sentence: why this term, what kind of advertiser/product it'd surface",
      "priority": "high" | "medium" | "low",
      "type": "adjacent" | "deeper"
    }
  ]
}

中文 reasons. No markdown, no commentary.
`.trim();

export async function suggestKeywords({ provider, apiKey, userId, sampleSize = 30 }) {
  if (!apiKey) throw new Error('LLM API key 缺失');
  if (!userId) throw new Error('userId required');

  // 拉本用户全库,算 heat,挑 top N(Shopify 优先)
  const adsAll = db.prepare(`SELECT * FROM ads WHERE user_id=?`).all(userId);
  const pageStats = buildPageStats(adsAll.map((r) => ({
    ...r,
    _product_handle: null, // 这里不算 product_concentration 没问题
  })));

  const domains = Array.from(new Set(adsAll.map((r) => domainOf(r.link_url)).filter(Boolean)));
  let landingByDomain = new Map();
  if (domains.length > 0) {
    const placeholders = domains.map(() => '?').join(',');
    const lps = db.prepare(`SELECT * FROM landing_pages WHERE domain IN (${placeholders})`).all(...domains);
    landingByDomain = new Map(lps.map((l) => [l.domain, l]));
  }
  const tagsAll = db.prepare(`SELECT * FROM ad_tags WHERE user_id=?`).all(userId);
  const tagByAd = new Map(tagsAll.map((t) => [t.ad_id, t]));

  const scored = adsAll.map((ad) => {
    const d = domainOf(ad.link_url);
    const landing = d ? landingByDomain.get(d) || null : null;
    const pageStat = ad.page_id ? pageStats.get(ad.page_id) : null;
    const heat = computeHeat({ ad, landing, pageStat });
    const tag = tagByAd.get(ad.ad_id);
    return { ad, landing, tag, heat };
  });

  // 排序:Shopify 优先 + 热度降序
  scored.sort((a, b) => {
    const aShop = a.landing?.platform === 'shopify' ? 1 : 0;
    const bShop = b.landing?.platform === 'shopify' ? 1 : 0;
    if (aShop !== bShop) return bShop - aShop;
    return b.heat.score - a.heat.score;
  });

  const sample = scored.slice(0, sampleSize);

  // 拼上下文
  const usedKeywords = Array.from(new Set(adsAll.map((a) => a.keyword).filter(Boolean)));
  const categoryCount = new Map();
  for (const t of tagsAll) {
    if (t.category) categoryCount.set(t.category, (categoryCount.get(t.category) || 0) + 1);
  }
  const topCategories = Array.from(categoryCount.entries())
    .sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([v, n]) => ({ v, n }));

  const sampleCompact = sample.map((s) => ({
    page: s.ad.page_name,
    body: (s.ad.body_text || '').slice(0, 300),
    domain: s.landing?.domain,
    platform: s.landing?.platform,
    category: s.tag?.category,
    heat: s.heat.score,
    keyword: s.ad.keyword,
  }));

  const prompt = `${PROMPT_SCHEMA}

USED KEYWORDS (avoid these):
${JSON.stringify(usedKeywords)}

TOP CATEGORIES IN LIBRARY:
${JSON.stringify(topCategories)}

SAMPLE OF BEST ADS (${sample.length}):
${JSON.stringify(sampleCompact, null, 2)}

Now produce the JSON suggestions.`;

  const result = await generateJSON({ provider, apiKey, prompt, timeoutMs: 60_000 });
  if (!result?.suggestions || !Array.isArray(result.suggestions)) {
    throw new Error('LLM 返回结构异常');
  }
  return {
    provider,
    model: modelOf(provider),
    sample_size: sample.length,
    used_keywords: usedKeywords,
    suggestions: result.suggestions,
  };
}
