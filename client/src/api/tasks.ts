import { getSearchApiKey } from './searchapi';
import { getActiveLLM } from './llm';

export interface Task {
  id: string;
  name: string;
  keywords: string[];
  country: string;
  active_status: string;
  media_type: string;
  per_keyword_limit: number;
  status: 'pending' | 'running' | 'done' | 'failed';
  progress_done: number;
  progress_total: number;
  ads_count: number;
  ads_new: number;
  error: string | null;
  created_at: number;
  started_at: number | null;
  finished_at: number | null;
  tag_progress?: { done: number; total: number };
  landing_progress?: { done: number; total: number };
}

export interface TaskAd {
  ad_id: string;
  task_id: string;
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
}

export interface CreateTaskInput {
  name?: string;
  keywords: string[];
  country?: string;
  active_status?: 'ACTIVE' | 'INACTIVE' | 'ALL';
  media_type?: 'ALL' | 'IMAGE' | 'VIDEO';
  per_keyword_limit?: number;
  auto_tag?: boolean;
  auto_scrape_landing?: boolean;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const api_key = getSearchApiKey();
  if (!api_key) throw new Error('请先在 Settings 配置 SearchApi.io API Key');
  let llm_provider: string | undefined;
  let llm_key: string | undefined;
  if (input.auto_tag) {
    const active = getActiveLLM();
    if (!active) throw new Error('勾选自动打标需要先在 Settings 配置任一 LLM(Gemini/OpenAI/DeepSeek)');
    llm_provider = active.provider;
    llm_key = active.key;
  }
  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, api_key, llm_provider, llm_key }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body as Task;
}

export async function cancelTask(id: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/tasks/${id}/cancel`, { method: 'POST' });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function deleteTask(id: string): Promise<{ ads_deleted: number }> {
  const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export async function listTasks(): Promise<Task[]> {
  const res = await fetch('/api/tasks');
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body.data as Task[];
}

export async function getTask(id: string): Promise<Task> {
  const res = await fetch(`/api/tasks/${id}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body as Task;
}

export async function getTaskAds(
  id: string,
  opts: { offset?: number; limit?: number } = {},
): Promise<{ data: TaskAd[]; total: number; offset: number; limit: number }> {
  const qs = new URLSearchParams();
  if (opts.offset) qs.set('offset', String(opts.offset));
  if (opts.limit) qs.set('limit', String(opts.limit));
  const res = await fetch(`/api/tasks/${id}/ads?${qs.toString()}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

export interface TaskProgressEvent {
  id: string;
  status: Task['status'];
  progress_done: number;
  progress_total: number;
  ads_count: number;
  ads_new: number;
  error: string | null;
}
export interface TaskLogEvent {
  id: string;
  msg: string;
  level: 'info' | 'error';
  ts: number;
}

export function streamTask(
  id: string,
  handlers: {
    onSnapshot?: (t: Task) => void;
    onProgress?: (p: TaskProgressEvent) => void;
    onLog?: (l: TaskLogEvent) => void;
    onClose?: () => void;
  },
): () => void {
  const es = new EventSource(`/api/tasks/${id}/stream`);
  es.addEventListener('snapshot', (e) => handlers.onSnapshot?.(JSON.parse((e as MessageEvent).data)));
  es.addEventListener('progress', (e) => handlers.onProgress?.(JSON.parse((e as MessageEvent).data)));
  es.addEventListener('log', (e) => handlers.onLog?.(JSON.parse((e as MessageEvent).data)));
  es.addEventListener('error', () => {
    es.close();
    handlers.onClose?.();
  });
  return () => es.close();
}
