import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileConditions, compileSort } from '../services/libraryQuery.js';

test('compileConditions: userId 永远是第一个隔离条件', () => {
  const { where, args } = compileConditions({}, 'u1');
  assert.deepEqual(where, ['a.user_id = ?']);
  assert.deepEqual(args, ['u1']);
});

test('compileConditions: 布尔 is_active / is_video 转 1/0', () => {
  const { where, args } = compileConditions({ is_active: true, is_video: false }, 'u1');
  assert.ok(where.includes('a.is_active = ?'));
  assert.ok(where.includes('a.is_video = ?'));
  assert.deepEqual(args, ['u1', 1, 0]);
});

test('compileConditions: q 同时 LIKE page_name 与 body_text', () => {
  const { where, args } = compileConditions({ q: 'shoe' }, 'u1');
  assert.ok(where.includes('(a.page_name LIKE ? OR a.body_text LIKE ?)'));
  assert.deepEqual(args, ['u1', '%shoe%', '%shoe%']);
});

test('compileConditions: 数组 category 生成等量占位符', () => {
  const { where, args } = compileConditions({ category: ['A', 'B', 'C'] }, 'u1');
  assert.ok(where.includes('t.category IN (?,?,?)'));
  assert.deepEqual(args, ['u1', 'A', 'B', 'C']);
});

test('compileConditions: has_tags 布尔走 IS [NOT] NULL,不加参数', () => {
  assert.ok(compileConditions({ has_tags: true }, 'u1').where.includes('t.ad_id IS NOT NULL'));
  assert.ok(compileConditions({ has_tags: false }, 'u1').where.includes('t.ad_id IS NULL'));
  assert.deepEqual(compileConditions({ has_tags: true }, 'u1').args, ['u1']);
});

test('compileConditions: country LIKE 用 JSON 引号包裹防子串误命中', () => {
  const { where, args } = compileConditions({ country: 'US' }, 'u1');
  assert.ok(where.includes('a.countries LIKE ?'));
  assert.deepEqual(args, ['u1', '%"US"%']);
});

test('compileSort: 空值默认 updated_at DESC', () => {
  assert.equal(compileSort(''), 'a.updated_at DESC');
  assert.equal(compileSort(undefined), 'a.updated_at DESC');
});

test('compileSort: 合法字段 + 方向', () => {
  assert.equal(compileSort('heat_score:asc'), 'a.heat_score ASC NULLS LAST');
  assert.equal(compileSort('total_active_seconds:desc'), 'a.total_active_seconds DESC NULLS LAST');
});

test('compileSort: 非白名单字段回退 updated_at(防 SQL 注入)', () => {
  assert.equal(compileSort('evil; DROP TABLE ads--:desc'), 'a.updated_at DESC NULLS LAST');
  assert.equal(compileSort('password:asc'), 'a.updated_at ASC NULLS LAST');
});
