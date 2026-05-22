import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { getDashboard, type Dashboard } from '../api/library';

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    getDashboard()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div>
        <PageHeader title="数据统计" subtitle="素材库 + 热度概览" />
        <div className="bg-white border border-slate-200 rounded p-10 text-center text-sm text-slate-500">加载中...</div>
      </div>
    );
  }
  if (error) {
    return (
      <div>
        <PageHeader title="数据统计" subtitle="素材库 + 热度概览" />
        <div className="bg-rose-50 border border-rose-200 rounded p-4 text-sm text-rose-800">{error}</div>
      </div>
    );
  }
  if (!data || data.totals.ads === 0) {
    return (
      <div>
        <PageHeader title="数据统计" subtitle="素材库 + 热度概览" />
        <div className="bg-white border border-slate-200 rounded p-10 text-center text-sm text-slate-500">
          素材库还是空的 — 去
          <Link to="/tasks" className="ml-1 text-blue-600 hover:underline">「批量任务」</Link>
          页跑一次抓取。
        </div>
      </div>
    );
  }

  const t = data.totals;
  const hd = data.heat.distribution;
  const heatTotal = hd.burning + hd.hot + hd.warm + hd.cold;

  return (
    <div>
      <PageHeader title="数据统计" subtitle="素材库 + 热度概览(全量,无筛选)" />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <Kpi label="广告总数" value={t.ads} />
        <Kpi label="广告主(page)" value={t.pages} />
        <Kpi label="已打标" value={t.tagged} hint={`${pct(t.tagged, t.ads)}%`} />
        <Kpi label="落地页 domain" value={t.landings} />
        <Kpi label="Shopify 站" value={t.shopify_landings} hint={`${pct(t.shopify_landings, t.landings)}%`} />
        <Kpi label="近 7 天新抓" value={t.recent_7d} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <ChartCard title="🔥 热度分布">
          <div className="space-y-2">
            <HeatBar label="BURNING ≥75" count={hd.burning} total={heatTotal} color="bg-red-500" />
            <HeatBar label="HOT 55-74" count={hd.hot} total={heatTotal} color="bg-orange-500" />
            <HeatBar label="WARM 30-54" count={hd.warm} total={heatTotal} color="bg-amber-400" />
            <HeatBar label="COLD <30" count={hd.cold} total={heatTotal} color="bg-slate-400" />
            <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>平均 <span className="tnum font-semibold text-slate-700">{data.heat.avg}</span></span>
              <span>中位 <span className="tnum font-semibold text-slate-700">{data.heat.median}</span></span>
            </div>
          </div>
        </ChartCard>

        <ChartCard title="落地页平台分布">
          <FacetBars items={data.facets.platforms} total={t.ads} />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <ChartCard title="Top 品类">
          <FacetBars items={data.facets.categories} total={t.tagged} />
        </ChartCard>
        <ChartCard title="Top 创意类型">
          <FacetBars items={data.facets.creative_types} total={t.tagged} />
        </ChartCard>
      </div>

      <ChartCard title="🏪 Top 广告主(按热度)">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="text-left px-2 py-1 font-semibold">广告主</th>
                <th className="text-left px-2 py-1 font-semibold">平台</th>
                <th className="text-right px-2 py-1 font-semibold">广告数</th>
                <th className="text-right px-2 py-1 font-semibold">最高热度</th>
              </tr>
            </thead>
            <tbody>
              {data.top_pages.map((p) => (
                <tr key={p.page_id} className="border-t border-slate-100">
                  <td className="px-2 py-1.5 text-slate-800">{p.page_name}</td>
                  <td className="px-2 py-1.5">
                    {p.platform === 'shopify' ? (
                      <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-800 rounded">Shopify</span>
                    ) : (
                      <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">{p.platform}</span>
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-right tnum text-slate-700">{p.ad_count}</td>
                  <td className="px-2 py-1.5 text-right">
                    <HeatChip score={p.max_heat} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <div className="mt-5">
        <ChartCard title="🛒 Top 落地页(Shopify 销量代理)">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="text-left px-2 py-1 font-semibold">Domain</th>
                  <th className="text-left px-2 py-1 font-semibold">平台</th>
                  <th className="text-right px-2 py-1 font-semibold">广告数</th>
                  <th className="text-right px-2 py-1 font-semibold">SKU</th>
                  <th className="text-right px-2 py-1 font-semibold">近30天新品</th>
                  <th className="text-right px-2 py-1 font-semibold">断货率</th>
                </tr>
              </thead>
              <tbody>
                {data.top_landings.map((l) => (
                  <tr key={l.domain} className="border-t border-slate-100">
                    <td className="px-2 py-1.5 text-slate-800 truncate max-w-[16rem]">
                      <a href={`https://${l.domain}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {l.domain}
                      </a>
                    </td>
                    <td className="px-2 py-1.5">
                      {l.platform === 'shopify' ? (
                        <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-800 rounded">Shopify</span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">{l.platform || '—'}</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right tnum text-slate-700">{l.ad_count}</td>
                    <td className="px-2 py-1.5 text-right tnum text-slate-500">{l.product_count ?? '—'}</td>
                    <td className="px-2 py-1.5 text-right tnum text-slate-500">{l.new_30d ?? '—'}</td>
                    <td className="px-2 py-1.5 text-right tnum text-slate-500">
                      {l.oos_rate != null ? `${(l.oos_rate * 100).toFixed(0)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}

function pct(a: number, b: number) {
  if (!b) return 0;
  return Math.round((a / b) * 100);
}

function Kpi({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="bg-white rounded border border-slate-200 p-3">
      <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="text-2xl font-semibold text-slate-900 mt-1 tnum">{value}</div>
      {hint && <div className="text-xs text-slate-400 mt-0.5">{hint}</div>}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded border border-slate-200 overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-700">
        {title}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function HeatBar({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const w = total ? (count / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-slate-700 font-medium">{label}</span>
        <span className="text-slate-500 tnum">{count} ({w.toFixed(0)}%)</span>
      </div>
      <div className="h-2 bg-slate-100 rounded overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${w}%` }} />
      </div>
    </div>
  );
}

function FacetBars({ items, total }: { items: { v: string; n: number }[]; total: number }) {
  if (items.length === 0) return <div className="text-xs text-slate-400">(无数据)</div>;
  const max = Math.max(...items.map((x) => x.n));
  return (
    <div className="space-y-1.5">
      {items.map((it) => {
        const w = max ? (it.n / max) * 100 : 0;
        const p = total ? Math.round((it.n / total) * 100) : 0;
        return (
          <div key={it.v}>
            <div className="flex items-center justify-between text-xs mb-0.5">
              <span className="text-slate-700">{it.v || '(empty)'}</span>
              <span className="text-slate-500 tnum">{it.n} · {p}%</span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded overflow-hidden">
              <div className="h-full bg-blue-500" style={{ width: `${w}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function HeatChip({ score }: { score: number }) {
  const cls = score >= 75
    ? 'bg-red-100 text-red-700'
    : score >= 55
      ? 'bg-orange-100 text-orange-700'
      : score >= 30
        ? 'bg-amber-100 text-amber-800'
        : 'bg-slate-100 text-slate-500';
  return <span className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold tnum ${cls}`}>{score}</span>;
}
