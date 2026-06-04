// OpenAI 兼容的 chat-completion 客户端(OpenAI 官方 + DeepSeek 都用同样接口)。
// 返回 application/json 内容,parse 后给出。
import { parseLooseJson } from './parseJson.js';

export async function chatJSON({ baseUrl, apiKey, model, prompt, timeoutMs = 60_000, temperature = 0.1 }) {
  if (!apiKey) throw new Error('API Key 缺失');
  const controller = new AbortController();
  const to = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature,
        response_format: { type: 'json_object' },
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.message || body?.message || `${baseUrl} ${res.status}`;
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    const text = body?.choices?.[0]?.message?.content;
    if (!text) throw new Error('LLM 返回为空');
    return parseLooseJson(text);
  } finally {
    clearTimeout(to);
  }
}
