export type LlmProvider = 'gemini' | 'openai' | 'deepseek';

export const PROVIDERS: { id: LlmProvider; label: string; model: string; signupUrl: string; costHint: string }[] = [
  { id: 'gemini',   label: 'Gemini',   model: 'gemini-2.5-flash', signupUrl: 'https://aistudio.google.com/apikey', costHint: '$0.0001/条 · 国内需代理' },
  { id: 'openai',   label: 'OpenAI',   model: 'gpt-4o-mini',      signupUrl: 'https://platform.openai.com/api-keys', costHint: '$0.00015/条 · 质量高' },
  { id: 'deepseek', label: 'DeepSeek', model: 'deepseek-chat',    signupUrl: 'https://platform.deepseek.com/api_keys', costHint: '$0.00002/条 · 国内直连 · 中文强' },
];

const STORAGE_KEYS: Record<LlmProvider, string> = {
  gemini: 'ad_spy_tool.gemini_key',
  openai: 'ad_spy_tool.openai_key',
  deepseek: 'ad_spy_tool.deepseek_key',
};

const DEFAULT_STORAGE = 'ad_spy_tool.llm_provider';

export function getKey(provider: LlmProvider): string {
  return localStorage.getItem(STORAGE_KEYS[provider]) || '';
}

export function setKey(provider: LlmProvider, key: string) {
  const k = key.trim();
  if (k) localStorage.setItem(STORAGE_KEYS[provider], k);
  else localStorage.removeItem(STORAGE_KEYS[provider]);
}

export function getDefaultProvider(): LlmProvider {
  const v = localStorage.getItem(DEFAULT_STORAGE);
  if (v === 'openai' || v === 'deepseek' || v === 'gemini') return v;
  // 自动选第一个已配 key 的 provider
  for (const p of PROVIDERS) {
    if (getKey(p.id)) return p.id;
  }
  return 'gemini';
}

export function setDefaultProvider(p: LlmProvider) {
  localStorage.setItem(DEFAULT_STORAGE, p);
}

// 取默认 provider + 它的 key(如果没 key 会用 fallback 顺序找一个有 key 的)
export function getActiveLLM(): { provider: LlmProvider; key: string } | null {
  const pref = getDefaultProvider();
  if (getKey(pref)) return { provider: pref, key: getKey(pref) };
  for (const p of PROVIDERS) {
    if (getKey(p.id)) return { provider: p.id, key: getKey(p.id) };
  }
  return null;
}

// 兼容旧名字
export const GEMINI_KEY_STORAGE = STORAGE_KEYS.gemini;
export const getGeminiKey = () => getKey('gemini');
export const setGeminiKey = (k: string) => setKey('gemini', k);

export async function testLLM(provider: LlmProvider, api_key: string): Promise<{ ok: boolean; model?: string; error?: string }> {
  const res = await fetch('/api/llm/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, api_key }),
  });
  return res.json();
}
