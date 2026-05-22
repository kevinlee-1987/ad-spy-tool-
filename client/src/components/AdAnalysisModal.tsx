import { useEffect, useState } from 'react';
import { analyzeAd, getAdAnalysis, type AdAnalysis, type AdAnalysisResult } from '../api/library';

export default function AdAnalysisModal({
  adId,
  adName,
  onClose,
}: {
  adId: string;
  adName: string;
  onClose: () => void;
}) {
  const [result, setResult] = useState<AdAnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getAdAnalysis(adId)
      .then((r) => {
        if (cancelled) return;
        if (r) {
          setResult(r);
        } else {
          // 没缓存,自动跑一次
          setRunning(true);
          analyzeAd(adId)
            .then((rr) => { if (!cancelled) setResult(rr); })
            .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); })
            .finally(() => { if (!cancelled) setRunning(false); });
        }
      })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [adId]);

  async function reanalyze() {
    setRunning(true);
    setError(null);
    try {
      const r = await analyzeAd(adId, { force: true });
      setResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 uppercase tracking-wider">🧠 深度分析</div>
            <div className="font-semibold text-slate-900 truncate">{adName}</div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {result && (
              <button
                onClick={reanalyze}
                disabled={running}
                className="text-xs px-2 py-1 border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
              >
                {running ? '重新分析中...' : '重新分析'}
              </button>
            )}
            <button onClick={onClose} className="w-8 h-8 rounded hover:bg-slate-200 text-slate-500 text-lg">×</button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5">
          {(loading || running) && (
            <div className="py-12 text-center text-sm text-slate-500">
              {running ? 'LLM 正在分析中,约 15-30 秒...' : '加载中...'}
            </div>
          )}
          {error && (
            <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800 mb-3">
              {error}
            </div>
          )}
          {result && <AnalysisBody a={result.analysis} />}
        </div>

        {result && (
          <div className="px-5 py-2 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500 flex items-center justify-between">
            <span>{result.provider} · {result.model}{result.cached ? ' · 缓存' : ''}</span>
            <span>{new Date(result.created_at).toLocaleString()}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function AnalysisBody({ a }: { a: AdAnalysis }) {
  return (
    <div className="space-y-5">
      <Section title="📦 产品评估">
        <div className="flex items-center gap-2 mb-2">
          <PotentialChip v={a.product_assessment.selling_potential} />
        </div>
        <p className="text-sm text-slate-800 mb-2">{a.product_assessment.summary}</p>
        <p className="text-xs text-slate-600 leading-relaxed">{a.product_assessment.reasoning}</p>
      </Section>

      <Section title="🎬 创意拆解">
        <KV k="钩子" v={a.creative_breakdown.hook} />
        <KV k="价值主张" v={a.creative_breakdown.value_prop} />
        <KV k="CTA 评价" v={a.creative_breakdown.cta_strength} />
        <BulletGroup label="✅ 可借鉴" items={a.creative_breakdown.what_works} color="emerald" />
        <BulletGroup label="⚠️ 可改进" items={a.creative_breakdown.what_to_improve} color="amber" />
      </Section>

      <Section title="🏪 店铺评估">
        <div className="flex items-center gap-2 mb-2">
          <MaturityChip v={a.store_assessment.maturity} />
          {a.store_assessment.follow_worthy ? (
            <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-[11px] font-medium">⭐ 值得跟踪</span>
          ) : (
            <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded text-[11px]">不必跟踪</span>
          )}
        </div>
        <KV k="垂直方向" v={a.store_assessment.specialization} />
        <p className="text-xs text-slate-600 leading-relaxed mt-2">{a.store_assessment.notes}</p>
      </Section>

      <Section title="🎯 给你的机会">
        <div className="flex items-center gap-2 mb-2">
          {a.opportunity_for_you.should_copy ? (
            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[11px] font-medium">建议借鉴</span>
          ) : (
            <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded text-[11px]">不建议跟</span>
          )}
        </div>
        <KV k="差异化切入" v={a.opportunity_for_you.angle_to_differentiate} />
        <BulletGroup label="📋 下一步" items={a.opportunity_for_you.next_steps} color="blue" />
      </Section>

      {a.red_flags?.length > 0 && (
        <Section title="🚩 红旗">
          <BulletGroup items={a.red_flags} color="rose" />
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-slate-200 rounded-md overflow-hidden">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-700">
        {title}
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="text-sm mb-1">
      <span className="text-slate-500 font-medium">{k}:</span>
      <span className="text-slate-800 ml-1">{v}</span>
    </div>
  );
}

function BulletGroup({ label, items, color }: { label?: string; items: string[]; color: 'emerald' | 'amber' | 'blue' | 'rose' }) {
  if (!items || items.length === 0) return null;
  const colors: Record<string, string> = {
    emerald: 'text-emerald-700',
    amber: 'text-amber-700',
    blue: 'text-blue-700',
    rose: 'text-rose-700',
  };
  return (
    <div className="mt-2">
      {label && <div className={`text-xs font-medium mb-1 ${colors[color]}`}>{label}</div>}
      <ul className="space-y-1 text-xs text-slate-700">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2">
            <span className={`flex-shrink-0 ${colors[color]}`}>•</span>
            <span className="flex-1">{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PotentialChip({ v }: { v: 'high' | 'medium' | 'low' }) {
  const map = {
    high: { color: 'bg-emerald-100 text-emerald-700', label: '高潜力' },
    medium: { color: 'bg-amber-100 text-amber-700', label: '中等' },
    low: { color: 'bg-slate-100 text-slate-500', label: '低潜力' },
  };
  const m = map[v] || map.medium;
  return <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${m.color}`}>{m.label}</span>;
}

function MaturityChip({ v }: { v: 'early' | 'growing' | 'established' }) {
  const map = {
    early: { color: 'bg-slate-100 text-slate-600', label: '早期' },
    growing: { color: 'bg-blue-100 text-blue-700', label: '成长中' },
    established: { color: 'bg-emerald-100 text-emerald-700', label: '成熟' },
  };
  const m = map[v] || map.growing;
  return <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${m.color}`}>{m.label}</span>;
}
