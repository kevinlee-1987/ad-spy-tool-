import type { Ad } from '../types/ad';

interface SearchApiCard {
  body?: string | { text?: string };
  title?: string;
  images?: Record<string, string | undefined>[];
  videos?: Record<string, string | undefined>[];
  image_url?: string;
  video_preview_image_url?: string;
  video_sd_url?: string;
  video_hd_url?: string;
  link_url?: string;
  cta_text?: string;
  cta_type?: string;
}

interface SearchApiSnapshot {
  body?: { text?: string };
  caption?: string;
  title?: string;
  cta_text?: string;
  cta_type?: string;
  link_url?: string;
  display_format?: string;
  images?: Record<string, string | undefined>[];
  videos?: Record<string, string | undefined>[];
  cards?: SearchApiCard[];
}

interface SearchApiAd {
  ad_archive_id: string;
  page_id?: string;
  page_name?: string;
  start_date?: string | number;
  end_date?: string | number;
  is_active?: boolean;
  publisher_platform?: string[];
  total_active_time?: number;
  snapshot?: SearchApiSnapshot;
}

function normalizeDate(d: string | number | undefined): string | undefined {
  if (d == null) return undefined;
  if (typeof d === 'number') {
    const ms = d > 10_000_000_000 ? d : d * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  if (typeof d === 'string') {
    return d.slice(0, 10);
  }
  return undefined;
}

function pickFirst(obj: Record<string, string | undefined> | undefined, keys: string[]): string | undefined {
  if (!obj) return undefined;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v) return v;
  }
  return undefined;
}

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

const DPA_TEMPLATE_RE = /\{\{\s*\w+(\.\w+)*\s*\}\}/;

function hasTemplate(s: string | undefined): boolean {
  return !!s && DPA_TEMPLATE_RE.test(s);
}

// 从 cards[] 兜底找图/视频(DPA 的素材通常在这)
function probeCards(cards: SearchApiCard[] | undefined): {
  image?: string;
  video?: string;
  hasVideo: boolean;
} {
  if (!cards?.length) return { hasVideo: false };
  for (const c of cards) {
    const cardImg = pickFirst(c.images?.[0], IMAGE_URL_KEYS);
    const cardThumb = pickFirst(c.videos?.[0], VIDEO_THUMB_KEYS);
    const cardVideoSrc = pickFirst(c.videos?.[0], VIDEO_SRC_KEYS);
    const flatThumb = c.video_preview_image_url || c.image_url;
    const flatVideoSrc = c.video_sd_url || c.video_hd_url;
    const image = cardImg || cardThumb || flatThumb;
    const video = cardVideoSrc || flatVideoSrc;
    if (image || video) {
      return {
        image,
        video,
        hasVideo: !!(video || cardThumb || c.video_preview_image_url || c.videos?.length),
      };
    }
  }
  // cards 存在但都没素材;若任一 card 暗示视频(有 videos 数组),仍标 video
  const anyVideo = cards.some((c) => c.videos?.length || c.video_preview_image_url || c.video_sd_url);
  return { hasVideo: anyVideo };
}

export function normalizeSearchApiAd(item: SearchApiAd): Ad {
  const snap = item.snapshot || {};
  const image = snap.images?.[0];
  const video = snap.videos?.[0];

  const cardProbe = probeCards(snap.cards);

  const imageUrl =
    pickFirst(image, IMAGE_URL_KEYS) ||
    pickFirst(video, VIDEO_THUMB_KEYS) ||
    cardProbe.image;
  const videoUrl = pickFirst(video, VIDEO_SRC_KEYS) || cardProbe.video;

  const fmt = (snap.display_format || '').toUpperCase();
  const isVideo =
    !!video ||
    cardProbe.hasVideo ||
    fmt === 'VIDEO' ||
    fmt.includes('VIDEO');

  // DPA 判定:display_format 含 DCO/DPA,或 title/body/caption 含 {{var}} 模板
  const bodyText = snap.body?.text;
  const isDynamic =
    fmt.includes('DCO') ||
    fmt === 'DPA' ||
    hasTemplate(snap.title) ||
    hasTemplate(bodyText) ||
    hasTemplate(snap.caption);

  return {
    id: item.ad_archive_id,
    page_id: item.page_id,
    page_name: item.page_name,
    ad_creative_bodies: bodyText ? [bodyText] : undefined,
    ad_creative_link_titles: snap.title ? [snap.title] : undefined,
    ad_creative_link_captions: snap.caption ? [snap.caption] : undefined,
    ad_snapshot_url: `https://www.facebook.com/ads/library/?id=${item.ad_archive_id}`,
    ad_delivery_start_time: normalizeDate(item.start_date),
    ad_delivery_stop_time: item.is_active ? undefined : normalizeDate(item.end_date),
    publisher_platforms: item.publisher_platform?.map((p) => p.toLowerCase()),
    is_active: item.is_active,
    image_url: imageUrl,
    video_url: videoUrl,
    is_video: isVideo,
    is_dynamic_ad: isDynamic,
    display_format: snap.display_format,
    cta_text: snap.cta_text,
    cta_type: snap.cta_type,
    link_url: snap.link_url,
    total_active_seconds: item.total_active_time,
    source: 'searchapi',
  };
}

export function normalizeMetaAd(item: Ad): Ad {
  return { ...item, source: 'meta' };
}
