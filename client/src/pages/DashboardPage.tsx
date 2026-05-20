import { useMemo, useState } from 'react';
import SearchBar from '../components/SearchBar';
import FilterPanel from '../components/FilterPanel';
import PageHeader from '../components/PageHeader';
import { DurationBar, PlatformPie, TopAdvertisersBar } from '../components/StatsChart';
import { useAdSearch } from '../hooks/useAdSearch';
import { useI18n } from '../i18n';
import { computeStats } from '../utils/stats';
import type { AdSearchParams } from '../types/ad';

export default function DashboardPage() {
  const { t } = useI18n();
  const [countries, setCountries] = useState<string[]>(['US']);
  const [status, setStatus] = useState<NonNullable<AdSearchParams['ad_active_status']>>('ACTIVE');
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [mediaType, setMediaType] = useState<NonNullable<AdSearchParams['media_type']>>('ALL');
  const [keyword, setKeyword] = useState('');
  const { loading, error, ads, search } = useAdSearch();

  function handleSearch(kw: string) {
    setKeyword(kw);
    search({
      search_terms: kw,
      ad_reached_countries: countries,
      ad_active_status: status,
      publisher_platforms: platforms,
      media_type: mediaType,
      limit: 100,
    });
  }

  const stats = useMemo(() => computeStats(ads), [ads]);

  return (
    <div>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} />
      <div className="mb-5">
        <SearchBar onSearch={handleSearch} loading={loading} defaultValue={keyword} />
      </div>

      <div className="flex gap-5 items-start">
        <FilterPanel
          countries={countries}
          status={status}
          platforms={platforms}
          mediaType={mediaType}
          onChange={({ countries: c, status: s, platforms: p, mediaType: m }) => {
            if (c !== undefined) setCountries(c);
            if (s !== undefined) setStatus(s);
            if (p !== undefined) setPlatforms(p);
            if (m !== undefined) setMediaType(m);
          }}
        />

        <section className="flex-1 min-w-0 space-y-5">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm">
              {error}
            </div>
          )}

          {!loading && ads.length === 0 && !error && (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-slate-500">
              {t('dashboard.noData')}
            </div>
          )}

          {ads.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiCard label={t('dashboard.totalAds')} value={stats.total} />
                <KpiCard label={t('dashboard.totalAdvertisers')} value={stats.totalAdvertisers} />
                <KpiCard
                  label={t('dashboard.evergreenAds')}
                  value={stats.evergreen}
                  hint={t('dashboard.evergreenAdsHint')}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <ChartCard title={t('dashboard.platformDist')}>
                  <PlatformPie stats={stats} />
                </ChartCard>
                <ChartCard title={t('dashboard.deliveryDuration')}>
                  <DurationBar stats={stats} />
                </ChartCard>
              </div>

              <ChartCard title={t('dashboard.topAdvertisers')}>
                <TopAdvertisersBar stats={stats} />
              </ChartCard>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function KpiCard({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-5">
      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="text-3xl font-semibold text-slate-900 mt-2 tnum">{value}</div>
      {hint && <div className="text-xs text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-sm font-semibold text-slate-700">
        {title}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}
