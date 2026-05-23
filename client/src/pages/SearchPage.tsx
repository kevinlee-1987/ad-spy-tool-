import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SearchBar from '../components/SearchBar';
import { createTask } from '../api/tasks';
import { useSettings } from '../hooks/useSettings';
import FilterPanel, { type LandingFilter } from '../components/FilterPanel';
import AdCard from '../components/AdCard';
import AdvertiserGroup from '../components/AdvertiserGroup';
import PageHeader from '../components/PageHeader';
import { useAdSearch } from '../hooks/useAdSearch';
import { currentSource } from '../api/sources';
import { useI18n } from '../i18n';
import { exportAdsToCsv } from '../utils/export';
import { classifyLanding, isIndependent } from '../utils/landing';
import { groupByAdvertiser } from '../utils/grouping';
import type { AdSearchParams } from '../types/ad';

// viewSelection 值:
//   'list'        → 列表(默认)
//   'grouped'     → 按广告主分组(可折叠)
//   'adv:<key>'   → 钻进单个广告主(key = page_id 或 page_name)
type ViewSelection = string;

export default function SearchPage() {
  const { t } = useI18n();
  const [countries, setCountries] = useState<string[]>(['US']);
  const [status, setStatus] = useState<NonNullable<AdSearchParams['ad_active_status']>>('ACTIVE');
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [mediaType, setMediaType] = useState<NonNullable<AdSearchParams['media_type']>>('ALL');
  const [landingFilter, setLandingFilter] = useState<LandingFilter>('all');
  const [viewSelection, setViewSelection] = useState<ViewSelection>('list');
  const [keyword, setKeyword] = useState('');
  const { loading, error, ads, nextCursor, search, loadMore } = useAdSearch();
  const source = currentSource();
  const { hasSearchApi, hasMetapi } = useSettings();
  // SearchApi/metapi key 现已迁服务器端,从 useSettings 读;meta 仍走旧 localStorage
  const hasToken =
    source.id === 'searchapi' ? hasSearchApi :
    source.id === 'metapi' ? hasMetapi :
    source.hasToken();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  async function saveAsTask() {
    if (!keyword.trim()) return;
    if (!hasToken) {
      alert(`请先在 Settings 配 ${source.label} API Key`);
      return;
    }
    if (!confirm(`把「${keyword}」+ 当前筛选保存为任务入库?\n会用 ${source.label} 重抓 60 条 + 自动打标 + 抓 Shopify 销量。`)) return;
    setSaving(true);
    try {
      const taskSource: 'searchapi' | 'metapi' | undefined =
        source.id === 'metapi' ? 'metapi' :
        source.id === 'searchapi' ? 'searchapi' :
        undefined;
      const task = await createTask({
        keywords: [keyword.trim()],
        country: countries[0] || 'US',
        active_status: status,
        media_type: mediaType,
        per_keyword_limit: 60,
        auto_tag: true,
        auto_scrape_landing: true,
        source: taskSource,
      });
      if (confirm(`任务 ${task.id} 已加入队列,跳到任务页看进度?`)) {
        navigate('/tasks');
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  function handleSearch(kw: string) {
    setKeyword(kw);
    search({
      search_terms: kw,
      ad_reached_countries: countries,
      ad_active_status: status,
      publisher_platforms: platforms,
      media_type: mediaType,
    });
  }

  // 本地落地类型过滤
  const filteredAds = useMemo(() => {
    if (landingFilter === 'all') return ads;
    return ads.filter((ad) => {
      const t = classifyLanding(ad.link_url);
      if (landingFilter === 'independent') return isIndependent(t);
      if (landingFilter === 'amazon') return t === 'amazon';
      if (landingFilter === 'marketplace') {
        return !isIndependent(t) && t !== 'unknown' && t !== 'facebook';
      }
      return true;
    });
  }, [ads, landingFilter]);

  // 所有可用的广告主选项(按广告数降序,用于下拉框)
  const advertiserOptions = useMemo(() => groupByAdvertiser(filteredAds), [filteredAds]);

  // 选了单个广告主时,过滤出该广告主的广告
  const selectedAdvertiserKey = viewSelection.startsWith('adv:') ? viewSelection.slice(4) : null;
  const selectedAdvertiser = selectedAdvertiserKey
    ? advertiserOptions.find((g) => g.key === selectedAdvertiserKey) || null
    : null;

  const visibleAds = selectedAdvertiser ? selectedAdvertiser.ads : filteredAds;
  const groups = useMemo(
    () => (viewSelection === 'grouped' ? advertiserOptions : []),
    [viewSelection, advertiserOptions],
  );

  return (
    <div>
      <PageHeader
        title="快速试搜"
        subtitle="即时预览,不入库。看完想留就点「保存为任务」"
        metric={ads.length > 0 ? { label: t('search.totalResultsSuffix'), value: visibleAds.length } : null}
        actions={
          keyword ? (
            <button
              onClick={saveAsTask}
              disabled={saving || !hasToken}
              className="px-3 py-1.5 bg-slate-900 text-white text-sm font-medium rounded hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed"
            >
              {saving ? '提交中...' : '保存为任务入库 →'}
            </button>
          ) : null
        }
      />

      {!hasToken && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded text-sm mb-4">
          {t('search.noTokenWarn')}「{source.label}」
          {t('search.noTokenSuffix')}{' '}
          <Link to="/settings" className="font-semibold underline">
            {t('search.gotoSettings')}
          </Link>
        </div>
      )}

      <div className="mb-5">
        <SearchBar onSearch={handleSearch} loading={loading} defaultValue={keyword} />
      </div>

      <div className="flex gap-5 items-start">
        <FilterPanel
          countries={countries}
          status={status}
          platforms={platforms}
          mediaType={mediaType}
          landingFilter={landingFilter}
          onChange={({ countries: c, status: s, platforms: p, mediaType: m, landingFilter: lf }) => {
            if (c !== undefined) setCountries(c);
            if (s !== undefined) setStatus(s);
            if (p !== undefined) setPlatforms(p);
            if (m !== undefined) setMediaType(m);
            if (lf !== undefined) setLandingFilter(lf);
          }}
        />

        <section className="flex-1 min-w-0">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm mb-4">
              {error}
            </div>
          )}

          {!loading && ads.length === 0 && !error && (
            <div className="bg-white border border-slate-200 shadow-sm rounded-lg py-16 px-6 text-center">
              <div className="text-6xl mb-4 opacity-80">{keyword ? '🤷' : '🔎'}</div>
              <div className="text-lg font-semibold text-slate-700 mb-2">
                {keyword ? t('search.noResults') : t('search.startHint')}
              </div>
              {!keyword && (
                <>
                  <div className="text-sm text-slate-500 mb-5">{t('search.tryExamples')}</div>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {['cooler bag', 'yoga mat', 'dog carrier', 'sleeping bag', 'pet outing bag'].map(
                      (kw) => (
                        <button
                          key={kw}
                          onClick={() => handleSearch(kw)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-brand-100 hover:text-brand-700 text-slate-600 text-sm rounded-full font-medium transition"
                        >
                          {kw}
                        </button>
                      ),
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {ads.length > 0 && (
            <div className="mb-4 border-b border-slate-200 pb-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs text-slate-500 uppercase tracking-wider">
                {t('search.totalResults')}{' '}
                <span className="font-semibold text-slate-900 text-base normal-case tnum tracking-normal">
                  {visibleAds.length}
                </span>{' '}
                {visibleAds.length !== ads.length && (
                  <span className="text-slate-400 normal-case tracking-normal">/ {ads.length}</span>
                )}{' '}
                {t('search.totalResultsSuffix')}
                {viewSelection === 'grouped' && (
                  <span>
                    {' '}
                    · {groups.length} {t('group.advertisersCount')}
                  </span>
                )}
                {keyword && (
                  <span>
                    {' '}
                    · {t('search.keywordLabel')}
                    <span className="text-slate-700">{keyword}</span>
                    {t('search.keywordSuffix')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={viewSelection}
                  onChange={(e) => setViewSelection(e.target.value)}
                  className="px-2 py-1.5 border border-slate-300 rounded text-sm bg-white max-w-[260px]"
                  title={t('view.selectorTitle')}
                >
                  <optgroup label={t('view.modeGroup')}>
                    <option value="list">📋 {t('view.list')}</option>
                    <option value="grouped">👥 {t('view.grouped')}</option>
                  </optgroup>
                  {advertiserOptions.length > 0 && (
                    <optgroup label={t('view.advertiserGroup')}>
                      {advertiserOptions.map((g) => (
                        <option key={g.key} value={`adv:${g.key}`}>
                          👤 {g.page_name} ({g.ads.length})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <button
                  onClick={() => exportAdsToCsv(visibleAds, `search-${keyword || 'export'}.csv`)}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('common.export')}
                </button>
              </div>
            </div>
          )}

          {/* 钻进单个广告主时,显示一个汇总条 */}
          {selectedAdvertiser && (
            <div className="mb-3 bg-brand-50 border border-brand-200 text-brand-800 px-4 py-2 rounded flex items-center justify-between gap-3 flex-wrap text-sm">
              <div>
                👤 <span className="font-semibold">{selectedAdvertiser.page_name}</span>
                <span className="text-brand-600 ml-2">
                  · {selectedAdvertiser.ads.length} {t('group.adsCount')}
                </span>
              </div>
              <button
                onClick={() => setViewSelection('list')}
                className="text-xs text-brand-700 hover:underline"
              >
                ← {t('view.backToAll')}
              </button>
            </div>
          )}

          {viewSelection === 'grouped' ? (
            <div className="space-y-3">
              {groups.map((g) => (
                <AdvertiserGroup key={g.key} group={g} defaultOpen />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleAds.map((ad) => (
                <AdCard key={ad.id} ad={ad} />
              ))}
            </div>
          )}

          {nextCursor && (
            <div className="mt-6 text-center">
              <button
                onClick={loadMore}
                disabled={loading}
                className="px-6 py-2 bg-white border border-slate-300 rounded font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {loading ? t('common.loading') : t('common.loadMore')}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
