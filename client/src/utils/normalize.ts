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

// metapi.io 返回的广告对象 → 统一 Ad 类型
interface MetapiAd {
  provider_id?: string;
  id?: string;
  ad_id?: string;
  provider_page_id?: string;
  page_id?: string;
  provider_page_name?: string;
  page_name?: string;
  bodies?: string[];
  captions?: string[];
  creative_link_titles?: string[];
  creative_link_descriptions?: string[];
  cta_text?: string;
  original_image_url?: string;
  resized_image_url?: string;
  image_url?: string;
  video_hd_url?: string | null;
  video_sd_url?: string | null;
  video_url?: string | null;
  link_url?: string;
  countries?: string[];
  languages?: string[];
  delivery_start_time?: string | number;
  delivery_stop_time?: string | number | null;
  creation_time?: string | number;
  data_sources?: string[];
  publisher_platforms?: string[];
}

export function normalizeMetapiAd(item: MetapiAd): Ad {
  const id = String(item.provider_id || item.id || item.ad_id || '');
  const imageUrl = item.original_image_url || item.resized_image_url || item.image_url;
  const videoUrl = item.video_hd_url || item.video_sd_url || item.video_url || undefined;
  const isActive = item.delivery_stop_time == null;

  const toMs = (v: string | number | null | undefined): number => {
    if (v == null) return 0;
    if (typeof v === 'string') {
      const t = Date.parse(v);
      return Number.isFinite(t) ? t : 0;
    }
    return v > 10_000_000_000 ? v : v * 1000;
  };
  const startMs = toMs(item.delivery_start_time);
  const stopMs = toMs(item.delivery_stop_time);
  const endMs = stopMs || (isActive ? Date.now() : startMs);
  const totalActiveSeconds = startMs && endMs ? Math.max(0, Math.floor((endMs - startMs) / 1000)) : undefined;

  const caption = item.captions?.find((c) => !!c);
  const linkUrl = item.link_url || (caption ? (caption.startsWith('http') ? caption : `https://${caption.replace(/^\/+/, '')}`) : undefined);

  const body = item.bodies?.find((b) => !!b);

  return {
    id,
    page_id: item.provider_page_id || item.page_id,
    page_name: item.provider_page_name || item.page_name,
    ad_creative_bodies: body ? [body] : undefined,
    ad_creative_link_titles: item.creative_link_titles?.filter(Boolean),
    ad_creative_link_captions: caption ? [caption] : undefined,
    ad_snapshot_url: `https://www.facebook.com/ads/library/?id=${id}`,
    ad_delivery_start_time: normalizeDate(item.delivery_start_time),
    ad_delivery_stop_time: normalizeDate(item.delivery_stop_time as string | number | undefined),
    publisher_platforms: (item.data_sources || item.publisher_platforms)?.map((p) => p.toLowerCase()),
    is_active: isActive,
    image_url: imageUrl,
    video_url: videoUrl || undefined,
    is_video: !!videoUrl,
    is_dynamic_ad: false,
    display_format: videoUrl ? 'VIDEO' : (imageUrl ? 'IMAGE' : undefined),
    cta_text: item.cta_text,
    cta_type: undefined,
    link_url: linkUrl,
    total_active_seconds: totalActiveSeconds,
    source: 'metapi',
  };
}
