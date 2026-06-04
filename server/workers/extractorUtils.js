// 三个广告源 extractor(searchapi / metapi / meta)共用的字段解析工具

// 任意时间值 → 'YYYY-MM-DD' 或 null。string 取前 10 位;number 按 epoch(自动判秒/毫秒)。
export function toISODate(v) {
  if (v == null) return null;
  if (typeof v === 'string') return v.slice(0, 10);
  if (typeof v === 'number') {
    const ms = v > 10_000_000_000 ? v : v * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return null;
}

// 任意时间值 → 毫秒时间戳 或 null。string 走 Date.parse;number 按 epoch(自动判秒/毫秒)。
export function parseMs(v) {
  if (v == null) return null;
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  if (typeof v === 'number') return v > 10_000_000_000 ? v : v * 1000;
  return null;
}
