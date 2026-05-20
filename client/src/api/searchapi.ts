import type { AdSearchParams, AdSearchResponse, ApiError } from '../types/ad';
import { normalizeSearchApiAd } from '../utils/normalize';

export const SEARCHAPI_KEY_STORAGE = 'ad_spy_tool.searchapi_key';

export function getSearchApiKey(): string {
  return localStorage.getItem(SEARCHAPI_KEY_STORAGE) || '';
}

export function setSearchApiKey(key: string) {
  if (key) localStorage.setItem(SEARCHAPI_KEY_STORAGE, key);
  else localStorage.removeItem(SEARCHAPI_KEY_STORAGE);
}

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
  const key = getSearchApiKey();
  if (!key) throw new Error('请先在 Settings 页面填入 SearchApi.io API Key');

  const qs = new URLSearchParams();
  qs.set('api_key', key);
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
