export type LlmProvider = 'gemini' | 'openai' | 'deepseek';

export const PROVIDERS: { id: LlmProvider; label: string; model: string; signupUrl: string; costHint: string }[] = [
  { id: 'gemini',   label: 'Gemini',   model: 'gemini-2.5-flash', signupUrl: 'https://aistudio.google.com/apikey', costHint: '$0.0001/条 · 国内需代理' },
  { id: 'openai',   label: 'OpenAI',   model: 'gpt-4o-mini',      signupUrl: 'https://platform.openai.com/api-keys', costHint: '$0.00015/条 · 质量高' },
  { id: 'deepseek', label: 'DeepSeek', model: 'deepseek-chat',    signupUrl: 'https://platform.deepseek.com/api_keys', costHint: '$0.00002/条 · 国内直连 · 中文强' },
];

// 历史的 localStorage key — 仅留导出以避免老引用编译报错。新版用 useSettings hook + 服务器存储。
export const GEMINI_KEY_STORAGE = 'ad_spy_tool.gemini_key';
export function getKey(_p: LlmProvider): string { return ''; }
export function setKey(_p: LlmProvider, _k: string) { /* no-op */ }
export function getDefaultProvider(): LlmProvider { return 'gemini'; }
export function setDefaultProvider(_p: LlmProvider) { /* no-op */ }
export function getActiveLLM(): { provider: LlmProvider; key: string } | null { return null; }
export const getGeminiKey = () => '';
export const setGeminiKey = (_k: string) => { /* no-op */ };

export async function testLLM(provider: LlmProvider, api_key: string): Promise<{ ok: boolean; model?: string; error?: string }> {
  const res = await fetch('/api/llm/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, api_key }),
  });
  return res.json();
}
