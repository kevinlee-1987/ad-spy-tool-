// LLM 返回的 JSON 文本 → 对象。容忍模型偶尔用 ```json ... ``` 代码块包裹。
export function parseLooseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const stripped = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(stripped);
  }
}
