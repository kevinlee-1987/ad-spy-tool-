import type { Ad } from '../types/ad';

export type PlatformBucket = 'facebookOnly' | 'instagramOnly' | 'both' | 'other';
export type DurationBucket = 'under7' | '7to30' | '30to90' | 'over90';

export interface PlatformDist {
  bucket: PlatformBucket;
  count: number;
}

export interface DurationDist {
  bucket: DurationBucket;
  count: number;
}

export interface AdvertiserStat {
  page_name: string;
  page_id?: string;
  count: number;
}

export interface AdStats {
  total: number;
  totalAdvertisers: number;
  evergreen: number;
  platforms: PlatformDist[];
  durations: DurationDist[];
  topAdvertisers: AdvertiserStat[];
}

function durationDays(ad: Ad): number | null {
  if (!ad.ad_delivery_start_time) return null;
  const start = Date.parse(ad.ad_delivery_start_time);
  if (Number.isNaN(start)) return null;
  const end = ad.ad_delivery_stop_time ? Date.parse(ad.ad_delivery_stop_time) : Date.now();
  return Math.max(1, Math.floor((end - start) / 86400_000));
}

function platformBucketOf(p?: string[]): PlatformBucket {
  if (!p || p.length === 0) return 'other';
  const hasFb = p.includes('facebook');
  const hasIg = p.includes('instagram');
  if (hasFb && hasIg) return 'both';
  if (hasFb) return 'facebookOnly';
  if (hasIg) return 'instagramOnly';
  return 'other';
}

export function computeStats(ads: Ad[]): AdStats {
  const platformCounter: Record<PlatformBucket, number> = {
    facebookOnly: 0,
    instagramOnly: 0,
    both: 0,
    other: 0,
  };
  const durationCounter: Record<DurationBucket, number> = {
    under7: 0,
    '7to30': 0,
    '30to90': 0,
    over90: 0,
  };
  const advertiserCounter = new Map<string, AdvertiserStat>();
  let evergreen = 0;

  for (const ad of ads) {
    platformCounter[platformBucketOf(ad.publisher_platforms)]++;

    const days = durationDays(ad);
    if (days !== null) {
      if (days <= 7) durationCounter.under7++;
      else if (days <= 30) durationCounter['7to30']++;
      else if (days <= 90) durationCounter['30to90']++;
      else {
        durationCounter.over90++;
        evergreen++;
      }
    }

    const name = ad.page_name || '(unknown)';
    const key = ad.page_id || name;
    const cur = advertiserCounter.get(key);
    if (cur) cur.count++;
    else advertiserCounter.set(key, { page_name: name, page_id: ad.page_id, count: 1 });
  }

  return {
    total: ads.length,
    totalAdvertisers: advertiserCounter.size,
    evergreen,
    platforms: (Object.keys(platformCounter) as PlatformBucket[]).map((bucket) => ({
      bucket,
      count: platformCounter[bucket],
    })),
    durations: (Object.keys(durationCounter) as DurationBucket[]).map((bucket) => ({
      bucket,
      count: durationCounter[bucket],
    })),
    topAdvertisers: Array.from(advertiserCounter.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  };
}
