// 固定打标维度:category / creative_type / selling_point / price_range
// 输入:精简后的广告对象数组(避免把无关字段送给 LLM 浪费 token)
// 输出:严格 JSON 数组,与输入下标一一对应

// 收敛后的品类清单 —— LLM 必须从这里选一个。改这里就改了打标行为(只影响新打标的广告)。
export const ALLOWED_CATEGORIES = [
  'home-kitchen',          // 家居厨房用品
  'home-decor',            // 家居装饰
  'outdoor-garden',        // 户外园艺
  'apparel-fashion',       // 服装鞋帽
  'jewelry-accessories',   // 首饰配饰
  'beauty-personalcare',   // 美妆个护
  'health-wellness',       // 保健养生
  'fitness-sports',        // 健身运动
  'baby-kids',             // 母婴
  'toys-games',            // 玩具游戏
  'pet-supplies',          // 宠物用品
  '3c-gadgets',            // 3C 小电器/数码配件
  'home-appliance',        // 大家电
  'automotive',            // 汽车用品
  'tools-diy',             // 工具/DIY
  'office-stationery',     // 办公文具
  'food-beverage',         // 食品饮料
  'art-crafts',            // 手工艺
  'travel-luggage',        // 旅行箱包
  'adult',                 // 成人用品
  'other',                 // 兜底
];

export const TAG_SCHEMA_DESCRIPTION = `
You are tagging Facebook/Instagram ads from Meta Ad Library for an indie-store ad-intel tool.

For each ad, output a single JSON object with these fields:

- category: MUST be exactly ONE value from this fixed list (do not invent new values):
  ${ALLOWED_CATEGORIES.join(' | ')}
  If unsure or genuinely doesn't fit, use "other".
- creative_type: one of "image" | "video" | "carousel" | "ugc" | "demo" | "lifestyle" | "unknown". Prefer the more specific one if applicable.
- selling_point: 1-2 short phrases (comma-separated) for the main hook. Examples: "discount,limited time", "pain-relief", "easy-install", "gift idea". Use "unclear" if not derivable.
- price_range: one of "low" (<$30) | "mid" ($30-$100) | "high" (>$100) | "unknown". Infer from ad copy / landing url / display patterns. Use "unknown" liberally — better than guessing.
- confidence: number 0-1 representing your confidence in the category guess.

Return ONLY a JSON object with shape { "items": [ ...one object per input ad in same order... ] }. No markdown, no commentary.
`.trim();

export function buildTaggingPrompt(adsCompact) {
  return `${TAG_SCHEMA_DESCRIPTION}

Input ads (${adsCompact.length}):
${JSON.stringify(adsCompact, null, 2)}

Output the JSON array now.`;
}

// 把 ad row 压缩到 LLM 真正需要的字段
export function compactAdForLLM(ad) {
  return {
    i: ad.ad_id?.slice(-6),
    page: ad.page_name || undefined,
    body: truncate(ad.body_text, 400) || undefined,
    cta: ad.cta_text || undefined,
    link: ad.link_url || undefined,
    format: ad.display_format || undefined,
    is_video: !!ad.is_video || undefined,
  };
}

function truncate(s, n) {
  if (!s) return s;
  if (s.length <= n) return s;
  return s.slice(0, n) + '...';
}
