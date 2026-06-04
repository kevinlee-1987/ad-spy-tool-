import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { useDebounce } from '../hooks/useDebounce';
import { COUNTRIES } from '../utils/countries';
import {
  listAds,
  listPresets,
  createPreset,
  deletePreset,
  getFacets,
  deleteAdsBulk,
  exportAdsMarkdown,
  type LibraryAd,
  type LibraryQuery,
  type Preset,
  type Facets,
} from '../api/library';
import LibraryCard, { libraryAdToAd } from '../components/LibraryCard';
import BulkAnalyzeModal from '../components/BulkAnalyzeModal';
import AbCompareModal from '../components/AbCompareModal';
import { useFavorites } from '../hooks/useFavorites';
import { exportAdsToCsv } from '../utils/export';

const PAGE_SIZE = 60;

const CREATIVE_TYPES = ['image', 'video', 'carousel', 'ugc', 'demo', 'lifestyle', 'unknown'];
const PRICE_RANGES: { v: string; label: string }[] = [
  { v: 'low', label: '低 (<$30)' },
  { v: 'mid', label: '中 ($30-100)' },
  { v: 'high', label: '高 (>$100)' },
  { v: 'unknown', label: '未知' },
];

const SORT_OPTIONS: { v: string; label: string }[] = [
  { v: 'heat:desc', label: '🔥 热度 ↓' },
  { v: 'updated_at:desc', label: '最近抓取' },
  { v: 'total_active_seconds:desc', label: '投放时长 ↓' },
  { v: 'total_active_seconds:asc', label: '投放时长 ↑' },
  { v: 'delivery_start_time:desc', label: '上线时间 ↓' },
];

interface QueryState {
  category: string[];
  creative_type: string[];
  price_range: string[];
  platform: string[];
  is_active: boolean | null;
  is_video: boolean | null;
  has_tags: boolean | null;
  country: string;
  keyword: string;
  q: string;
  sort_by: string;
}

const EMPTY_STATE: QueryState = {
  category: [],
  creative_type: [],
  price_range: [],
  platform: [],
  is_active: null,
  is_video: null,
  has_tags: null,
  country: '',
  keyword: '',
  q: '',
  sort_by: 'updated_at:desc',
};

type ViewMode = 'list' | 'grouped';

