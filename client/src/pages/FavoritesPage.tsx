import { useEffect, useMemo, useState } from 'react';
import PageHeader from '../components/PageHeader';
import LibraryCard from '../components/LibraryCard';
import { useFavorites } from '../hooks/useFavorites';
import { useDebounce } from '../hooks/useDebounce';
import { useI18n } from '../i18n';
import { listAds, type LibraryAd } from '../api/library';

const SORT_OPTIONS = [
  { v: 'heat:desc', label: '🔥 热度 ↓' },
  { v: 'updated_at:desc', label: '最近收藏' },
  { v: 'total_active_seconds:desc', label: '投放时长 ↓' },
];

const LEVEL_FILTERS: { v: string; label: string }[] = [
  { v: '', label: '全部' },
  { v: 'burning', label: '🔥 BURNING' },
  { v: 'hot', label: '🔥 HOT' },
  { v: 'warm', label: 'WARM' },
  { v: 'cold', label: 'COLD' },
];

export default function FavoritesPage() {
  const { t } = useI18n();
  const { favorites, clearAll } = useFavorites();
  const favIds = useMemo(() => favorites.map((a) => a.id), [favorites]);

  const [ads, setAds] = useState<LibraryAd[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [sortBy, setSortBy] = useState('heat:desc');
  const [level, setLevel] = useState('');

  useEffect(() => {
    if (favIds.length === 0) {
      setAds([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    listAds({
      ad_ids: favIds,
      sort_by: sortBy,
      ...(level ? { heat_level: [level] } : {}),
      ...(dq ? { q: dq } : {}),
      limit: 200,
    })
      .then((r) => {
        if (!cancelled) setAds(r.data);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [favIds, sortBy, level, dq]);

  // 库里查不到的(可能是从老 SearchPage 收藏、不在 ads 表里):提示用户
  const missing = favIds.length - ads.length;

  function handleClear() {
    if (confirm(t('favorites.removeAllConfirm'))) clearAll();
  }

  return (
    <div>
      <PageHeader
        title={t('favorites.title')}
        subtitle={t('favorites.subtitle')}
        metric={favorites.length > 0 ? { label: t('favorites.totalFavorites'), value: favorites.length } : null}
        actions={
          favorites.length > 0 ? (
            <button
              onClick={handleClear}
              className="px-3 py-1.5 bg-white border border-red-300 text-red-600 rounded text-sm font-medium hover:bg-red-50"
            >
              {t('favorites.removeAll')}
            </button>
          ) : null
        }
      />

      {favorites.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-slate-500">
          {t('favorites.empty')}
        </div>
      ) : (
        <>
          <div className="mb-4 bg-white border border-slate-200 rounded-md p-3 flex items-center gap-3 flex-wrap">
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索 page name / 文案"
              className="flex-1 min-w-[180px] px-2 py-1.5 border border-slate-300 rounded text-sm"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2 py-1.5 border border-slate-300 rounded text-sm"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              {LEVEL_FILTERS.map((f) => (
                <button
                  key={f.v}
                  onClick={() => setLevel(f.v)}
                  className={`px-2.5 py-1 text-xs rounded border transition ${
                    level === f.v
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="mb-3 px-3 py-2 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">
              {error}
            </div>
          )}
          {missing > 0 && (
            <div className="mb-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
              {missing} 条收藏不在素材库里(可能是从「关键词搜索」页收藏的旧广告),不显示标签/销量数据。
            </div>
          )}
          <div className="mb-3 text-xs text-slate-500 flex items-center justify-between">
            <span>
              共 <span className="tnum font-semibold text-slate-700">{ads.length}</span> /{' '}
              {favorites.length} 条
            </span>
            {loading && <span>加载中...</span>}
          </div>

          {ads.length === 0 && !loading ? (
            <div className="bg-white border border-slate-200 rounded-md p-10 text-center text-sm text-slate-500">
              没有符合当前筛选条件的收藏。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {ads.map((ad) => (
                <LibraryCard key={ad.ad_id} ad={ad} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
