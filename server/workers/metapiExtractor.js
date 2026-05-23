// metapi.io 单条广告 → ads 表行
// 字段映射对照 (metapi → ads):
//   provider_id          → ad_id (主键)
//   provider_page_id     → page_id
//   provider_page_name   → page_name
//   bodies[0]            → body_text
//   captions[0]          → link_url (拼 https:// 当落地页 URL)
//   cta_text             → cta_text
//   original_image_url   → image_url
//   video_hd_url || _sd_url → video_url
//   countries[]          → countries (JSON)
//   data_sources[]       → publisher_platforms (JSON; FACEBOOK/INSTAGRAM)
//   delivery_start_time  → 截 YYYY-MM-DD
//   delivery_stop_time   → 同上;null 表示在投
//   is_active            → delivery_stop_time == null ? 1 : 0
//   is_video             → 有 video_url 就 1
//   display_format       → 推断 VIDEO / IMAGE
//   total_active_seconds → (stop || now) - start, 单位秒
//
// 注:cta_type metapi 不返回,留 null

function isoDate(v) {
  if (!v) return null;
  if (typeof v === 'string') return v.slice(0, 10);
  if (typeof v === 'number') {
    const ms = v > 10_000_000_000 ? v : v * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return null;
}

function parseMs(v) {
  if (!v) return null;
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  if (typeof v === 'number') return v > 10_000_000_000 ? v : v * 1000;
  return null;
}

export function extractMetapiAdRow(item, { keyword, country, taskId }) {
  const adId = String(item.provider_id || item.id || item.ad_id || '').trim();
  if (!adId) return null;

  const imageUrl = item.original_image_url || item.resized_image_url || item.image_url || null;
  const videoUrl = item.video_hd_url || item.video_sd_url || item.video_url || null;
  const isVideo = videoUrl ? 1 : 0;

  const startMs = parseMs(item.delivery_start_time);
  const stopMs = parseMs(item.delivery_stop_time);
  const isActive = item.delivery_stop_time == null ? 1 : 0;
  const endMs = stopMs || (isActive ? Date.now() : startMs);
  const totalActiveSeconds = startMs && endMs ? Math.max(0, Math.floor((endMs - startMs) / 1000)) : null;

  // captions 通常是 domain 字符串如 "shopify.com" — 拼成 URL 让 Shopify worker 能拿 domain
  const caption = Array.isArray(item.captions) ? item.captions.find((c) => c && typeof c === 'string') : null;
  let linkUrl = item.link_url || null;
  if (!linkUrl && caption) {
    linkUrl = caption.startsWith('http') ? caption : `https://${caption.replace(/^\/+/, '')}`;
  }

  const platforms = Array.isArray(item.data_sources) ? item.data_sources
    : Array.isArray(item.publisher_platforms) ? item.publisher_platforms
    : null;

  const countriesArr = Array.isArray(item.countries) && item.countries.length ? item.countries
    : country ? [country] : null;

  const body = Array.isArray(item.bodies) ? item.bodies.find((b) => b && typeof b === 'string') : item.body_text;

  return {
    ad_id: adId,
    task_id: taskId,
    keyword: keyword || null,
    page_id: item.provider_page_id || item.page_id || null,
    page_name: item.provider_page_name || item.page_name || null,
    link_url: linkUrl,
    image_url: imageUrl,
    video_url: videoUrl,
    display_format: isVideo ? 'VIDEO' : (imageUrl ? 'IMAGE' : null),
    cta_text: item.cta_text || null,
    cta_type: null, // metapi 不返回
    is_active: isActive,
    is_video: isVideo,
    total_active_seconds: totalActiveSeconds,
    delivery_start_time: isoDate(item.delivery_start_time),
    delivery_stop_time: isoDate(item.delivery_stop_time),
    publisher_platforms: platforms ? JSON.stringify(platforms) : null,
    countries: countriesArr ? JSON.stringify(countriesArr) : null,
    body_text: body || null,
  };
}
