// 素材库查询编译:把 conditions 对象 → SQL WHERE 子句 + 参数,以及排序子句。
// 纯函数(不碰 db / req),从 routes/library.js 抽出,便于单测。

// 把 conditions 对象编译成 WHERE 子句数组 + 参数。userId 必传(多租户隔离)。
export function compileConditions(c = {}, userId) {
  const where = [];
  const args = [];

  // 用户隔离
  if (userId) {
    where.push('a.user_id = ?');
    args.push(userId);
  }

  if (typeof c.is_active === 'boolean') {
    where.push('a.is_active = ?');
    args.push(c.is_active ? 1 : 0);
  }
  if (typeof c.is_video === 'boolean') {
    where.push('a.is_video = ?');
    args.push(c.is_video ? 1 : 0);
  }
  if (typeof c.total_active_seconds_gte === 'number') {
    where.push('COALESCE(a.total_active_seconds, 0) >= ?');
    args.push(c.total_active_seconds_gte);
  }
  if (typeof c.total_active_seconds_lte === 'number') {
    where.push('COALESCE(a.total_active_seconds, 0) <= ?');
    args.push(c.total_active_seconds_lte);
  }
  // 如果广告已停,要求 stop_time >= now - N 天;is_active=1 的不受此约束
  if (typeof c.stopped_within_days_gte === 'number') {
    const cutoff = new Date(Date.now() - c.stopped_within_days_gte * 86400_000).toISOString().slice(0, 10);
    where.push('(a.is_active = 1 OR a.delivery_stop_time IS NULL OR a.delivery_stop_time >= ?)');
    args.push(cutoff);
  }
  if (c.has_landing_url) {
    where.push("a.link_url IS NOT NULL AND a.link_url <> ''");
  }
  if (c.country) {
    where.push("a.countries LIKE ?");
    args.push(`%"${c.country}"%`);
  }
  if (c.keyword) {
    where.push('a.keyword = ?');
    args.push(c.keyword);
  }
  if (c.task_id) {
    where.push('a.task_id = ?');
    args.push(c.task_id);
  }
  if (c.q) {
    where.push('(a.page_name LIKE ? OR a.body_text LIKE ?)');
    args.push(`%${c.q}%`, `%${c.q}%`);
  }
  if (Array.isArray(c.category) && c.category.length > 0) {
    where.push(`t.category IN (${c.category.map(() => '?').join(',')})`);
    args.push(...c.category.map(String));
  }
  if (Array.isArray(c.creative_type) && c.creative_type.length > 0) {
    where.push(`t.creative_type IN (${c.creative_type.map(() => '?').join(',')})`);
    args.push(...c.creative_type.map(String));
  }
  if (Array.isArray(c.price_range) && c.price_range.length > 0) {
    where.push(`t.price_range IN (${c.price_range.map(() => '?').join(',')})`);
    args.push(...c.price_range.map(String));
  }
  if (c.has_tags === true) where.push('t.ad_id IS NOT NULL');
  if (c.has_tags === false) where.push('t.ad_id IS NULL');
  if (Array.isArray(c.ad_ids) && c.ad_ids.length > 0) {
    where.push(`a.ad_id IN (${c.ad_ids.map(() => '?').join(',')})`);
    args.push(...c.ad_ids.map(String));
  }

  // 注:platform 等 landing 筛选不在 SQL 里做(没冗余 domain 列),
  // 由 routes 层在内存里 post-filter。详情在 listAds handler。
  return { where, args };
}

export const ALLOWED_SORT = new Set(['total_active_seconds', 'updated_at', 'created_at', 'delivery_start_time', 'heat_score']);

export function compileSort(sortBy) {
  if (!sortBy) return 'a.updated_at DESC';
  const [field, dir] = String(sortBy).split(':');
  const f = ALLOWED_SORT.has(field) ? field : 'updated_at';
  const d = String(dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return `a.${f} ${d} NULLS LAST`;
}
