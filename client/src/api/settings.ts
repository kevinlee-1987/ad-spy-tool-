export type Provider = 'searchapi' | 'metapi' | 'meta' | 'gemini' | 'openai' | 'deepseek';

export interface ServerSettings {
  has: Record<Provider, boolean>;
  masked: Record<Provider, string | null>;
  default_llm_provider: 'gemini' | 'openai' | 'deepseek';
}

export async function getSettings(): Promise<ServerSettings> {
  const res = await fetch('/api/settings');
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  return body;
}

const FIELD_MAP: Record<Provider, string> = {
  searchapi: 'searchapi_key',
  metapi: 'metapi_key',
  meta: 'meta_token',
  gemini: 'gemini_key',
  openai: 'openai_key',
  deepseek: 'deepseek_key',
};

export async function saveKey(provider: Provider, value: string): Promise<void> {
  const res = await fetch(`/api/settings/${FIELD_MAP[provider]}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
}

export async function saveDefaultProvider(provider: 'gemini' | 'openai' | 'deepseek'): Promise<void> {
  const res = await fetch('/api/settings/default-llm-provider', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: provider }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `请求失败 (${res.status})`);
}
