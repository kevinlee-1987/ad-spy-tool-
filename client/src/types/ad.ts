export interface Ad {
  id: string;
  page_id?: string;
  page_name?: string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_creative_link_captions?: string[];
  ad_creative_link_descriptions?: string[];
  ad_snapshot_url?: string;
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  publisher_platforms?: string[];
  languages?: string[];
  bylines?: string;
  // 富数据字段(SearchApi.io 提供,Meta 官方 API 没有)
  image_url?: string;
  video_url?: string;
  is_video?: boolean;
  is_dynamic_ad?: boolean; // DPA / 动态产品广告(模板含 {{product.x}} 变量)
  display_format?: string; // VIDEO / IMAGE / CAROUSEL / DCO / ...
  cta_text?: string;
  cta_type?: string;
  link_url?: string;
  total_active_seconds?: number;
  is_active?: boolean;
  source?: 'meta' | 'searchapi' | 'metapi';
}

export interface AdSearchResponse {
  data: Ad[];
  paging?: {
    cursors?: { before?: string; after?: string };
    next?: string;
    previous?: string;
  };
}

export interface AdSearchParams {
  search_terms?: string;
  search_page_ids?: string;
  ad_reached_countries: string[];
  ad_active_status?: 'ACTIVE' | 'INACTIVE' | 'ALL';
  publisher_platforms?: string[];
  media_type?: 'IMAGE' | 'VIDEO' | 'ALL';
  limit?: number;
  after?: string;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    raw?: unknown;
  };
}
