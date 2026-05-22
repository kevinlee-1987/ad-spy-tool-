import { useState } from 'react';
import type { LibraryAd } from '../api/library';
import { retagTask } from '../api/library';
import type { Ad } from '../types/ad';
import { useFavorites } from '../hooks/useFavorites';
import { getActiveLLM } from '../api/llm';
import AdAnalysisModal from './AdAnalysisModal';
import LandingTrendsModal from './LandingTrendsModal';

type HeatT = NonNullable<LibraryAd['heat']>;

const HEAT_STYLE: Record<HeatT['level'], { ribbon: string; border: string; label: string; emoji: string }> = {
  burning: { ribbon: 'bg-gradient-to-r from-red-600 to-orange-500 text-white', border: 'border-red-300 shadow-[0_0_0_2px_rgba(220,38,38,0.15)]', label: 'BURNING 爆款', emoji: '🔥' },
  hot:     { ribbon: 'bg-gradient-to-r from-orange-500 to-amber-400 text-white', border: 'border-orange-200', label: 'HOT 热', emoji: '🔥' },
  warm:    { ribbon: 'bg-amber-100 text-amber-900', border: 'border-slate-200', label: 'WARM 温', emoji: '·' },
  cold:    { ribbon: 'bg-slate-100 text-slate-500', border: 'border-slate-200', label: 'COLD 冷', emoji: '·' },
};

export function libraryAdToAd(ad: LibraryAd): Ad {
  return {
    id: ad.ad_id,
    page_id: ad.page_id || undefined,
    page_name: ad.page_name || undefined,
    ad_creative_bodies: ad.body_text ? [ad.body_text] : undefined,
    ad_snapshot_url: `https://www.facebook.com/ads/library/?id=${ad.ad_id}`,
    ad_delivery_start_time: ad.delivery_start_time || undefined,
    ad_delivery_stop_time: ad.delivery_stop_time || undefined,
    publisher_platforms: ad.publisher_platforms,
    image_url: ad.image_url || undefined,
    video_url: ad.video_url || undefined,
    is_video: ad.is_video,
    display_format: ad.display_format || undefined,
    cta_text: ad.cta_text || undefined,
    cta_type: ad.cta_type || undefined,
    link_url: ad.link_url || undefined,
    total_active_seconds: ad.total_active_seconds || undefined,
    is_active: ad.is_active,
    source: 'searchapi',
  };
}

