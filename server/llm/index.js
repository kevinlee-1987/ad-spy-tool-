// 统一调度入口:根据 provider 选具体客户端。
import { generateJSON as geminiGen, GEMINI_MODEL } from './gemini.js';
import { generateJSON as openaiGen, OPENAI_MODEL } from './openai.js';
import { generateJSON as deepseekGen, DEEPSEEK_MODEL } from './deepseek.js';

export const PROVIDERS = ['gemini', 'openai', 'deepseek'];

export function modelOf(provider) {
  switch (provider) {
    case 'openai': return OPENAI_MODEL;
    case 'deepseek': return DEEPSEEK_MODEL;
    case 'gemini':
    default: return GEMINI_MODEL;
  }
}

export async function generateJSON({ provider = 'gemini', apiKey, prompt, timeoutMs }) {
  switch (provider) {
    case 'openai':   return openaiGen({ apiKey, prompt, timeoutMs });
    case 'deepseek': return deepseekGen({ apiKey, prompt, timeoutMs });
    case 'gemini':
    default:         return geminiGen({ apiKey, prompt, timeoutMs });
  }
}
