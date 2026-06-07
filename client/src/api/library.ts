// 注意:这是新的"素材库"API,跟现有的 ./adLibrary.ts(Meta Graph 包装)不同
// keys 由服务器从 user_settings 读取,前端不再传

export interface LibraryAd {
  ad_id: string;
  task_id: string | null;
  keyword: string | null;
  page_id: string | null;
  page_name: string | null;
  link_url: string | null;
  image_url: string | null;
  video_url: string | null;
  display_format: string | null;
  cta_text: string | null;
  cta_type: string | null;
  is_active: boolean;
  is_video: boolean;
  total_active_seconds: number | null;
  delivery_start_time: string | null;
  delivery_stop_time: string | null;
  publisher_platforms: string[];
  countries: string[];
  body_text: string | null;
  source?: 'searchapi' | 'metapi' | 'meta';
  tag: {
    category: string;
    creative_type: string;
    selling_point: string;
    price_range: string;
    confidence: number | null;
    provider: string;
    model: string;
    tagged_at: number;
  } | null;
  landing: {
    domain: string;
    platform: string | null;
    product_count: number | null;
    price_min: number | null;
    price_max: number | null;
    price_median: number | null;
    price_currency: string | null;
    new_7d: number | null;
    new_30d: number | null;
    new_90d: number | null;
    oos_rate: number | null;
    top_product: { title?: string; handle?: string; price?: number | null; image?: string | null; url?: string } | null;
    scraped_at: number | null;
    error: string | null;
  } | null;
  heat: {
    score: number;
    level: 'cold' | 'warm' | 'hot' | 'burning';
    source: 'full' | 'page-only';
    breakdown: {
      new_ratio: number;
      new_abs: number;
      oos: number;
      price_focus: number;
      fast_test: number;
      page_ad_count: number;
      page_max_days: number;
      distinct_creatives: number;
      keyword_recall: number;
      product_concentration: number;
      is_dpa: number;
      cta_conversion: number;
      utm_complexity: number;
      video_premium: number;
    };
  } | null;
}

export interface LibraryQuery {
  is_active?: boolean;
  is_video?: boolean;
  tas_gte?: number;
  tas_lte?: number;
  stopped_within_days?: number;
  has_landing_url?: boolean;
  country?: string;
  keyword?: string;
  task_id?: string;
  q?: string;
  category?: string[];
  creative_type?: string[];
  price_range?: string[];
  has_tags?: boolean;
  platform?: string[];
  new_window_days?: number;
  new_count_gte?: number;
  heat_gte?: number;
  heat_level?: string[];
  ad_ids?: string[];
  sort_by?: string;
  offset?: number;
  limit?: number;
}

export interface Preset {
  id: string;
  name: string;
  is_builtin: boolean;
  conditions: Record<string, unknown>;
  sort_by: string | null;
  created_at: number;
  updated_at: number;
}

export interface Facets {
  categories: { v: string; n: number }[];
  creative_types: { v: string; n: number }[];
  price_ranges: { v: string; n: number }[];
  keywords: { v: string; n: number }[];
  platforms: { v: string; n: number }[];
}

function qsFromQuery(q: LibraryQuery): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      if (v.length === 0) continue;
      p.set(k, v.join(','));
    } else if (typeof v === 'boolean') {
      p.set(k, v ? 'true' : 'false');
    } else {
      p.set(k, String(v));
    }
  }
  return p;
}