export default function LibraryCard({
  ad,
  selected,
  onToggleSelect,
}: {
  ad: LibraryAd;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}) {
  const { isFavorite, toggle } = useFavorites();
  const fav = isFavorite(ad.ad_id);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [showTrends, setShowTrends] = useState(false);
  const days = ad.total_active_seconds ? Math.floor(ad.total_active_seconds / 86400) : null;
  const evergreen = days !== null && days >= 90;
  const hostname = (() => {
    if (!ad.link_url) return null;
    try {
      return new URL(ad.link_url).hostname.replace(/^www\./, '');
    } catch {
      return null;
    }
  })();
  const heat = ad.heat;

  function handleFavorite(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    toggle(libraryAdToAd(ad));
  }

  return (
    <article className={`relative bg-white border rounded-md overflow-hidden flex flex-col transition ${heat ? HEAT_STYLE[heat.level].border : 'border-slate-200'} ${selected ? 'ring-2 ring-blue-500' : ''}`}>
      {onToggleSelect && (
        <label
          className="absolute top-1.5 left-1.5 z-10 w-6 h-6 rounded bg-white/90 border border-slate-300 shadow-sm flex items-center justify-center cursor-pointer hover:bg-white"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={!!selected}
            onChange={() => onToggleSelect(ad.ad_id)}
            className="accent-blue-600 w-3.5 h-3.5"
          />
        </label>
      )}
      {heat && <HeatRibbon heat={heat} />}
      {(ad.image_url || ad.is_video) && (
        <a
          href={`https://www.facebook.com/ads/library/?id=${ad.ad_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="block bg-slate-100 aspect-[4/3] overflow-hidden relative group"
        >
          {ad.image_url && (
            <img
              src={`/api/img?url=${encodeURIComponent(ad.image_url)}`}
              alt={ad.page_name || ''}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
            />
          )}
          {ad.is_video && (
            <span className="absolute top-2 left-2 px-1.5 py-0.5 bg-black/70 text-white text-[10px] rounded">VIDEO</span>
          )}
          {evergreen && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 bg-emerald-600 text-white text-[10px] rounded">
              EVERGREEN
            </span>
          )}
        </a>
      )}
      <div className="p-3 flex-1 flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-800 truncate">{ad.page_name || '(unknown)'}</span>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${ad.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
              {ad.is_active ? 'ACTIVE' : 'STOPPED'}
            </span>
            {ad.landing?.platform === 'shopify' && (
              <button
                onClick={(e) => { e.stopPropagation(); setShowTrends(true); }}
                title="📈 销量趋势(快照对比)"
                className="w-6 h-6 rounded flex items-center justify-center transition bg-slate-100 text-slate-500 hover:bg-emerald-100 hover:text-emerald-600"
              >
                📈
              </button>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); setShowAnalysis(true); }}
              title="🧠 LLM 深度分析(产品/创意/店铺/机会)"
              className="w-6 h-6 rounded flex items-center justify-center transition bg-slate-100 text-slate-500 hover:bg-purple-100 hover:text-purple-600"
            >
              🧠
            </button>
            <button
              onClick={handleFavorite}
              title={fav ? '取消收藏' : '收藏到收藏夹'}
              className={`w-6 h-6 rounded flex items-center justify-center transition ${
                fav ? 'bg-amber-400 text-white' : 'bg-slate-100 text-slate-400 hover:bg-amber-100 hover:text-amber-600'
              }`}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill={fav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                <path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6L12 17l-5.4 2.7 1-6L3.2 9.4l6.1-.9L12 3z" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
        {showAnalysis && (
          <AdAnalysisModal
            adId={ad.ad_id}
            adName={ad.page_name || ad.ad_id}
            onClose={() => setShowAnalysis(false)}
          />
        )}
        {showTrends && ad.landing?.domain && (
          <LandingTrendsModal
            domain={ad.landing.domain}
            onClose={() => setShowTrends(false)}
          />
        )}

        {ad.body_text && (
          <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{ad.body_text}</p>
        )}

        {ad.tag ? (
          <div className="flex flex-wrap gap-1 text-[10px]">
            <Chip color="purple">{ad.tag.category}</Chip>
            <Chip color="blue">{ad.tag.creative_type}</Chip>
            <Chip color="amber">{ad.tag.price_range}</Chip>
            {ad.tag.selling_point && ad.tag.selling_point !== 'unclear' && (
              <Chip color="slate">{ad.tag.selling_point}</Chip>
            )}
          </div>
        ) : (
          <RetagButton adTaskId={ad.task_id} />
        )}

        {ad.landing && <LandingSnippet landing={ad.landing} />}

        <div className="mt-auto pt-2 border-t border-slate-100 text-[10px] text-slate-500 flex items-center justify-between gap-2">
          <span className="truncate">
            {hostname || '—'} {days !== null && <span className="ml-1 tnum">· {days}d</span>}
          </span>
          {ad.keyword && <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 truncate max-w-[6rem]">{ad.keyword}</span>}
        </div>
      </div>
    </article>
  );
}

function HeatRibbon({ heat }: { heat: HeatT }) {
  const s = HEAT_STYLE[heat.level];
  const b = heat.breakdown;
  const fmt = (x: number) => (x * 100).toFixed(0).padStart(3, ' ');
  const title = [
    `综合热度评分 ${heat.score}`,
    `数据来源:${heat.source === 'full' ? 'Shopify 全维度' : '只有广告活跃度(无 Shopify 数据)'}`,
    ``,
    `── A. Shopify 店铺(权重 40) ──`,
    `  新品占比         ${fmt(b.new_ratio)}%   (×10)`,
    `  新品规模         ${fmt(b.new_abs)}%   (×7)`,
    `  断货适中度       ${fmt(b.oos)}%   (×10)`,
    `  价格聚焦         ${fmt(b.price_focus)}%   (×5)`,
    `  上架快测匹配     ${fmt(b.fast_test)}%   (×8)`,
    `── B. Page 投放强度(权重 35) ──`,
    `  广告数           ${fmt(b.page_ad_count)}%   (×8)`,
    `  最长活跃天数     ${fmt(b.page_max_days)}%   (×8)`,
    `  创意多样性       ${fmt(b.distinct_creatives)}%   (×6)`,
    `  关键词召回       ${fmt(b.keyword_recall)}%   (×6)`,
    `  单品集中度       ${fmt(b.product_concentration)}%   (×7)`,
    `── C. 广告成熟度(权重 25) ──`,
    `  DPA/DCO 模板     ${fmt(b.is_dpa)}%   (×5)`,
    `  转化 CTA         ${fmt(b.cta_conversion)}%   (×8)`,
    `  UTM 复杂度       ${fmt(b.utm_complexity)}%   (×4)`,
    `  视频广告         ${fmt(b.video_premium)}%   (×8)`,
  ].join('\n');
  return (
    <div
      title={title}
      className={`px-3 py-1.5 ${s.ribbon} flex items-center justify-between text-xs font-bold tracking-wide`}
    >
      <span className="flex items-center gap-1.5">
        <span className="text-base leading-none">{s.emoji}</span>
        <span>{s.label}</span>
      </span>
      <span className="tnum text-base leading-none">{heat.score}</span>
    </div>
  );
}

function LandingSnippet({ landing }: { landing: NonNullable<LibraryAd['landing']> }) {
  const platformBadge: Record<string, { color: string; label: string }> = {
    shopify: { color: 'bg-green-100 text-green-800', label: 'Shopify' },
    woocommerce: { color: 'bg-purple-100 text-purple-800', label: 'WooCommerce' },
    shoplazza: { color: 'bg-blue-100 text-blue-800', label: 'Shoplazza' },
    shopline: { color: 'bg-blue-100 text-blue-800', label: 'SHOPLINE' },
    unknown: { color: 'bg-slate-100 text-slate-600', label: 'Other' },
    error: { color: 'bg-rose-100 text-rose-700', label: 'Error' },
  };
  const pb = platformBadge[landing.platform || 'unknown'] || platformBadge.unknown;
  const hasShopifyData = landing.platform === 'shopify' && landing.product_count !== null;

  return (
    <div className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded text-[10px] text-slate-700 space-y-1">
      <div className="flex items-center gap-1.5">
        <span className={`px-1.5 py-0.5 rounded font-medium ${pb.color}`}>{pb.label}</span>
        {hasShopifyData && (
          <span className="tnum text-slate-500">{landing.product_count} SKU</span>
        )}
        {landing.price_median !== null && (
          <span className="tnum text-slate-500">
            ${landing.price_min?.toFixed(0)}–${landing.price_max?.toFixed(0)} (中位 ${landing.price_median.toFixed(0)})
          </span>
        )}
      </div>
      {hasShopifyData && (
        <div className="flex items-center gap-2 text-slate-600">
          <span title="近 7/30/90 天新品数">
            新品 <span className="tnum">{landing.new_7d}</span>/
            <span className="tnum">{landing.new_30d}</span>/
            <span className="tnum">{landing.new_90d}</span>
          </span>
          {landing.oos_rate !== null && (
            <span className={landing.oos_rate > 0.1 ? 'text-amber-700' : 'text-slate-500'}>
              断货 <span className="tnum">{(landing.oos_rate * 100).toFixed(0)}%</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function RetagButton({ adTaskId }: { adTaskId: string | null }) {
  const [submitting, setSubmitting] = useState(false);
  if (!adTaskId) {
    return <span className="text-[10px] text-slate-400">(无 task,无法打标)</span>;
  }
  async function handle() {
    if (!getActiveLLM()) {
      alert('请先在 Settings 配置任一 LLM(Gemini / OpenAI / DeepSeek)');
      return;
    }
    if (!adTaskId) return;
    setSubmitting(true);
    try {
      await retagTask(adTaskId, { only_missing: true });
      alert('已加入打标队列,完成后刷新页面查看标签');
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <button
      onClick={handle}
      disabled={submitting}
      className="self-start text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 disabled:opacity-50"
    >
      {submitting ? '提交中...' : '未打标 · 触发本任务打标'}
    </button>
  );
}

function Chip({ children, color }: { children: React.ReactNode; color: 'purple' | 'blue' | 'amber' | 'slate' }) {
  const styles: Record<string, string> = {
    purple: 'bg-purple-100 text-purple-700',
    blue: 'bg-blue-100 text-blue-700',
    amber: 'bg-amber-100 text-amber-700',
    slate: 'bg-slate-100 text-slate-700',
  };
  return <span className={`px-1.5 py-0.5 rounded font-medium ${styles[color]}`}>{children}</span>;
}
