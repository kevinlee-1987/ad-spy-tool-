import type { ReactNode } from 'react';

interface Props {
  title: string;
  subtitle?: string;
  /** 右侧操作槽位 */
  actions?: ReactNode;
  /** 大数字 / KPI 显示在标题右边(可选) */
  metric?: { label: string; value: string | number } | null;
}

/**
 * 商业数据网站风格的页面头部 —— 不是卡片,是 main 顶部的边框分隔条。
 * 紧凑、信息密度高、无 emoji 花哨,用作所有页面的统一 chrome。
 */
export default function PageHeader({ title, subtitle, actions, metric }: Props) {
  return (
    <div className="bg-white border-b border-slate-200 -mx-6 -mt-6 px-6 py-5 mb-6 flex items-center justify-between gap-6 flex-wrap">
      <div className="flex items-baseline gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {metric && (
          <div className="pl-4 border-l border-slate-200 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-slate-900 tnum">{metric.value}</span>
            <span className="text-xs text-slate-500 uppercase tracking-wider">{metric.label}</span>
          </div>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  );
}
