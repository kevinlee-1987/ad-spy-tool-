import { motion, useReducedMotion } from 'motion/react';
import { TrendUp } from '@phosphor-icons/react';

// 真实产品组件的迷你版（热度评分可视化），不是伪装成截图的假面板：
// 无浏览器窗口装饰、无杜撰的平台总量数字。数据为示例，仅展示 0–100 热度分的形态。
const ROWS = [
  { tag: '美妆个护', heat: 87, active: true },
  { tag: '宠物智能用品', heat: 76, active: true },
  { tag: '家居氛围灯', heat: 64, active: true },
  { tag: '户外便携装备', heat: 58, active: true },
  { tag: '极简配饰', heat: 52, active: false },
  { tag: '母婴益智玩具', heat: 43, active: true },
];

function heatColor(h: number) {
  if (h >= 70) return 'from-rose-500 to-amber-400';
  if (h >= 50) return 'from-amber-500 to-amber-300';
  return 'from-slate-400 to-slate-300';
}

export default function HeatBoard() {
  const reduce = useReducedMotion();

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card-soft overflow-hidden">
      {/* 头部：真实 live 指示（语义状态，非装饰），无假窗口栏 */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <TrendUp size={16} weight="bold" />
          </span>
          <span className="text-sm font-semibold text-slate-800">热度榜</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
          <span className="relative flex h-2 w-2">
            {!reduce && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          实时监控中
        </span>
      </div>

      <div className="divide-y divide-slate-50">
        {ROWS.map((r, i) => (
          <div key={r.tag} className="flex items-center gap-3 px-5 py-3">
            <span
              className={`grid h-6 w-6 flex-shrink-0 place-items-center rounded-md text-xs font-bold tabular-nums ${
                i < 3 ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {i + 1}
            </span>
            <span className="w-28 flex-shrink-0 truncate text-sm font-medium text-slate-700">
              {r.tag}
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
              <motion.div
                className={`h-full origin-left rounded-full bg-gradient-to-r ${heatColor(r.heat)}`}
                initial={reduce ? false : { scaleX: 0 }}
                whileInView={{ scaleX: r.heat / 100 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 0.9, delay: 0.15 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                style={{ width: '100%' }}
              />
            </div>
            <span className="w-7 flex-shrink-0 text-right text-sm font-bold tabular-nums text-slate-800">
              {r.heat}
            </span>
            <span
              className={`w-11 flex-shrink-0 rounded px-1.5 py-0.5 text-center text-[11px] font-medium ${
                r.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'
              }`}
            >
              {r.active ? '在投' : '已停'}
            </span>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-100 px-5 py-2.5 text-[11px] text-slate-400">
        示例数据，用于演示热度评分形态
      </div>
    </div>
  );
}