export async function listAds(q: LibraryQuery = {}): Promise<{ data: LibraryAd[]; total: number; offset: number; limit: number }> {
  const res = await fetch(`/api/library/ads?${qsFromQuery(q).toString()}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function listPresets(): Promise<Preset[]> {
  const res = await fetch('/api/library/presets');
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body.data;
}

export async function createPreset(name: string, conditions: Record<string, unknown>, sort_by?: string): Promise<string> {
  const res = await fetch('/api/library/presets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, conditions, sort_by }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body.id;
}

export async function deletePreset(id: string): Promise<void> {
  const res = await fetch(`/api/library/presets/${id}`, { method: 'DELETE' });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
}

export async function getFacets(): Promise<Facets> {
  const res = await fetch('/api/library/facets');
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function scrapeLandings(taskId: string, force = false): Promise<void> {
  const res = await fetch(`/api/tasks/${taskId}/scrape-landings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
}

export interface Dashboard {
  totals: { ads: number; pages: number; tagged: number; landings: number; shopify_landings: number; recent_7d: number };
  heat: {
    avg: number;
    median: number;
    distribution: { burning: number; hot: number; warm: number; cold: number };
  };
  facets: {
    platforms: { v: string; n: number }[];
    categories: { v: string; n: number }[];
    creative_types: { v: string; n: number }[];
    price_ranges: { v: string; n: number }[];
  };
  top_pages: { page_id: string; page_name: string; ad_count: number; max_heat: number; platform: string }[];
  top_landings: { domain: string; ad_count: number; platform: string | null; product_count: number | null; new_30d: number | null; oos_rate: number | null }[];
}

export interface KeywordRow {
  keyword: string;
  ads_count: number;
  pages_count: number;
  shopify_count: number;
  shopify_pct: number;
  tagged_count: number;
  active_count: number;
  avg_heat: number;
  max_heat: number;
  max_heat_page: string | null;
  top_category: string | null;
}

export async function getKeywordsAnalytics(): Promise<KeywordRow[]> {
  const res = await fetch('/api/library/keywords-analytics');
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body.data;
}

export async function getDashboard(): Promise<Dashboard> {
  const res = await fetch('/api/library/dashboard');
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export interface AdAnalysis {
  product_assessment: {
    summary: string;
    selling_potential: 'high' | 'medium' | 'low';
    reasoning: string;
  };
  creative_breakdown: {
    hook: string;
    value_prop: string;
    cta_strength: string;
    what_works: string[];
    what_to_improve: string[];
  };
  store_assessment: {
    maturity: 'early' | 'growing' | 'established';
    specialization: string;
    follow_worthy: boolean;
    notes: string;
  };
  opportunity_for_you: {
    should_copy: boolean;
    angle_to_differentiate: string;
    next_steps: string[];
  };
  red_flags: string[];
}

export interface AdAnalysisResult {
  analysis: AdAnalysis;
  provider: string;
  model: string;
  created_at: number;
  cached?: boolean;
}

export async function getAdAnalysis(adId: string): Promise<AdAnalysisResult | null> {
  const res = await fetch(`/api/library/ads/${adId}/analysis`);
  if (res.status === 404) return null;
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export interface KeywordSuggestion {
  keyword: string;
  reason: string;
  priority: 'high' | 'medium' | 'low';
  type: 'adjacent' | 'deeper';
}

export interface KeywordSuggestionsResult {
  provider: string;
  model: string;
  sample_size: number;
  used_keywords: string[];
  suggestions: KeywordSuggestion[];
}

export async function suggestKeywords(): Promise<KeywordSuggestionsResult> {
  const res = await fetch('/api/library/keyword-suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function analyzeAd(adId: string, opts: { force?: boolean } = {}): Promise<AdAnalysisResult> {
  const res = await fetch(`/api/library/ads/${adId}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force: !!opts.force }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function deleteAdsByKeyword(keyword: string): Promise<{ ads_deleted: number; tags_deleted: number }> {
  const res = await fetch('/api/library/ads/delete-by-keyword', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keyword }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export interface PlannedKeyword {
  id: string;
  keyword: string;
  note: string | null;
  priority: string;
  status: string;
  added_at: number;
}
export async function listPlannedKeywords(): Promise<PlannedKeyword[]> {
  const res = await fetch('/api/library/planned-keywords');
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body.data;
}
export async function addPlannedKeywords(items: { keyword: string; note?: string; priority?: string }[]): Promise<{ added: number }> {
  const res = await fetch('/api/library/planned-keywords', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}
export async function deletePlannedKeyword(id: string): Promise<void> {
  const res = await fetch(`/api/library/planned-keywords/${id}`, { method: 'DELETE' });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
}

export async function exportAdsMarkdown(ad_ids: string[]): Promise<void> {
  const res = await fetch('/api/library/ads/export-md', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ad_ids }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ad-spy-report-${Date.now()}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function deleteAdsBulk(ad_ids: string[]): Promise<{ ads_deleted: number; tags_deleted: number }> {
  const res = await fetch('/api/library/ads/delete-bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ad_ids }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function cleanupDivergentTags(): Promise<{ deleted: number; was: number }> {
  const res = await fetch('/api/library/cleanup-divergent-tags', { method: 'POST' });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function retagTask(taskId: string, opts: { only_missing?: boolean } = {}): Promise<void> {
  const res = await fetch(`/api/tasks/${taskId}/retag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ only_missing: opts.only_missing ?? true }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
}
