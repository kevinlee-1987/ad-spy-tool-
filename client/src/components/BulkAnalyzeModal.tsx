import { useEffect, useRef, useState } from 'react';
import { analyzeAd, getAdAnalysis } from '../api/library';

interface Item {
  ad_id: string;
  page_name: string;
  status: 'pending' | 'running' | 'done' | 'cached' | 'error';
  msg?: string;
}

export default function BulkAnalyzeModal({
  ads,
  onClose,
}: {
  ads: { ad_id: string; page_name: string | null }[];
  onClose: () => void;
}) {
  const [items, setItems] = useState<Item[]>(
    ads.map((a) => ({ ad_id: a.ad_id, page_name: a.page_name || a.ad_id, status: 'pending' })),
  );
  const [running, setRunning] = useState(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    runAll();
    return () => { cancelledRef.current = true; };
  }, []);

  async function runAll() {
    setRunning(true);
    for (let i = 0; i < items.length; i++) {
      if (cancelledRef.current) break;
      const it = items[i];
      setItems((prev) => prev.map((x, idx) => (idx === i ? { ...x, status: 'running' } : x)));
      try {
        // 先看缓存
        const cached = await getAdAnalysis(it.ad_id);
        if (cached) {
          setItems((prev) => prev.map((x, idx) => (idx === i ? { ...x, status: 'cached' } : x)));
          continue;
        }
        await analyzeAd(it.ad_id);
        setItems((prev) => prev.map((x, idx) => (idx === i ? { ...x, status: 'done' } : x)));
      } catch (e) {
        setItems((prev) => prev.map((x, idx) => (idx === i ? { ...x, status: 'error', msg: e instanceof Error ? e.message : String(e) } : x)));
      }
    }
    setRunning(false);
  }

  const done = items.filter((i) => i.status === 'done' || i.status === 'cached').length;
  const errs = items.filter((i) => i.status === 'error').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-lg shadow-xl max-w-xl w-full max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">🧠 批量分析</div>
            <div className="text-sm text-slate-700">
              进度 <span className="tnum font-semibold">{done}</span> / {items.length}
              {errs > 0 && <span className="text-rose-600 ml-2">· {errs} 失败</span>}
            </div>
          </div>
          <button
            onClick={() => {
              if (running) {
                cancelledRef.current = true;
                setRunning(false);
              } else {
                onClose();
              }
            }}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded hover:bg-slate-50"
          >
            {running ? '中断' : '关闭'}
          </button>
        </div>
        <div className="flex-1 overflow-auto p-2">
          <ul className="divide-y divide-slate-100">
            {items.map((it) => (
              <li key={it.ad_id} className="px-3 py-2 flex items-center gap-3 text-sm">
                <StatusBadge s={it.status} />
                <span className="flex-1 truncate text-slate-700">{it.page_name}</span>
                {it.msg && <span className="text-xs text-rose-600 truncate max-w-[14rem]">{it.msg}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className="px-5 py-2 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500">
          缓存的会瞬间完成 · 新分析每条 15-30s · 串行跑避免触发 LLM 限流
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ s }: { s: Item['status'] }) {
  const map = {
    pending:  { cls: 'bg-slate-100 text-slate-500', txt: '等待' },
    running:  { cls: 'bg-blue-100 text-blue-700 animate-pulse', txt: '分析中' },
    done:     { cls: 'bg-emerald-100 text-emerald-700', txt: '✓ 完成' },
    cached:   { cls: 'bg-slate-200 text-slate-600', txt: '已缓存' },
    error:    { cls: 'bg-rose-100 text-rose-700', txt: '✗ 失败' },
  };
  const m = map[s];
  return <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${m.cls} w-16 text-center flex-shrink-0`}>{m.txt}</span>;
}
