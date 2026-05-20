import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import AdCard from '../components/AdCard';
import PageHeader from '../components/PageHeader';
import { useAdSearch } from '../hooks/useAdSearch';
import { useI18n } from '../i18n';
import { exportAdsToCsv } from '../utils/export';

export default function AdvertiserPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pageId: urlPageId } = useParams<{ pageId?: string }>();
  const location = useLocation();
  const presetName = (location.state as { pageName?: string } | null)?.pageName;

  const [pageId, setPageId] = useState(urlPageId || '');
  const { loading, error, ads, nextCursor, search, loadMore } = useAdSearch();

  useEffect(() => {
    if (urlPageId) {
      setPageId(urlPageId);
      search({
        search_page_ids: urlPageId,
        ad_reached_countries: ['US', 'GB', 'DE', 'FR', 'IT', 'ES'],
        ad_active_status: 'ACTIVE',
      });
    }
  }, [urlPageId, search]);

  function handleLoad() {
    const id = pageId.trim();
    if (!id) return;
    if (id !== urlPageId) navigate(`/advertiser/${encodeURIComponent(id)}`);
    else
      search({
        search_page_ids: id,
        ad_reached_countries: ['US', 'GB', 'DE', 'FR', 'IT', 'ES'],
        ad_active_status: 'ACTIVE',
      });
  }

  const advertiserName = presetName || ads[0]?.page_name;
  const fbHref = urlPageId ? `https://www.facebook.com/${urlPageId}` : null;

  return (
    <div>
      <PageHeader title={t('advertiser.title')} subtitle={t('advertiser.subtitle')} />

      <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 flex gap-2 items-end mb-5">
        <div className="flex-1">
          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">
            {t('advertiser.pageIdLabel')}
          </label>
          <input
            type="text"
            value={pageId}
            onChange={(e) => setPageId(e.target.value)}
            placeholder={t('advertiser.pageIdPlaceholder')}
            className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono"
            onKeyDown={(e) => e.key === 'Enter' && handleLoad()}
          />
        </div>
        <button
          onClick={handleLoad}
          disabled={!pageId.trim() || loading}
          className="px-4 py-2 bg-brand-600 text-white rounded font-medium hover:bg-brand-700 disabled:bg-slate-300 shadow-sm"
        >
          {loading ? t('common.loading') : t('advertiser.load')}
        </button>
      </div>

      <div className="text-xs text-slate-500 px-1">💡 {t('advertiser.fromCardHint')}</div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm">
          {error}
        </div>
      )}

      {urlPageId && !loading && ads.length === 0 && !error && (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-slate-500">
          {t('advertiser.noPageId')}
        </div>
      )}

      {(advertiserName || ads.length > 0) && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="font-semibold text-slate-800">{advertiserName}</div>
            <div className="text-xs text-slate-500 mt-0.5">
              {t('advertiser.totalAds')}{' '}
              <span className="font-semibold text-slate-700">{ads.length}</span>{' '}
              {t('advertiser.totalAdsSuffix')}
              {fbHref && (
                <>
                  {' · '}
                  <a
                    href={fbHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand-600 hover:underline"
                  >
                    {t('advertiser.facebookPage')} →
                  </a>
                </>
              )}
            </div>
          </div>
          {ads.length > 0 && (
            <button
              onClick={() => exportAdsToCsv(ads, `advertiser-${urlPageId || 'export'}.csv`)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('common.export')}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {ads.map((ad) => (
          <AdCard key={ad.id} ad={ad} />
        ))}
      </div>

      {nextCursor && (
        <div className="text-center">
          <button
            onClick={loadMore}
            disabled={loading}
            className="px-6 py-2 bg-white border border-slate-300 rounded font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? t('common.loading') : t('common.loadMore')}
          </button>
        </div>
      )}
    </div>
  );
}
