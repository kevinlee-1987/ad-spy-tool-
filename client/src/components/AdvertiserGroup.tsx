import { useState } from 'react';
import { Link } from 'react-router-dom';
import AdCard from './AdCard';
import { LANDING_META } from '../utils/landing';
import type { AdvertiserGroup as Group } from '../utils/grouping';
import { useI18n } from '../i18n';

interface Props {
  group: Group;
  defaultOpen?: boolean;
}

// 主导落地类型 → 左侧 2px 色条 hex
const ACCENT_HEX: Record<string, string> = {
  custom: '#10b981', // emerald
  shopify_default: '#0ea5e9', // sky
  amazon: '#f59e0b', // amber
  ebay: '#94a3b8',
  etsy: '#fb923c',
  aliexpress: '#ef4444',
  walmart: '#3b82f6',
  target: '#ef4444',
  temu: '#fb923c',
  shein: '#94a3b8',
  tiktokshop: '#94a3b8',
  facebook: '#94a3b8',
  unknown: '#cbd5e1',
};

export default function AdvertiserGroup({ group, defaultOpen = false }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const meta = LANDING_META[group.dominantLanding];
  const accent = ACCENT_HEX[group.dominantLanding] || ACCENT_HEX.unknown;

  return (
    <div
      className="bg-white rounded-md border border-slate-200 overflow-hidden border-l-2"
      style={{ borderLeftColor: accent }}
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="text-slate-400 text-[10px] w-3 flex-shrink-0">{open ? '▼' : '▶'}</span>

          {/* 广告主名 */}
          {group.page_id ? (
            <Link
              to={`/advertiser/${group.page_id}`}
              state={{ pageName: group.page_name }}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-slate-900 text-sm truncate hover:text-brand-600 hover:underline tracking-tight"
            >
              {group.page_name}
            </Link>
          ) : (
            <span className="font-semibold text-slate-900 text-sm truncate tracking-tight">
              {group.page_name}
            </span>
          )}

          {/* 主导落地类型徽章 */}
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded font-medium flex-shrink-0 uppercase tracking-wider ${meta.bg} ${meta.text}`}
            title={
              group.landingTypes.length > 1
                ? group.landingTypes.map((tp) => LANDING_META[tp].label).join(' / ')
                : meta.label
            }
          >
            {meta.label}
            {group.landingTypes.length > 1 && (
              <span className="opacity-60 ml-1 normal-case">+{group.landingTypes.length - 1}</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          {/* 平台 chips */}
          <div className="flex gap-1">
            {[...group.platforms].map((p) => (
              <span
                key={p}
                className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 uppercase tracking-wider font-medium"
              >
                {p === 'facebook' ? 'FB' : p === 'instagram' ? 'IG' : p.slice(0, 3)}
              </span>
            ))}
          </div>

          {/* 广告数 — 大数字 + 小 label */}
          <div className="flex items-baseline gap-1">
            <span className="text-base font-semibold text-slate-900 tnum">{group.ads.length}</span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              {t('group.adsCount')}
            </span>
          </div>
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-3 border-t border-slate-200 bg-slate-50/60">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {group.ads.map((ad) => (
              <AdCard key={ad.id} ad={ad} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
