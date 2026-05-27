import type { AdSearchParams, AdSearchResponse, ApiError } from '../types/ad';

// Token 已迁服务器端 user_settings.meta_token,前端 stub 兼容旧引用
export function getToken(): string { return ''; }
export function setToken(_token: string) { /* no-op */ }

export async function searchAds(params: AdSearchParams): Promise<AdSearchResponse> {
  if (!params.ad_reached_countries?.length) throw new Error('至少选择一个目标国家');

  // access_token 服务器从 session 对应的 user_settings.meta_token 读,前端不再传
  const qs = new URLSearchParams();
  if (params.search_terms) qs.set('search_terms', params.search_terms);
  if (params.search_page_ids) qs.set('search_page_ids', params.search_page_ids);
  qs.set('ad_reached_countries', JSON.stringify(params.ad_reached_countries));
  qs.set('ad_active_status', params.ad_active_status || 'ACTIVE');
  qs.set('ad_type', 'ALL');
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
