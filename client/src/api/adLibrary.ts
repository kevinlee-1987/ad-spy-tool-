import type { AdSearchParams, AdSearchResponse, ApiError } from '../types/ad';
import { TOKEN_STORAGE_KEY } from '../utils/countries';

export function getToken(): string {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
}

export function setToken(token: string) {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function searchAds(params: AdSearchParams): Promise<AdSearchResponse> {
  const token = getToken();
  if (!token) throw new Error('请先在 Settings 页面填入 Meta API Access Token');
  if (!params.ad_reached_countries?.length) throw new Error('至少选择一个目标国家');

  const qs = new URLSearchParams();
  qs.set('access_token', token);
  if (params.search_terms) qs.set('search_terms', params.search_terms);
  if (params.search_page_ids) qs.set('search_page_ids', params.search_page_ids);
  qs.set('ad_reached_countries', params.ad_reached_countries.join(','));
  qs.set('ad_active_status', params.ad_active_status || 'ACTIVE');
  if (params.publisher_platforms?.length)
    qs.set('publisher_platforms', params.publisher_platforms.join(','));
  if (params.media_type && params.media_type !== 'ALL') qs.set('media_type', params.media_type);
  qs.set('limit', String(params.limit || 25));
  if (params.after) qs.set('after', params.after);

  const res = await fetch(`/api/ads?${qs.toString()}`);
  const body = await res.json();
  if (!res.ok) {
    const apiErr = body as ApiError;
    throw new Error(apiErr?.error?.message || `请求失败 (${res.status})`);
  }
  return body as AdSearchResponse;
}
