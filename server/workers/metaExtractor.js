// Meta 官方 Ad Library API 返回的字段 → DB 行字段
// 与第三方源(SearchApi/metapi)的差异:官方 API **不返回** image_url / video_url / cta_text / cta_type,
// 只给文案/落地域名/快照链接。是 Meta 自己的接口限制,不是 bug。

function normalizeDate(s) {
  if (!s) return null;
  // 形如 "2024-03-15T07:00:00+0000",取日期段
  return String(s).slice(0, 10);
}

function joinTexts(arr) {
  if (!Array.isArray(arr)) return null;
  const arr2 = arr.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean);
  if (arr2.length === 0) return null;
  return arr2.join('\n');
}

export function extractMetaAdRow(item, { keyword, country, taskId }) {
  const startISO = item.ad_delivery_start_time || null;
  const stopISO = item.ad_delivery_stop_time || null;
  const startMs = startISO ? Date.parse(startISO) : null;
  const stopMs = stopISO ? Date.parse(stopISO) : null;
  const now = Date.now();

  const isActive = !stopMs || stopMs > now ? 1 : 0;
  const totalActiveSeconds = startMs ? Math.max(0, Math.floor(((isActive ? now : stopMs) - startMs) / 1000)) : null;

  // 文案:body + headline + description 拼一起,丢到 body_text 让全文搜索能命中
  const bodyText = [
    joinTexts(item.ad_creative_bodies),
    joinTexts(item.ad_creative_link_titles),
    joinTexts(item.ad_creative_link_descriptions),
  ].filter(Boolean).join('\n---\n') || null;

  // 官方 API 不给 link_url,有 ad_creative_link_captions (常是裸域名,如 example.com)。
  // 没域名的情况下用 ad_snapshot_url(指向 FB 广告库页面)兜底。
  const captionDomain = Array.isArray(item.ad_creative_link_captions) && item.ad_creative_link_captions[0]
    ? String(item.ad_creative_link_captions[0]).trim()
    : null;
  const linkUrl = captionDomain
    ? (/^https?:\/\//i.test(captionDomain) ? captionDomain : `https://${captionDomain}`)
    : (item.ad_snapshot_url || null);

  const platforms = Array.isArray(item.publisher_platforms) ? item.publisher_platforms : null;

  return {
    ad_id: String(item.id),
    task_id: taskId,
    keyword: keyword || null,
    page_id: item.page_id || null,
    page_name: item.page_name || null,
    link_url: linkUrl,
    image_url: null,
    video_url: null,
    display_format: null,
    cta_text: null,
    cta_type: null,
    is_active: isActive,
    is_video: 0,
    total_active_seconds: totalActiveSeconds,
    delivery_start_time: normalizeDate(startISO),
    delivery_stop_time: isActive ? null : normalizeDate(stopISO),
    publisher_platforms: platforms ? JSON.stringify(platforms) : null,
    countries: country ? JSON.stringify([country]) : null,
    body_text: bodyText,
  };
}