export default function LibraryPage() {
  const [searchParams] = useSearchParams();
  const initialKeyword = searchParams.get('keyword') || '';
  const [state, setState] = useState<QueryState>({ ...EMPTY_STATE, keyword: initialKeyword });
  const [extraCond, setExtraCond] = useState<Record<string, unknown>>({}); // 预设里独有的高级字段
  const [ads, setAds] = useState<LibraryAd[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>('grouped');

  const [facets, setFacets] = useState<Facets | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showBulkAnalyze, setShowBulkAnalyze] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const { isFavorite, toggle: toggleFav } = useFavorites();

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function selectAllInView() {
    setSelected(new Set(ads.map((a) => a.ad_id)));
  }
  function clearSelection() {
    setSelected(new Set());
  }
  async function bulkDelete() {
    if (selected.size === 0) return;
    if (!confirm(`确定删除选中的 ${selected.size} 条广告?会同步删 ad_tags。`)) return;
    try {
      const ids = Array.from(selected);
      const r = await deleteAdsBulk(ids);
      setAds((prev) => prev.filter((a) => !selected.has(a.ad_id)));
      setTotal((prev) => prev - r.ads_deleted);
      clearSelection();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }
  function bulkFavorite(turnOn: boolean) {
    for (const ad of ads) {
      if (!selected.has(ad.ad_id)) continue;
      const isFav = isFavorite(ad.ad_id);
      if (turnOn && !isFav) toggleFav(libraryAdToAd(ad));
      if (!turnOn && isFav) toggleFav(libraryAdToAd(ad));
    }
  }
  function bulkExport() {
    const ad_list = ads.filter((a) => selected.has(a.ad_id)).map((a) => libraryAdToAd(a));
    if (ad_list.length === 0) return;
    exportAdsToCsv(ad_list, `library-selected-${ad_list.length}.csv`);
  }
  async function bulkExportMarkdown() {
    if (selected.size === 0) return;
    try {
      await exportAdsMarkdown(Array.from(selected));
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  const query = useMemo<LibraryQuery>(() => {
    const q: LibraryQuery = { sort_by: state.sort_by, offset: 0, limit: PAGE_SIZE };
    if (state.category.length) q.category = state.category;
    if (state.creative_type.length) q.creative_type = state.creative_type;
    if (state.price_range.length) q.price_range = state.price_range;
    if (state.platform.length) q.platform = state.platform;
    if (state.is_active !== null) q.is_active = state.is_active;
    if (state.is_video !== null) q.is_video = state.is_video;
    if (state.has_tags !== null) q.has_tags = state.has_tags;
    if (state.country) q.country = state.country;
    if (state.keyword) q.keyword = state.keyword;
    if (state.q) q.q = state.q;
    // 合并预设独有字段(tas_gte / stopped_within_days / has_landing_url 等)
    return { ...q, ...extraCond };
  }, [state, extraCond]);

  // debounce 整个 query:热度滑块拖动 / 文本搜索等连续变化合并成一次请求
  const debouncedQuery = useDebounce(query, 250);

  const fetchAds = useCallback(
    async (nextOffset = 0, append = false) => {
      setLoading(true);
      setError(null);
      try {
        const data = await listAds({ ...debouncedQuery, offset: nextOffset, limit: PAGE_SIZE });
        setTotal(data.total);
        setOffset(nextOffset);
        setAds((prev) => (append ? [...prev, ...data.data] : data.data));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    },
    [debouncedQuery],
  );

  useEffect(() => {
    fetchAds(0, false);
  }, [fetchAds]);

  useEffect(() => {
    (async () => {
      try {
        const [f, p] = await Promise.all([getFacets(), listPresets()]);
        setFacets(f);
        setPresets(p);
      } catch (e) {
        console.error(e);
      }
    })();
  }, []);

  function applyPreset(preset: Preset) {
    const c = preset.conditions as Record<string, unknown>;
    setActivePresetId(preset.id);
    const next = { ...EMPTY_STATE };
    const extra: Record<string, unknown> = {};

    if (Array.isArray(c.category)) next.category = c.category.map(String);
    if (Array.isArray(c.creative_type)) next.creative_type = c.creative_type.map(String);
    if (Array.isArray(c.price_range)) next.price_range = c.price_range.map(String);
    if (Array.isArray(c.platform)) next.platform = c.platform.map(String);
    if (typeof c.is_active === 'boolean') next.is_active = c.is_active;
    if (typeof c.is_video === 'boolean') next.is_video = c.is_video;
    if (typeof c.has_tags === 'boolean') next.has_tags = c.has_tags;
    if (typeof c.country === 'string') next.country = c.country;
    if (typeof c.keyword === 'string') next.keyword = c.keyword;

    if (typeof c.total_active_seconds_gte === 'number') extra.tas_gte = c.total_active_seconds_gte;
    if (typeof c.total_active_seconds_lte === 'number') extra.tas_lte = c.total_active_seconds_lte;
    if (typeof c.stopped_within_days_gte === 'number') extra.stopped_within_days = c.stopped_within_days_gte;
    if (c.has_landing_url === true) extra.has_landing_url = true;
    if (typeof c.heat_gte === 'number') extra.heat_gte = c.heat_gte;
    if (Array.isArray(c.heat_level)) extra.heat_level = c.heat_level;

    if (preset.sort_by) next.sort_by = preset.sort_by;
    setState(next);
    setExtraCond(extra);
  }

  function clearAll() {
    setActivePresetId(null);
    setState(EMPTY_STATE);
    setExtraCond({});
  }

  async function saveCurrentAsPreset() {
    const name = prompt('预设名称?');
    if (!name) return;
    const conditions: Record<string, unknown> = { ...extraCond };
    if (state.category.length) conditions.category = state.category;
    if (state.creative_type.length) conditions.creative_type = state.creative_type;
    if (state.price_range.length) conditions.price_range = state.price_range;
    if (state.platform.length) conditions.platform = state.platform;
    if (state.is_active !== null) conditions.is_active = state.is_active;
    if (state.is_video !== null) conditions.is_video = state.is_video;
    if (state.has_tags !== null) conditions.has_tags = state.has_tags;
    if (state.country) conditions.country = state.country;
    if (state.keyword) conditions.keyword = state.keyword;
    try {
      await createPreset(name, conditions, state.sort_by);
      const p = await listPresets();
      setPresets(p);
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleDeletePreset(id: string) {
    if (!confirm('删除预设?')) return;
    try {
      await deletePreset(id);
      setPresets(await listPresets());
      if (activePresetId === id) clearAll();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  function toggleArr(key: 'category' | 'creative_type' | 'price_range' | 'platform', val: string) {
    setState((s) => {
      const arr = s[key];
      const next = arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val];
      return { ...s, [key]: next };
    });
    setActivePresetId(null);
  }

  const taggedCount = useMemo(() => ads.filter((a) => a.tag).length, [ads]);

  return (
    <div>
      <PageHeader
        title="素材库"
        subtitle="所有已抓取广告 · 按 LLM 打标维度 + 数据规则筛选"
        metric={{ label: 'TOTAL', value: total }}
        actions={
          <button
            onClick={saveCurrentAsPreset}
            className="px-3 py-1.5 bg-white border border-slate-300 rounded text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            保存当前筛选为预设
          </button>
        }
      />

      {state.keyword && (
        <div className="mb-3 px-3 py-2 bg-blue-50 border border-blue-200 rounded flex items-center gap-3 text-sm">
          <span>已按关键词筛选:</span>
          <span className="px-2 py-0.5 bg-blue-600 text-white rounded text-xs font-medium">{state.keyword}</span>
          <button
            onClick={() => setState((s) => ({ ...s, keyword: '' }))}
            className="text-xs text-blue-700 underline hover:text-blue-900"
          >
            清除
          </button>
        </div>
      )}

      {/* 预设按钮条 */}
      <div className="mb-4 flex items-center gap-2 flex-wrap">
        <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mr-1">预设</span>
        {presets.map((p) => (
          <button
            key={p.id}
            onClick={() => applyPreset(p)}
            className={`group relative px-3 py-1.5 rounded text-sm font-medium border transition ${
              activePresetId === p.id
                ? 'bg-slate-900 text-white border-slate-900'
                : p.is_builtin
                  ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {p.name}
            {!p.is_builtin && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeletePreset(p.id);
                }}
                className="ml-2 text-slate-400 group-hover:text-red-500"
                role="button"
              >
                ×
              </span>
            )}
          </button>
        ))}
        {(activePresetId || hasActiveFilters(state, extraCond)) && (
          <button onClick={clearAll} className="ml-2 text-xs text-slate-500 underline hover:text-slate-900">
            清除全部筛选
          </button>
        )}
      </div>

      <div className="flex gap-5">
        {/* 左侧筛选 */}
        <aside className="w-60 flex-shrink-0">
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              筛选
            </div>
            <div className="p-4 space-y-5">
              <div>
                <Label>关键词搜索</Label>
                <input
                  type="text"
                  value={state.q}
                  onChange={(e) => setState((s) => ({ ...s, q: e.target.value }))}
                  placeholder="搜索 page name / 文案"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
                />
              </div>

              <div>
                <Label>🔥 热度阈值</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Number(extraCond.heat_gte) || 0}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setExtraCond((c) => {
                        const next = { ...c };
                        if (v > 0) next.heat_gte = v;
                        else delete next.heat_gte;
                        return next;
                      });
                      setActivePresetId(null);
                    }}
                    className="flex-1 accent-rose-600"
                  />
                  <span className="tnum text-xs text-slate-700 w-8">
                    {Number(extraCond.heat_gte) || 0}
                  </span>
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  ≥ 60 爆款 / ≥ 30 温热 / 0 全部
                </div>
              </div>

              <div>
                <Label>排序</Label>
                <select
                  value={state.sort_by}
                  onChange={(e) => setState((s) => ({ ...s, sort_by: e.target.value }))}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.v} value={o.v}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>状态</Label>
                <Radio
                  value={state.is_active}
                  onChange={(v) => setState((s) => ({ ...s, is_active: v }))}
                  options={[
                    { label: '全部', value: null },
                    { label: '活跃', value: true },
                    { label: '已停', value: false },
                  ]}
                />
              </div>

              <div>
                <Label>是否视频</Label>
                <Radio
                  value={state.is_video}
                  onChange={(v) => setState((s) => ({ ...s, is_video: v }))}
                  options={[
                    { label: '全部', value: null },
                    { label: '视频', value: true },
                    { label: '图片', value: false },
                  ]}
                />
              </div>

              <div>
                <Label>是否已打标</Label>
                <Radio
                  value={state.has_tags}
                  onChange={(v) => setState((s) => ({ ...s, has_tags: v }))}
                  options={[
                    { label: '全部', value: null },
                    { label: '已打标', value: true },
                    { label: '未打标', value: false },
                  ]}
                />
              </div>

              <div>
                <Label>国家</Label>
                <select
                  value={state.country}
                  onChange={(e) => setState((s) => ({ ...s, country: e.target.value }))}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm"
                >
                  <option value="">全部</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.cn}
                    </option>
                  ))}
                </select>
              </div>

              <FacetGroup
                label="品类"
                items={facets?.categories || []}
                selected={state.category}
                onToggle={(v) => toggleArr('category', v)}
              />
              <FacetGroup
                label="创意类型"
                items={(facets?.creative_types || []).length
                  ? facets!.creative_types
                  : CREATIVE_TYPES.map((v) => ({ v, n: 0 }))}
                selected={state.creative_type}
                onToggle={(v) => toggleArr('creative_type', v)}
              />
              <FacetGroup
                label="价格段"
                items={PRICE_RANGES.map((p) => ({ v: p.v, n: facets?.price_ranges.find((x) => x.v === p.v)?.n || 0, label: p.label }))}
                selected={state.price_range}
                onToggle={(v) => toggleArr('price_range', v)}
              />
              <FacetGroup
                label="落地页平台"
                items={facets?.platforms || []}
                selected={state.platform}
                onToggle={(v) => toggleArr('platform', v)}
              />
            </div>
          </div>
        </aside>

        {/* 右侧广告网格 */}
        <main className="flex-1 min-w-0">
          {error && (
            <div className="mb-3 px-3 py-2 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">
              {error}
            </div>
          )}
          {selected.size > 0 && (
            <div className="sticky top-0 z-20 mb-3 px-3 py-2 bg-blue-600 text-white rounded shadow flex items-center gap-2 text-sm">
              <span className="font-medium">已选 {selected.size} 条</span>
              <button onClick={selectAllInView} className="text-xs underline opacity-90 hover:opacity-100">
                全选本页({ads.length})
              </button>
              <button onClick={clearSelection} className="text-xs underline opacity-90 hover:opacity-100">
                清空
              </button>
              <div className="ml-auto flex items-center gap-2">
                <button onClick={() => bulkFavorite(true)} className="px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded text-xs">★ 收藏</button>
                <button onClick={() => bulkFavorite(false)} className="px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded text-xs">取消收藏</button>
                <button onClick={() => setShowBulkAnalyze(true)} className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 rounded text-xs font-medium">🧠 批量分析</button>
                {selected.size === 2 && (
                  <button onClick={() => setShowCompare(true)} className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 rounded text-xs font-medium">⚖️ AB 对比</button>
                )}
                <button onClick={bulkExport} className="px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded text-xs">CSV</button>
                <button onClick={bulkExportMarkdown} className="px-2.5 py-1 bg-white/15 hover:bg-white/25 rounded text-xs">📄 报告 MD</button>
                <button onClick={bulkDelete} className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 rounded text-xs font-medium">删除</button>
              </div>
            </div>
          )}
          <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
            <span>
              共 <span className="tnum font-semibold text-slate-700">{total}</span> 条 · 已打标{' '}
              <span className="tnum font-semibold text-slate-700">{taggedCount}</span>/{ads.length}
            </span>
            <div className="flex items-center gap-2">
              {loading && <span>加载中...</span>}
              <div className="inline-flex border border-slate-300 rounded overflow-hidden">
                <button
                  onClick={() => setView('list')}
                  className={`px-2.5 py-1 text-xs ${view === 'list' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  列表
                </button>
                <button
                  onClick={() => setView('grouped')}
                  className={`px-2.5 py-1 text-xs border-l border-slate-300 ${view === 'grouped' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  按店分组
                </button>
              </div>
            </div>
          </div>
          {ads.length === 0 && !loading ? (
            hasActiveFilters(state, extraCond) ? (
              <div className="bg-white border border-slate-200 rounded-md p-10 text-center text-sm text-slate-500">
                没有符合当前条件的广告。
              </div>
            ) : (
              <OnboardingEmpty />
            )
          ) : view === 'list' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {ads.map((ad) => (
                <LibraryCard
                  key={ad.ad_id}
                  ad={ad}
                  selected={selected.has(ad.ad_id)}
                  onToggleSelect={toggleSelect}
                />
              ))}
            </div>
          ) : (
            <GroupedView ads={ads} selected={selected} onToggleSelect={toggleSelect} />
          )}

          {showBulkAnalyze && (
            <BulkAnalyzeModal
              ads={ads.filter((a) => selected.has(a.ad_id)).map((a) => ({ ad_id: a.ad_id, page_name: a.page_name }))}
              onClose={() => setShowBulkAnalyze(false)}
            />
          )}
          {showCompare && (
            <AbCompareModal
              ads={ads.filter((a) => selected.has(a.ad_id))}
              onClose={() => setShowCompare(false)}
            />
          )}

          {offset + ads.length < total && (
            <div className="mt-4 text-center">
              <button
                onClick={() => fetchAds(offset + PAGE_SIZE, true)}
                disabled={loading}
                className="px-4 py-2 bg-white border border-slate-300 rounded text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                加载更多 ({total - offset - ads.length})
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function GroupedView({
  ads,
  selected,
  onToggleSelect,
}: {
  ads: LibraryAd[];
  selected: Set<string>;
  onToggleSelect: (id: string) => void;
}) {
  // 按 page_id 分组(没 page_id 的当独立组)
  const groups = useMemo(() => {
    const map = new Map<string, { page_id: string; page_name: string; ads: LibraryAd[] }>();
    for (const ad of ads) {
      const key = ad.page_id || `__no_page_${ad.ad_id}`;
      const cur = map.get(key);
      if (cur) cur.ads.push(ad);
      else map.set(key, { page_id: key, page_name: ad.page_name || '(unknown)', ads: [ad] });
    }
    const arr = Array.from(map.values());
    // 按组内最高热度排序
    arr.sort((a, b) => maxHeat(b.ads) - maxHeat(a.ads));
    return arr;
  }, [ads]);

  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <PageGroup key={g.page_id} group={g} selected={selected} onToggleSelect={onToggleSelect} />
      ))}
    </div>
  );
}

function maxHeat(ads: LibraryAd[]): number {
  let m = 0;
  for (const a of ads) {
    if (a.heat && a.heat.score > m) m = a.heat.score;
  }
  return m;
}

function PageGroup({
  group,
  selected,
  onToggleSelect,
}: {
  group: { page_id: string; page_name: string; ads: LibraryAd[] };
  selected: Set<string>;
  onToggleSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ads = group.ads;
  const first = ads[0];
  const landing = first.landing;
  const maxScore = maxHeat(ads);
  const activeCount = ads.filter((a) => a.is_active).length;
  const videoCount = ads.filter((a) => a.is_video).length;
  const uniqueProducts = new Set(
    ads.map((a) => {
      if (!a.link_url) return null;
      try { return new URL(a.link_url).pathname.match(/\/products\/([^/?#.]+)/)?.[1] || null; } catch { return null; }
    }).filter(Boolean),
  ).size;

  const heatClass =
    maxScore >= 75 ? 'border-red-300' :
    maxScore >= 55 ? 'border-orange-200' :
    maxScore >= 30 ? 'border-amber-200' : 'border-slate-200';

  return (
    <div className={`bg-white border-2 rounded-md overflow-hidden ${heatClass}`}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-4 py-3 flex items-center gap-4 hover:bg-slate-50 transition text-left"
      >
        {/* heat score chip */}
        <div className={`px-2.5 py-1 rounded font-bold text-sm tnum ${
          maxScore >= 75 ? 'bg-red-100 text-red-700' :
          maxScore >= 55 ? 'bg-orange-100 text-orange-700' :
          maxScore >= 30 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'
        }`}>
          🔥 {maxScore}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 truncate">{group.page_name}</span>
            {landing?.platform === 'shopify' && (
              <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-800 rounded">Shopify</span>
            )}
            {landing?.platform && landing.platform !== 'shopify' && (
              <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">{landing.platform}</span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-3 flex-wrap">
            <span><span className="tnum font-medium text-slate-700">{ads.length}</span> 条广告</span>
            <span><span className="tnum text-emerald-700">{activeCount}</span> active</span>
            <span><span className="tnum">{videoCount}</span> video</span>
            <span><span className="tnum">{uniqueProducts}</span> 不同产品</span>
            {landing?.platform === 'shopify' && landing.product_count != null && (
              <span><span className="tnum">{landing.product_count}</span> SKU · 新品 {landing.new_30d}/30d</span>
            )}
          </div>
        </div>
        <span className="text-slate-400 text-xs flex-shrink-0">{open ? '▲ 收起' : '▼ 展开'}</span>
      </button>
      {open && (
        <div className="border-t border-slate-100 p-3 bg-slate-50">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {ads.map((ad) => (
              <LibraryCard
                key={ad.ad_id}
                ad={ad}
                selected={selected.has(ad.ad_id)}
                onToggleSelect={onToggleSelect}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function OnboardingEmpty() {
  return (
    <div className="bg-white border border-slate-200 rounded-md p-8">
      <div className="text-center mb-6">
        <div className="text-3xl mb-2">👋</div>
        <h3 className="text-lg font-semibold text-slate-900">欢迎使用</h3>
        <p className="text-sm text-slate-500 mt-1">3 步开始你的第一次广告情报抓取</p>
      </div>
      <ol className="space-y-3 max-w-md mx-auto">
        <li className="flex gap-3">
          <span className="flex-shrink-0 w-7 h-7 bg-slate-900 text-white rounded-full flex items-center justify-center text-xs font-bold">1</span>
          <div>
            <div className="text-sm font-medium text-slate-800">配置 API Keys</div>
            <div className="text-xs text-slate-500 mt-0.5">
              去 <a href="/settings" className="text-blue-600 hover:underline">Settings</a> 配 SearchApi.io(抓广告)+ 任一 LLM(打标)。<br />
              推荐 DeepSeek,国内直连便宜 5 倍。
            </div>
          </div>
        </li>
        <li className="flex gap-3">
          <span className="flex-shrink-0 w-7 h-7 bg-slate-900 text-white rounded-full flex items-center justify-center text-xs font-bold">2</span>
          <div>
            <div className="text-sm font-medium text-slate-800">跑首个批量任务</div>
            <div className="text-xs text-slate-500 mt-0.5">
              去 <a href="/tasks" className="text-blue-600 hover:underline">批量任务</a> 输 2-3 个关键词(如 <code>dog carrier</code>),勾选自动打标 + 抓 Shopify。
            </div>
          </div>
        </li>
        <li className="flex gap-3">
          <span className="flex-shrink-0 w-7 h-7 bg-slate-900 text-white rounded-full flex items-center justify-center text-xs font-bold">3</span>
          <div>
            <div className="text-sm font-medium text-slate-800">回这里看素材库</div>
            <div className="text-xs text-slate-500 mt-0.5">
              按热度排序,点🧠看深度分析。<br />
              去 <a href="/keywords" className="text-blue-600 hover:underline">关键词分析</a> 让 LLM 建议下一批长尾词。
            </div>
          </div>
        </li>
      </ol>
    </div>
  );
}

function hasActiveFilters(s: QueryState, extra: Record<string, unknown>): boolean {
  return (
    s.category.length > 0 ||
    s.creative_type.length > 0 ||
    s.price_range.length > 0 ||
    s.platform.length > 0 ||
    s.is_active !== null ||
    s.is_video !== null ||
    s.has_tags !== null ||
    !!s.country ||
    !!s.keyword ||
    !!s.q ||
    Object.keys(extra).length > 0
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
      {children}
    </div>
  );
}

function Radio<T extends boolean | null>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { label: string; value: T }[];
}) {
  return (
    <div className="flex gap-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          className={`flex-1 px-2 py-1 text-xs rounded border transition ${
            value === o.value
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function FacetGroup({
  label,
  items,
  selected,
  onToggle,
}: {
  label: string;
  items: { v: string; n: number; label?: string }[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="space-y-1 max-h-44 overflow-auto">
        {items.length === 0 && <div className="text-xs text-slate-400">(暂无)</div>}
        {items.map((it) => (
          <label key={it.v} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={selected.includes(it.v)}
              onChange={() => onToggle(it.v)}
              className="accent-slate-900"
            />
            <span className="flex-1 truncate">{it.label || it.v}</span>
            <span className="text-slate-400 tnum">{it.n}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

