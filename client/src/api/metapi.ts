import type { AdSearchParams, AdSearchResponse, ApiError } from '../types/ad';
import { normalizeMetapiAd } from '../utils/normalize';

// 历史 localStorage key 残留 — 兼容旧引用,新版 key 走服务器存储
export const METAPI_KEY_STORAGE = 'ad_spy_tool.metapi_key';
export function getMetapiKey(): string { return ''; }
export function setMetapiKey(_key: string) { /* no-op */ }

interface MetapiResponse {
  ads?: unknown[];
  pagination?: { next_page_token?: string };
  error?: string;
}

export async function searchAds(params: AdSearchParams): Promise<AdSearchResponse> {
  const qs = new URLSearchParams();
  const kw = params.search_terms || params.search_page_ids;
  if (kw) qs.set('q', kw);

  const country = params.ad_reached_countries?.[0];
  if (country) qs.set('country', country.toUpperCase());

  qs.set('active_status', (params.ad_active_status || 'ACTIVE').toLowerCase());

  if (params.media_type && params.media_type !== 'ALL') {
    qs.set('media_type', params.media_type.toLowerCase());
  }

  if (params.after) qs.set('next_page_token', params.after);
  if (params.limit) qs.set('count', String(params.limit));

  const res = await fetch(`/api/metapi/ads?${qs.toString()}`);
  const body: MetapiResponse | ApiError = await res.json();

  if (!res.ok) {
    const err = body as ApiError;
    throw new Error(err?.error?.message || `请求失败 (${res.status})`);
  }

  const sa = body as MetapiResponse;
  const ads = (sa.ads || []).map((item) => normalizeMetapiAd(item as Parameters<typeof normalizeMetapiAd>[0]));
  const nextToken = sa.pagination?.next_page_token;

  return {
    data: ads,
    paging: nextToken ? { cursors: { after: nextToken } } : undefined,
  };
}
