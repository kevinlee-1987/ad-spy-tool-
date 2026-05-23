import type { AdSearchParams, AdSearchResponse } from '../types/ad';
import * as metaApi from './adLibrary';
import * as searchapi from './searchapi';
import * as metapi from './metapi';

export type SourceId = 'searchapi' | 'metapi' | 'meta';

export const SOURCE_STORAGE_KEY = 'ad_spy_tool.source';

export interface SourceMeta {
  id: SourceId;
  label: string;
  description: string;
  /** localStorage key 的 key 名,用于 Settings 页面提示 */
  tokenKey: string;
  hasToken: () => boolean;
}

export const SOURCES: Record<SourceId, SourceMeta> = {
  searchapi: {
    id: 'searchapi',
    label: 'SearchApi.io',
    description: '第三方 API,覆盖 US/EU/UK 全部商业广告,含图片/CTA/落地页',
    tokenKey: searchapi.SEARCHAPI_KEY_STORAGE,
    hasToken: () => !!searchapi.getSearchApiKey(),
  },
  metapi: {
    id: 'metapi',
    label: 'metapi.io',
    description: 'Facebook Ad Library 异步任务 API,2 年历史数据,Meta + Instagram',
    tokenKey: metapi.METAPI_KEY_STORAGE,
    hasToken: () => !!metapi.getMetapiKey(),
  },
  meta: {
    id: 'meta',
    label: 'Meta Ad Library',
    description: 'Meta 官方 API,仅 EU/UK 商业广告有完整数据;US 只覆盖政治类',
    tokenKey: 'ad_spy_tool.meta_token',
    hasToken: () => !!metaApi.getToken(),
  },
};

export function getSource(): SourceId {
  const s = localStorage.getItem(SOURCE_STORAGE_KEY);
  if (s === 'meta') return 'meta';
  if (s === 'metapi') return 'metapi';
  return 'searchapi';
}

export function setSource(s: SourceId) {
  localStorage.setItem(SOURCE_STORAGE_KEY, s);
  window.dispatchEvent(new Event('ad-spy-tool:source-changed'));
}

export function currentSource(): SourceMeta {
  return SOURCES[getSource()];
}

export async function searchAds(params: AdSearchParams): Promise<AdSearchResponse> {
  const source = getSource();
  if (source === 'searchapi') return searchapi.searchAds(params);
  if (source === 'metapi') return metapi.searchAds(params);
  return metaApi.searchAds(params);
}
