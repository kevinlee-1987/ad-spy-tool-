import type { Ad } from '../types/ad';
import { classifyLanding, LANDING_META, type LandingType } from './landing';

export interface AdvertiserGroup {
  key: string;
  page_id?: string;
  page_name: string;
  ads: Ad[];
  /** 该广告主的"主导落地类型"(出现最多的) */
  dominantLanding: LandingType;
  /** 所有出现过的落地类型(去重) */
  landingTypes: LandingType[];
  /** 平台占比:facebook / instagram / both */
  platforms: Set<string>;
  /** 是否独立站(主导类型是独立站) */
  isIndependent: boolean;
}

export function groupByAdvertiser(ads: Ad[]): AdvertiserGroup[] {
  const map = new Map<string, AdvertiserGroup>();

  for (const ad of ads) {
    const key = ad.page_id || ad.page_name || '(unknown)';
    let g = map.get(key);
    if (!g) {
      g = {
        key,
        page_id: ad.page_id,
        page_name: ad.page_name || '(未知广告主)',
        ads: [],
        dominantLanding: 'unknown',
        landingTypes: [],
        platforms: new Set<string>(),
        isIndependent: false,
      };
      map.set(key, g);
    }
    g.ads.push(ad);
    ad.publisher_platforms?.forEach((p) => g!.platforms.add(p));
  }

  // 每组算 dominantLanding
  for (const g of map.values()) {
    const counter = new Map<LandingType, number>();
    for (const ad of g.ads) {
      const t = classifyLanding(ad.link_url);
      counter.set(t, (counter.get(t) || 0) + 1);
    }
    const sorted = [...counter.entries()].sort((a, b) => b[1] - a[1]);
    g.dominantLanding = sorted[0]?.[0] || 'unknown';
    g.landingTypes = sorted.map(([t]) => t);
    g.isIndependent = LANDING_META[g.dominantLanding].isIndependent;
  }

  // 按"广告数"降序
  return [...map.values()].sort((a, b) => b.ads.length - a.ads.length);
}
