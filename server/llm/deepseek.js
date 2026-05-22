import { chatJSON } from './openaiCompat.js';

const BASE = process.env.DEEPSEEK_BASE || 'https://api.deepseek.com/v1';
const DEFAULT_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

export async function generateJSON({ apiKey, prompt, model = DEFAULT_MODEL, timeoutMs = 60_000 }) {
  return chatJSON({ baseUrl: BASE, apiKey, model, prompt, timeoutMs });
}

export const DEEPSEEK_MODEL = DEFAULT_MODEL;
