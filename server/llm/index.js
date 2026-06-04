// 统一调度入口:根据 provider 选具体客户端。
import { generateJSON as geminiGen, GEMINI_MODEL } from './gemini.js';
import { chatJSON } from './openaiCompat.js';

export const PROVIDERS = ['gemini', 'openai', 'deepseek'];

// OpenAI 兼容协议的 provider:只差 base/model,统一走 openaiCompat。
// 加新的兼容模型(Qwen / Moonshot 等)只需在这里加一行。
// 注:openai 的 json_object 模式要求 prompt 里含 "json" 字样,prompts.js 已满足。
const COMPAT = {
  openai:   { base: process.env.OPENAI_BASE   || 'https://api.openai.com/v1',   model: process.env.OPENAI_MODEL   || 'gpt-4o-mini' },
  deepseek: { base: process.env.DEEPSEEK_BASE || 'https://api.deepseek.com/v1', model: process.env.DEEPSEEK_MODEL || 'deepseek-chat' },
};

export function modelOf(provider) {
  if (provider === 'gemini') return GEMINI_MODEL;
  return COMPAT[provider]?.model || GEMINI_MODEL;
}

export async function generateJSON({ provider = 'gemini', apiKey, prompt, timeoutMs }) {
  if (provider === 'gemini') return geminiGen({ apiKey, prompt, timeoutMs });
  const cfg = COMPAT[provider];
  if (!cfg) throw new Error(`未知 LLM provider: ${provider}`);
  return chatJSON({ baseUrl: cfg.base, apiKey, model: cfg.model, prompt, timeoutMs });
}
