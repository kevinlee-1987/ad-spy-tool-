// SearchApi.io 原始广告 → DB 行字段(精简版,只抽要查询/筛选的列;完整 JSON 仍存 raw)

const IMAGE_URL_KEYS = ['resized_image_url', 'original_image_url', 'image_url'];
const VIDEO_THUMB_KEYS = [
  'video_preview_image_url',
  'preview_image_url',
  'thumbnail_url',
  'thumbnail',
  'image_url',
  'resized_image_url',
  'original_image_url',
];
const VIDEO_SRC_KEYS = ['video_sd_url', 'video_hd_url', 'video_url', 'sd_url', 'hd_url', 'src'];

function pickFirst(obj, keys) {
  if (!obj) return undefined;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v) return v;
  }
  return undefined;
}

function normalizeDate(d) {
  if (d == null) return undefined;
  if (typeof d === 'number') {
    const ms = d > 10_000_000_000 ? d : d * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  if (typeof d === 'string') return d.slice(0, 10);
  return undefined;
}

function probeCards(cards) {
  if (!cards?.length) return {};
  for (const c of cards) {
    const img = pickFirst(c.images?.[0], IMAGE_URL_KEYS) || pickFirst(c.videos?.[0], VIDEO_THUMB_KEYS) || c.video_preview_image_url || c.image_url;
    const vid = pickFirst(c.videos?.[0], VIDEO_SRC_KEYS) || c.video_sd_url || c.video_hd_url;
    if (img || vid) return { image: img, video: vid };
  }
  return {};
}

export function extractAdRow(item, { keyword, country, taskId }) {
  const snap = item.snapshot || {};
  const cardProbe = probeCards(snap.cards);
  const imageUrl = pickFirst(snap.images?.[0], IMAGE_URL_KEYS) || pickFirst(snap.videos?.[0], VIDEO_THUMB_KEYS) || cardProbe.image;
  const videoUrl = pickFirst(snap.videos?.[0], VIDEO_SRC_KEYS) || cardProbe.video;
  const fmt = (snap.display_format || '').toUpperCase();
  const isVideo = !!snap.videos?.[0] || !!cardProbe.video || fmt.includes('VIDEO') ? 1 : 0;

  return {
    ad_id: String(item.ad_archive_id),
    task_id: taskId,
    keyword: keyword || null,
    page_id: item.page_id || null,
    page_name: item.page_name || null,
    link_url: snap.link_url || null,
    image_url: imageUrl || null,
    video_url: videoUrl || null,
    display_format: snap.display_format || null,
    cta_text: snap.cta_text || null,
    cta_type: snap.cta_type || null,
    is_active: item.is_active ? 1 : 0,
    is_video: isVideo,
    total_active_seconds: typeof item.total_active_time === 'number' ? item.total_active_time : null,
    delivery_start_time: normalizeDate(item.start_date) || null,
    delivery_stop_time: item.is_active ? null : normalizeDate(item.end_date) || null,
    publisher_platforms: item.publisher_platform ? JSON.stringify(item.publisher_platform) : null,
    countries: country ? JSON.stringify([country]) : null,
    body_text: snap.body?.text || null,
  };
}
