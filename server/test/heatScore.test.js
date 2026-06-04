import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clamp01, levelOf, computeHeat, buildPageStats } from '../heatScore.js';

test('clamp01 夹到 [0,1]', () => {
  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(2), 1);
  assert.equal(clamp01(0.5), 0.5);
});

test('levelOf 分档边界', () => {
  assert.equal(levelOf(75), 'burning');
  assert.equal(levelOf(74), 'hot');
  assert.equal(levelOf(55), 'hot');
  assert.equal(levelOf(54), 'warm');
  assert.equal(levelOf(30), 'warm');
  assert.equal(levelOf(29), 'cold');
});

test('computeHeat: 无任何数据 → 0 分 / cold / page-only', () => {
  const r = computeHeat({ ad: {}, landing: null, pageStat: null });
  assert.equal(r.score, 0);
  assert.equal(r.level, 'cold');
  assert.equal(r.source, 'page-only');
});

test('computeHeat: 单条 ad 信号累加 (video+cta+dpa+utm=25)', () => {
  const r = computeHeat({
    ad: { is_video: 1, cta_type: 'SHOP_NOW', display_format: 'DPA', link_url: 'https://x.com/?a=1&b=2&c=3&d=4&e=5' },
    landing: null,
    pageStat: null,
  });
  // S14 video=8, S12 cta=8, S11 dpa=5, S13 utm(5 参数)=4
  assert.equal(r.score, 25);
});

test('computeHeat: page 级信号 (count+days+creatives+recall+基线集中度=29)', () => {
  const r = computeHeat({
    ad: {},
    landing: null,
    pageStat: { ad_count: 10, max_days: 90, distinct_creatives: 6, keyword_recall: 3, product_handle_counts: new Map() },
  });
  // S6=8 S7=8 S8=6 S9=6;S10 即使无 product handle 也按 (0||1) 给基线 0.2*7=1.4 → 合计 29.4 → round 29
  assert.equal(r.score, 29);
});

test('computeHeat: shopify landing 触发 full 来源 (A 组=32)', () => {
  const r = computeHeat({
    ad: {},
    landing: { platform: 'shopify', product_count: 100, new_30d: 30, oos_rate: 0.10, price_min: 10, price_max: 25, price_median: 20 },
    pageStat: null,
  });
  // S1=10 S2=7 S3=10 S4=5 S5=0(ad 无 delivery_start_time)
  assert.equal(r.source, 'full');
  assert.equal(r.score, 32);
});

test('buildPageStats: 聚合 ad_count / distinct_creatives / keyword_recall / 同品计数', () => {
  const rows = [
    { page_id: 'p1', total_active_seconds: 86400 * 10, image_url: 'a.jpg', keyword: 'k1', _product_handle: 'h1' },
    { page_id: 'p1', total_active_seconds: 86400 * 30, video_url: 'b.mp4', keyword: 'k2', _product_handle: 'h1' },
    { page_id: 'p1', total_active_seconds: 86400 * 5, image_url: 'a.jpg', keyword: 'k1', _product_handle: 'h2' },
    { page_id: 'p2', total_active_seconds: 86400, image_url: 'c.jpg', keyword: 'k9' },
    { total_active_seconds: 100, image_url: 'x.jpg' }, // 无 page_id 应被忽略
  ];
  const stats = buildPageStats(rows);
  const p1 = stats.get('p1');
  assert.equal(p1.ad_count, 3);
  assert.equal(p1.max_days, 30);
  assert.equal(p1.distinct_creatives, 2);  // a.jpg + b.mp4 (a.jpg 去重)
  assert.equal(p1.keyword_recall, 2);      // k1 + k2
  assert.equal(p1.product_handle_counts.get('h1'), 2);
  assert.equal(p1.product_handle_counts.get('h2'), 1);
  assert.equal(stats.get('p2').ad_count, 1);
  assert.equal(stats.size, 2); // 无 page_id 的行不建组
});
