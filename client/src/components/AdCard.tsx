import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useFavorites } from '../hooks/useFavorites';
import { classifyLanding, LANDING_META } from '../utils/landing';
import type { Ad } from '../types/ad';

interface Props {
  ad: Ad;
}

function daysRunning(start?: string, stop?: string, totalSeconds?: number): number | null {
  if (typeof totalSeconds === 'number' && totalSeconds > 0) {
    return Math.max(1, Math.floor(totalSeconds / 86400));
  }
  if (!start) return null;
  const startMs = Date.parse(start);
  if (Number.isNaN(startMs)) return null;
  const endMs = stop ? Date.parse(stop) : Date.now();
  return Math.max(1, Math.floor((endMs - startMs) / 86400_000));
}

function hostnameOf(url?: string): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export default function AdCard({ ad }: Props) {
  const { t } = useI18n();
  const { isFavorite, toggle } = useFavorites();
  const fav = isFavorite(ad.id);
  const [imgFailed, setImgFailed] = useState(false);

  const body = ad.ad_creative_bodies?.[0] || ad.ad_creative_link_descriptions?.[0] || '';
  const title = ad.ad_creative_link_titles?.[0];
  const days = daysRunning(ad.ad_delivery_start_time, ad.ad_delivery_stop_time, ad.total_active_seconds);
  const isEvergreen = days !== null && days >= 90;
  const landingHost = hostnameOf(ad.link_url);
  const landingType = classifyLanding(ad.link_url);
  const landingMeta = LANDING_META[landingType];

  return (
    <article className="bg-white rounded-md border border-slate-200 hover:border-slate-300 hover:shadow-sm transition overflow-hidden flex flex-col">
      {(ad.image_url || ad.is_video || ad.is_dynamic_ad) && (
        <a
          href={ad.ad_snapshot_url}
          target="_blank"
          rel="noopener noreferrer"
          className="block bg-slate-100 aspect-[4/3] overflow-hidden relative group"
        >
          {ad.image_url && !imgFailed ? (
            <img
              src={`/api/img?url=${encodeURIComponent(ad.image_url)}`}
              alt={title || ad.page_name || ''}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-1 px-3 text-center">
              <span className="text-3xl">
                {ad.is_dynamic_ad ? '🔄' : ad.is_video ? '🎬' : '🖼️'}
              </span>
              <span>
                {ad.is_dynamic_ad
                  ? t('adCard.dynamicAd')
                  : ad.is_video
                    ? t('adCard.videoAd')
                    : t('adCard.imageUnavailable')}
              </span>
            </div>
          )}
          <div className="absolute top-2 left-2 flex gap-1">
            {ad.is_video && (
              <div className="px-1.5 py-0.5 bg-black/60 text-white text-[10px] rounded font-medium tracking-wide">
                ▶ VIDEO
              </div>
            )}
            {ad.is_dynamic_ad && (
              <div
                className="px-1.5 py-0.5 bg-purple-600/80 text-white text-[10px] rounded font-medium tracking-wide"
                title={t('adCard.dynamicAdHint')}
              >
                🔄 DPA
              </div>
            )}
          </div>
        </a>
      )}
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-2">
          {ad.page_id ? (
            <Link
              to={`/advertiser/${ad.page_id}`}
              state={{ pageName: ad.page_name }}
              className="font-medium text-slate-800 truncate hover:text-brand-600 hover:underline"
              title={t('adCard.viewAdvertiser')}
            >
              {ad.page_name || t('adCard.unknownAdvertiser')}
            </Link>
          ) : (
            <div className="font-medium text-slate-800 truncate" title={ad.page_name}>
              {ad.page_name || t('adCard.unknownAdvertiser')}
            </div>
          )}
          <div className="flex items-center gap-1 flex-shrink-0">
            {ad.publisher_platforms?.map((p) => (
              <span
                key={p}
                className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase tracking-wide"
              >
                {p === 'facebook' ? 'FB' : p === 'instagram' ? 'IG' : p.slice(0, 3)}
              </span>
            ))}
            <button
              type="button"
              onClick={() => toggle(ad)}
              title={fav ? t('adCard.unfavorite') : t('adCard.favorite')}
              className={`ml-1 text-lg leading-none transition ${
                fav ? 'text-amber-400 hover:text-amber-500' : 'text-slate-300 hover:text-amber-400'
              }`}
            >
              {fav ? '★' : '☆'}
            </button>
          </div>
        </div>

        {title && <div className="text-sm font-medium text-slate-700 mb-1 line-clamp-2">{title}</div>}
        {body && (
          <p className="text-xs text-slate-600 line-clamp-3 mb-3 whitespace-pre-wrap">{body}</p>
        )}

        {(ad.cta_text || landingHost) && (
          <div className="mb-3 flex items-center gap-2 flex-wrap text-xs">
            {ad.cta_text && (
              <span className="inline-flex items-center px-2 py-1 bg-brand-50 text-brand-700 rounded font-medium">
                {ad.cta_text}
              </span>
            )}
            {landingType !== 'unknown' && (
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded font-medium ${landingMeta.bg} ${landingMeta.text}`}
                title={landingMeta.label}
              >
                {landingMeta.isIndependent && '🟢'}
                <span className="ml-0.5">{landingMeta.label}</span>
              </span>
            )}
            {landingHost && ad.link_url && (
              <a
                href={ad.link_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-500 hover:text-brand-600 truncate max-w-[200px]"
                title={ad.link_url}
              >
                🔗 {landingHost}
              </a>
            )}
          </div>
        )}

        <div className="mt-auto flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div>
            {ad.ad_delivery_start_time && (
              <span>
                {t('adCard.deliveredOn')} {ad.ad_delivery_start_time}
                {days !== null && (
                  <span className={`ml-1 ${isEvergreen ? 'text-emerald-600 font-semibold' : ''}`}>
                    · {days}
                    {t('adCard.daysSuffix')}
                    {isEvergreen && ' 🌱'}
                  </span>
                )}
              </span>
            )}
          </div>
          {ad.ad_snapshot_url && (
            <a
              href={ad.ad_snapshot_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-600 hover:underline font-medium"
            >
              {t('adCard.viewFull')}
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
