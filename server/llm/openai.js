import { chatJSON } from './openaiCompat.js';

const BASE = process.env.OPENAI_BASE || 'https://api.openai.com/v1';
const DEFAULT_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

export async function generateJSON({ apiKey, prompt, model = DEFAULT_MODEL, timeoutMs = 60_000 }) {
  // 注:openai 的 json_object 模式要求 prompt 里包含 "json" 字样;我们的 prompts.js 已有
  return chatJSON({ baseUrl: BASE, apiKey, model, prompt, timeoutMs });
}

export const OPENAI_MODEL = DEFAULT_MODEL;
