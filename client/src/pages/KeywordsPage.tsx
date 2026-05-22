import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { getKeywordsAnalytics, suggestKeywords, deleteAdsByKeyword, listPlannedKeywords, addPlannedKeywords, deletePlannedKeyword, type KeywordRow, type KeywordSuggestion, type PlannedKeyword } from '../api/library';

type SortKey = 'avg_heat' | 'max_heat' | 'ads_count' | 'shopify_pct' | 'pages_count';

const SORT_OPTIONS: { v: SortKey; label: string }[] = [
  { v: 'avg_heat', label: '平均热度 ↓' },
  { v: 'max_heat', label: '最高热度 ↓' },
  { v: 'shopify_pct', label: 'Shopify 占比 ↓' },
  { v: 'ads_count', label: '广告数 ↓' },
  { v: 'pages_count', label: '广告主数 ↓' },
];

export default function KeywordsPage() {
  const [rows, setRows] = useState<KeywordRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('avg_heat');
  const [q, setQ] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [showPlanned, setShowPlanned] = useState(false);
  const [planned, setPlanned] = useState<PlannedKeyword[]>([]);

  async function loadPlanned() {
    try { setPlanned(await listPlannedKeywords()); } catch {}
  }
  useEffect(() => { loadPlanned(); }, []);

  async function handleDeleteKeyword(kw: string, adsCount: number) {
    if (!confirm(`确定删除关键词「${kw}」召回的全部 ${adsCount} 条广告?\n会同时清除它们的 tags / analyses(不可恢复)。`)) return;
    setDeleting(kw);
    try {
      await deleteAdsByKeyword(kw);
      setRows((prev) => prev.filter((r) => r.keyword !== kw));
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(null);
    }
  }

  useEffect(() => {
    setLoading(true);
    getKeywordsAnalytics()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const f = q.trim().toLowerCase();
    let arr = f ? rows.filter((r) => r.keyword.toLowerCase().includes(f)) : rows;
    arr = [...arr].sort((a, b) => b[sortKey] - a[sortKey]);
    return arr;
  }, [rows, q, sortKey]);

  return (
    <div>
      <PageHeader
        title="关键词效果分析"
        subtitle="哪些关键词召回了高质量广告 → 决定下一个深挖哪些"
        metric={rows.length > 0 ? { label: 'KEYWORDS', value: rows.length } : null}
        actions={
          <div className="flex gap-2">
            <button
              onClick={() => setShowPlanned(true)}
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded hover:bg-slate-50"
            >
              📋 待跑清单 ({planned.length})
            </button>
            {rows.length > 0 && (
              <button
                onClick={() => setShowSuggest(true)}
                className="px-3 py-1.5 bg-purple-600 text-white text-sm font-medium rounded hover:bg-purple-700"
              >
                💡 让 LLM 建议
              </button>
            )}
          </div>
        }
      />

      {showSuggest && <SuggestModal onClose={() => setShowSuggest(false)} onAdded={loadPlanned} />}
      {showPlanned && <PlannedListModal items={planned} onChange={loadPlanned} onClose={() => setShowPlanned(false)} />}

      {loading && (
        <div className="bg-white border border-slate-200 rounded p-10 text-center text-sm text-slate-500">
          加载中...
        </div>
      )}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded p-4 text-sm text-rose-800">{error}</div>
      )}
      {!loading && rows.length === 0 && !error && (
        <div className="bg-white border border-slate-200 rounded p-10 text-center text-sm text-slate-500">
          素材库还是空的 — 去
          <Link to="/tasks" className="ml-1 text-blue-600 hover:underline">「批量任务」</Link>
          页跑一次抓取。
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="mb-3 flex items-center gap-3 flex-wrap">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索关键词"
              className="px-2 py-1.5 border border-slate-300 rounded text-sm w-64"
            />
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="px-2 py-1.5 border border-slate-300 rounded text-sm"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.v} value={o.v}>{o.label}</option>
              ))}
            </select>
            <span className="text-xs text-slate-500 ml-auto">
              共 <span className="tnum font-semibold text-slate-700">{filtered.length}</span> 个关键词
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">关键词</th>
                  <th className="text-right px-3 py-2 font-semibold">广告</th>
                  <th className="text-right px-3 py-2 font-semibold">广告主</th>
                  <th className="text-right px-3 py-2 font-semibold">Shopify</th>
                  <th className="text-right px-3 py-2 font-semibold">活跃</th>
                  <th className="text-right px-3 py-2 font-semibold">平均热度</th>
                  <th className="text-right px-3 py-2 font-semibold">最高热度</th>
                  <th className="text-left px-3 py-2 font-semibold">热度 TOP 广告主</th>
                  <th className="text-left px-3 py-2 font-semibold">主要品类</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <KeywordRow
                    key={r.keyword}
                    row={r}
                    deleting={deleting === r.keyword}
                    onDelete={() => handleDeleteKeyword(r.keyword, r.ads_count)}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 text-xs text-slate-500">
            💡 提示:平均热度 ≥30 的关键词值得加深抓取;Shopify 占比 ≥50% 的关键词更容易召回独立站。
            <br />
            点行最右「查看广告」跳到素材库筛选该关键词。
          </div>
        </>
      )}
    </div>
  );
}

function SuggestModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [suggestions, setSuggestions] = useState<KeywordSuggestion[]>([]);
  const [meta, setMeta] = useState<{ provider: string; model: string; sample_size: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  async function addAllToPlanned() {
    setAdding(true);
    try {
      const r = await addPlannedKeywords(suggestions.map((s) => ({ keyword: s.keyword, note: s.reason, priority: s.priority })));
      alert(`已加 ${r.added} 个到待跑清单(去顶部「待跑清单」查看)`);
      onAdded();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setAdding(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    suggestKeywords()
      .then((r) => {
        if (cancelled) return;
        setSuggestions(r.suggestions);
        setMeta({ provider: r.provider, model: r.model, sample_size: r.sample_size });
      })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  function copyAll() {
    const txt = suggestions.map((s) => s.keyword).join('\n');
    navigator.clipboard.writeText(txt);
    setCopied('all');
    setTimeout(() => setCopied(null), 1500);
  }
  function copyOne(kw: string) {
    navigator.clipboard.writeText(kw);
    setCopied(kw);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">💡 关键词建议</div>
            <div className="text-sm text-slate-700">基于库里高分广告 + LLM 推理</div>
          </div>
          <div className="flex items-center gap-2">
            {suggestions.length > 0 && (
              <>
                <button
                  onClick={addAllToPlanned}
                  disabled={adding}
                  className="px-3 py-1.5 text-xs bg-purple-600 text-white rounded hover:bg-purple-700 disabled:bg-slate-300"
                >
                  {adding ? '加入中...' : '+ 全部加入待跑清单'}
                </button>
                <button
                  onClick={copyAll}
                  className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded hover:bg-slate-800"
                >
                  {copied === 'all' ? '✓ 已复制' : '复制全部'}
                </button>
              </>
            )}
            <button onClick={onClose} className="w-8 h-8 rounded hover:bg-slate-200 text-slate-500 text-lg">×</button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4">
          {loading && <div className="py-12 text-center text-sm text-slate-500">LLM 正在分析库里高分广告并推理新关键词,约 15-30 秒...</div>}
          {error && <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{error}</div>}
          {!loading && suggestions.length > 0 && (
            <div className="space-y-2">
              {suggestions.map((s, i) => (
                <div key={i} className="border border-slate-200 rounded p-3 hover:border-slate-300 transition">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm font-medium text-slate-900">{s.keyword}</span>
                    <PriorityChip v={s.priority} />
                    <TypeChip v={s.type} />
                    <button
                      onClick={() => copyOne(s.keyword)}
                      className="ml-auto text-[10px] text-slate-500 hover:text-slate-900"
                    >
                      {copied === s.keyword ? '✓' : '复制'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{s.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        {meta && (
          <div className="px-5 py-2 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500">
            {meta.provider} · {meta.model} · 基于 {meta.sample_size} 条高分样本 · 复制后粘到 Tasks 提交批量任务
          </div>
        )}
      </div>
    </div>
  );
}

function PlannedListModal({ items, onChange, onClose }: { items: PlannedKeyword[]; onChange: () => void; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  function copyAll() {
    navigator.clipboard.writeText(items.map((i) => i.keyword).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  async function remove(id: string) {
    try { await deletePlannedKeyword(id); onChange(); } catch (e) { alert(e instanceof Error ? e.message : String(e)); }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl max-w-xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-900">📋 待跑关键词清单 ({items.length})</div>
          <div className="flex gap-2">
            {items.length > 0 && (
              <button onClick={copyAll} className="px-3 py-1.5 text-xs bg-slate-900 text-white rounded hover:bg-slate-800">
                {copied ? '✓ 已复制' : '复制全部去 Tasks 提交'}
              </button>
            )}
            <button onClick={onClose} className="w-8 h-8 rounded hover:bg-slate-200 text-slate-500 text-lg">×</button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-3">
          {items.length === 0 ? (
            <div className="text-center text-sm text-slate-500 py-10">
              清单空。<br />从 LLM 建议里点「+ 全部加入待跑清单」积累候选词。
            </div>
          ) : (
            <ul className="space-y-1.5">
              {items.map((p) => (
                <li key={p.id} className="border border-slate-200 rounded px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium text-slate-900 flex-1">{p.keyword}</span>
                    <PriorityChip v={p.priority as 'high' | 'medium' | 'low'} />
                    <button onClick={() => remove(p.id)} className="text-[10px] text-rose-600 hover:underline">删除</button>
                  </div>
                  {p.note && <p className="text-xs text-slate-500 mt-1">{p.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function PriorityChip({ v }: { v: 'high' | 'medium' | 'low' }) {
  const m = {
    high: { c: 'bg-emerald-100 text-emerald-700', l: 'P0' },
    medium: { c: 'bg-amber-100 text-amber-700', l: 'P1' },
    low: { c: 'bg-slate-100 text-slate-500', l: 'P2' },
  }[v] || { c: 'bg-slate-100 text-slate-500', l: v };
  return <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${m.c}`}>{m.l}</span>;
}

function TypeChip({ v }: { v: 'adjacent' | 'deeper' }) {
  const m = {
    adjacent: { c: 'bg-blue-100 text-blue-700', l: '邻近' },
    deeper: { c: 'bg-purple-100 text-purple-700', l: '深挖' },
  }[v] || { c: 'bg-slate-100 text-slate-500', l: v };
  return <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${m.c}`}>{m.l}</span>;
}

function KeywordRow({ row, deleting, onDelete }: { row: KeywordRow; deleting: boolean; onDelete: () => void }) {
  const heatCls = (s: number) =>
    s >= 75 ? 'bg-red-100 text-red-700' :
    s >= 55 ? 'bg-orange-100 text-orange-700' :
    s >= 30 ? 'bg-amber-100 text-amber-800' :
    'bg-slate-100 text-slate-500';

  const shopifyPct = (row.shopify_pct * 100).toFixed(0);

  return (
    <tr className="border-t border-slate-100 hover:bg-slate-50">
      <td className="px-3 py-2 font-medium text-slate-800">{row.keyword}</td>
      <td className="px-3 py-2 text-right tnum text-slate-700">{row.ads_count}</td>
      <td className="px-3 py-2 text-right tnum text-slate-700">{row.pages_count}</td>
      <td className="px-3 py-2 text-right tnum">
        <span className={Number(shopifyPct) >= 50 ? 'text-green-700 font-medium' : 'text-slate-500'}>
          {row.shopify_count}/{row.ads_count} ({shopifyPct}%)
        </span>
      </td>
      <td className="px-3 py-2 text-right tnum text-emerald-700">{row.active_count}</td>
      <td className="px-3 py-2 text-right">
        <span className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold tnum ${heatCls(row.avg_heat)}`}>
          {row.avg_heat}
        </span>
      </td>
      <td className="px-3 py-2 text-right">
        <span className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold tnum ${heatCls(row.max_heat)}`}>
          {row.max_heat}
        </span>
      </td>
      <td className="px-3 py-2 text-slate-700 truncate max-w-[12rem]" title={row.max_heat_page || ''}>
        {row.max_heat_page || '-'}
      </td>
      <td className="px-3 py-2 text-slate-600">
        {row.top_category ? (
          <span className="text-[11px] px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded">{row.top_category}</span>
        ) : row.tagged_count < row.ads_count ? (
          <span
            className="text-[10px] text-amber-700"
            title="去 Tasks 页对相关任务点「全部重打标」"
          >
            未打标 {row.tagged_count}/{row.ads_count}
          </span>
        ) : (
          '-'
        )}
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        <Link
          to={`/library?keyword=${encodeURIComponent(row.keyword)}`}
          className="text-xs text-blue-600 hover:underline mr-3"
        >
          查看广告 →
        </Link>
        <button
          onClick={onDelete}
          disabled={deleting}
          className="text-xs text-rose-600 hover:text-rose-800 hover:underline disabled:opacity-50"
          title="删除该关键词召回的全部广告(级联清 tags / analyses)"
        >
          {deleting ? '删除中...' : '删除'}
        </button>
      </td>
    </tr>
  );
}
