import type { AdSearchParams, AdSearchResponse, ApiError } from '../types/ad';
import { normalizeSearchApiAd } from '../utils/normalize';

// 历史 localStorage key 残留 — 仅用于兼容旧代码引用;新版 key 已迁服务器存储
export const SEARCHAPI_KEY_STORAGE = 'ad_spy_tool.searchapi_key';
export function getSearchApiKey(): string { return ''; }
export function setSearchApiKey(_key: string) { /* no-op */ }

function mapMediaType(m?: AdSearchParams['media_type']): string | undefined {
  if (!m || m === 'ALL') return undefined;
  if (m === 'IMAGE') return 'image_and_meme';
  if (m === 'VIDEO') return 'video';
  return undefined;
}

interface SearchApiResponse {
  ads?: unknown[];
  pagination?: { next_page_token?: string };
  error?: string;
}

export async function searchAds(params: AdSearchParams): Promise<AdSearchResponse> {
  // api_key 由服务器从 user_settings 读,前端不再传
  const qs = new URLSearchParams();
  if (params.search_terms) qs.set('q', params.search_terms);
  if (params.search_page_ids) qs.set('page_id', params.search_page_ids);

  // SearchApi.io 单国家(取首个),默认 all
  const country = params.ad_reached_countries?.[0];
  if (country) qs.set('country', country.toLowerCase());

  qs.set('active_status', (params.ad_active_status || 'ACTIVE').toLowerCase());

  if (params.publisher_platforms?.length) {
    qs.set('platforms', params.publisher_platforms.map((p) => p.toLowerCase()).join(','));
  }

  const mt = mapMediaType(params.media_type);
  if (mt) qs.set('media_type', mt);

  if (params.after) qs.set('next_page_token', params.after);

  const res = await fetch(`/api/searchapi/ads?${qs.toString()}`);
  const body: SearchApiResponse | ApiError = await res.json();

  if (!res.ok) {
    const err = body as ApiError;
    throw new Error(err?.error?.message || `请求失败 (${res.status})`);
  }

  const sa = body as SearchApiResponse;
  const ads = (sa.ads || []).map((item) => normalizeSearchApiAd(item as Parameters<typeof normalizeSearchApiAd>[0]));
  const nextToken = sa.pagination?.next_page_token;

  return {
    data: ads,
    paging: nextToken ? { cursors: { after: nextToken } } : undefined,
  };
}
