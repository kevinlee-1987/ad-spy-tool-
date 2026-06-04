// Gemini REST 直调,无 SDK 依赖。
// 默认 gemini-2.5-flash:便宜、速度快、支持 JSON mode。
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export async function generateJSON({ apiKey, prompt, model = DEFAULT_MODEL, timeoutMs = 60_000 }) {
  if (!apiKey) throw new Error('Gemini API Key 缺失');

  // key 走 header 而非 URL query:否则 fetch 出错时含 key 的 URL 会进 error message/stack 落库
  const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const to = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.message || `Gemini ${res.status}`;
      throw new Error(msg);
    }
    const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini 返回为空');
    try {
      return JSON.parse(text);
    } catch (e) {
      // 偶尔仍会带 ```json ... ``` 包裹
      const stripped = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      return JSON.parse(stripped);
    }
  } finally {
    clearTimeout(to);
  }
}

export const GEMINI_MODEL = DEFAULT_MODEL;
