import type { LibraryAd } from '../api/library';

export default function AbCompareModal({ ads, onClose }: { ads: LibraryAd[]; onClose: () => void }) {
  if (ads.length !== 2) return null;
  const [a, b] = ads;

  const rows: { label: string; a: React.ReactNode; b: React.ReactNode }[] = [
    { label: '页 / 广告主', a: a.page_name || '-', b: b.page_name || '-' },
    { label: '关键词', a: a.keyword || '-', b: b.keyword || '-' },
    { label: '🔥 热度', a: <Heat n={a.heat?.score} l={a.heat?.level} />, b: <Heat n={b.heat?.score} l={b.heat?.level} /> },
    { label: '状态', a: a.is_active ? '活跃' : '已停', b: b.is_active ? '活跃' : '已停' },
    { label: '投放天数', a: a.total_active_seconds ? `${Math.floor(a.total_active_seconds / 86400)}d` : '?', b: b.total_active_seconds ? `${Math.floor(b.total_active_seconds / 86400)}d` : '?' },
    { label: '媒体', a: a.is_video ? '视频' : '图片', b: b.is_video ? '视频' : '图片' },
    { label: '展示格式', a: a.display_format || '-', b: b.display_format || '-' },
    { label: 'CTA', a: a.cta_text || '-', b: b.cta_text || '-' },
    { label: '品类', a: a.tag?.category || '-', b: b.tag?.category || '-' },
    { label: '创意类型', a: a.tag?.creative_type || '-', b: b.tag?.creative_type || '-' },
    { label: '价格段', a: a.tag?.price_range || '-', b: b.tag?.price_range || '-' },
    { label: '卖点', a: a.tag?.selling_point || '-', b: b.tag?.selling_point || '-' },
    { label: '落地页平台', a: a.landing?.platform || '-', b: b.landing?.platform || '-' },
    { label: 'SKU 数', a: a.landing?.product_count ?? '-', b: b.landing?.product_count ?? '-' },
    { label: '价格区间', a: a.landing?.price_min != null ? `$${a.landing.price_min}-${a.landing.price_max}` : '-', b: b.landing?.price_min != null ? `$${b.landing.price_min}-${b.landing.price_max}` : '-' },
    { label: '近 30 天新品', a: a.landing?.new_30d ?? '-', b: b.landing?.new_30d ?? '-' },
    { label: '断货率', a: a.landing?.oos_rate != null ? `${(a.landing.oos_rate * 100).toFixed(0)}%` : '-', b: b.landing?.oos_rate != null ? `${(b.landing.oos_rate * 100).toFixed(0)}%` : '-' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-900">⚖️ A/B 对比</div>
          <button onClick={onClose} className="w-8 h-8 rounded hover:bg-slate-200 text-slate-500 text-lg">×</button>
        </div>
        <div className="flex-1 overflow-auto">
          <div className="grid grid-cols-3 border-b border-slate-200 text-sm">
            <div className="px-3 py-2 font-medium text-slate-500 bg-slate-50">字段</div>
            <div className="px-3 py-2 font-semibold text-slate-900 bg-blue-50 border-l border-slate-200">A</div>
            <div className="px-3 py-2 font-semibold text-slate-900 bg-amber-50 border-l border-slate-200">B</div>
          </div>
          {/* 图 */}
          <div className="grid grid-cols-3 border-b border-slate-200">
            <div className="px-3 py-2 text-xs text-slate-500 bg-slate-50">缩略图</div>
            {[a, b].map((ad, i) => (
              <div key={i} className={`p-2 border-l border-slate-200 ${i === 0 ? 'bg-blue-50/30' : 'bg-amber-50/30'}`}>
                {ad.image_url ? (
                  <img src={`/api/img?url=${encodeURIComponent(ad.image_url)}`} alt="" className="max-h-32 object-contain" />
                ) : <span className="text-xs text-slate-400">(无图)</span>}
              </div>
            ))}
          </div>
          {/* 文案 */}
          <div className="grid grid-cols-3 border-b border-slate-200">
            <div className="px-3 py-2 text-xs text-slate-500 bg-slate-50">广告文案</div>
            {[a, b].map((ad, i) => (
              <div key={i} className={`px-3 py-2 text-xs text-slate-700 border-l border-slate-200 max-h-32 overflow-auto ${i === 0 ? 'bg-blue-50/30' : 'bg-amber-50/30'}`}>
                {ad.body_text?.slice(0, 500) || '-'}
              </div>
            ))}
          </div>
          {rows.map((r, idx) => (
            <div key={idx} className="grid grid-cols-3 border-b border-slate-100">
              <div className="px-3 py-1.5 text-xs text-slate-500 bg-slate-50">{r.label}</div>
              <div className="px-3 py-1.5 text-sm text-slate-800 border-l border-slate-200">{r.a}</div>
              <div className="px-3 py-1.5 text-sm text-slate-800 border-l border-slate-200">{r.b}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Heat({ n, l }: { n?: number; l?: string }) {
  if (n == null) return <span className="text-slate-400">-</span>;
  const cls = n >= 75 ? 'bg-red-100 text-red-700' : n >= 55 ? 'bg-orange-100 text-orange-700' : n >= 30 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500';
  return <span className={`px-1.5 py-0.5 rounded text-xs font-bold tnum ${cls}`}>{n} {l}</span>;
}
