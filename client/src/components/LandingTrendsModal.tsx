import { useEffect, useState } from 'react';
import { getHistory, getTrending, snapshotDomain, type SnapshotRow, type TrendingResult } from '../api/landings';

export default function LandingTrendsModal({
  domain,
  onClose,
}: {
  domain: string;
  onClose: () => void;
}) {
  const [history, setHistory] = useState<SnapshotRow[]>([]);
  const [trending, setTrending] = useState<TrendingResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [snapping, setSnapping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [h, t] = await Promise.all([getHistory(domain, 30), getTrending(domain, 2)]);
      setHistory(h);
      setTrending(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, [domain]);

  async function handleSnapshot() {
    setSnapping(true);
    try {
      await snapshotDomain(domain);
      await loadAll();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setSnapping(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 uppercase tracking-wider">📈 销量趋势(快照对比)</div>
            <div className="font-semibold text-slate-900 truncate">
              <a href={`https://${domain}`} target="_blank" rel="noopener noreferrer" className="hover:underline">{domain}</a>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={handleSnapshot}
              disabled={snapping}
              className="text-xs px-3 py-1.5 bg-slate-900 text-white rounded hover:bg-slate-800 disabled:opacity-50"
            >
              {snapping ? '快照中(10-30s)...' : '立刻快照一次'}
            </button>
            <button onClick={onClose} className="w-8 h-8 rounded hover:bg-slate-200 text-slate-500 text-lg">×</button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-5">
          {loading && <div className="py-12 text-center text-sm text-slate-500">加载中...</div>}
          {error && <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{error}</div>}

          {!loading && history.length === 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded p-6 text-sm text-amber-900 text-center">
              还没有快照数据。点右上角「立刻快照一次」生成首个数据点;后续每 24h 系统会自动快照。
              <br />
              至少 2 次快照才能看趋势对比。
            </div>
          )}

          {history.length > 0 && (
            <Section title="📊 SKU / 断货 / 价格中位 — 历史">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="text-left px-2 py-1.5">时间</th>
                      <th className="text-right px-2 py-1.5">SKU</th>
                      <th className="text-right px-2 py-1.5">Δ</th>
                      <th className="text-right px-2 py-1.5">断货</th>
                      <th className="text-right px-2 py-1.5">Δ</th>
                      <th className="text-right px-2 py-1.5">价中位</th>
                      <th className="text-right px-2 py-1.5">新品7d</th>
                      <th className="text-right px-2 py-1.5">新品30d</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...history].reverse().map((s) => (
                      <tr key={s.id} className="border-t border-slate-100">
                        <td className="px-2 py-1.5 tnum text-slate-600">{new Date(s.captured_at).toLocaleString()}</td>
                        <td className="px-2 py-1.5 tnum text-right text-slate-800">{s.product_count}</td>
                        <td className="px-2 py-1.5 tnum text-right">{deltaCell(s.delta?.product_count)}</td>
                        <td className="px-2 py-1.5 tnum text-right text-slate-700">{s.oos_count} ({((s.oos_rate || 0) * 100).toFixed(0)}%)</td>
                        <td className="px-2 py-1.5 tnum text-right">{deltaCell(s.delta?.oos_count, true)}</td>
                        <td className="px-2 py-1.5 tnum text-right text-slate-600">{s.price_median != null ? `$${s.price_median.toFixed(0)}` : '—'}</td>
                        <td className="px-2 py-1.5 tnum text-right text-slate-500">{s.new_7d}</td>
                        <td className="px-2 py-1.5 tnum text-right text-slate-500">{s.new_30d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}

          {trending && trending.snapshots >= 2 && (
            <>
              <Section title={`🔥 Movers — 近 ${trending.span_days} 天可售变体减少最多的产品(销量代理)`}>
                {trending.movers.length === 0 ? (
                  <p className="text-xs text-slate-500">没有产品的可售变体减少。</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {trending.movers.map((m) => (
                      <li key={m.handle} className="flex items-center gap-3 px-2 py-1.5 border border-slate-200 rounded">
                        <a href={`https://${domain}/products/${m.handle}`} target="_blank" rel="noopener noreferrer" className="font-medium text-slate-800 hover:underline truncate flex-1">
                          {m.title || m.handle}
                        </a>
                        {m.price != null && <span className="tnum text-slate-500">${m.price.toFixed(0)}</span>}
                        <span className="text-rose-700 font-medium tnum">−{m.drop} 变体</span>
                        <span className="text-[10px] text-slate-400 tnum">({m.av_before} → {m.av_after})</span>
                        {m.oos_now && <span className="text-[10px] px-1.5 py-0.5 bg-rose-100 text-rose-700 rounded">现已售空</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <SmallSection title={`🆕 新品(${trending.counts.newcomers})`}>
                  <ProductList items={trending.newcomers} domain={domain} emptyText="近期无新品" />
                </SmallSection>
                <SmallSection title={`🚫 刚断货(${trending.counts.gone_oos})`}>
                  <ProductList items={trending.gone_oos} domain={domain} emptyText="无新断货" />
                </SmallSection>
                <SmallSection title={`✅ 补货回来(${trending.counts.restocked})`}>
                  <ProductList items={trending.restocked} domain={domain} emptyText="无补货" />
                </SmallSection>
              </div>
            </>
          )}

          {trending && trending.snapshots < 2 && trending.message && (
            <div className="bg-slate-50 border border-slate-200 rounded p-4 text-sm text-slate-600">
              {trending.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function deltaCell(d?: number | null, invertColor = false) {
  if (d == null) return <span className="text-slate-300">—</span>;
  if (d === 0) return <span className="text-slate-400">0</span>;
  const pos = d > 0;
  const good = invertColor ? !pos : pos;
  return (
    <span className={good ? 'text-emerald-700' : 'text-rose-700'}>
      {pos ? '+' : ''}{d}
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-slate-200 rounded overflow-hidden">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-700">{title}</div>
      <div className="p-3">{children}</div>
    </div>
  );
}

function SmallSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-slate-200 rounded">
      <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">{title}</div>
      <div className="p-2">{children}</div>
    </div>
  );
}

function ProductList({ items, domain, emptyText }: { items: { handle: string; title: string | null; price: number | null }[]; domain: string; emptyText: string }) {
  if (items.length === 0) return <p className="text-[10px] text-slate-400 px-1">{emptyText}</p>;
  return (
    <ul className="space-y-1 text-[11px]">
      {items.slice(0, 8).map((p) => (
        <li key={p.handle} className="truncate">
          <a href={`https://${domain}/products/${p.handle}`} target="_blank" rel="noopener noreferrer" className="text-slate-700 hover:underline">
            {p.title || p.handle}
          </a>
          {p.price != null && <span className="ml-1 text-slate-400 tnum">${p.price.toFixed(0)}</span>}
        </li>
      ))}
    </ul>
  );
}
