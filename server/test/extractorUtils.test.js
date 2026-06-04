import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toISODate, parseMs } from '../workers/extractorUtils.js';

test('toISODate: ISO 字符串取前 10 位', () => {
  assert.equal(toISODate('2024-03-15T07:00:00+0000'), '2024-03-15');
  assert.equal(toISODate('2024-03-15'), '2024-03-15');
});

test('toISODate: epoch 秒 / 毫秒都能识别', () => {
  assert.equal(toISODate(1710486000), '2024-03-15');       // 秒
  assert.equal(toISODate(1710486000000), '2024-03-15');    // 毫秒
});

test('toISODate: 空值返回 null', () => {
  assert.equal(toISODate(null), null);
  assert.equal(toISODate(undefined), null);
});

test('parseMs: 字符串走 Date.parse,非法返回 null', () => {
  assert.equal(parseMs('2024-03-15T07:00:00Z'), Date.parse('2024-03-15T07:00:00Z'));
  assert.equal(parseMs('garbage'), null);
});

test('parseMs: epoch 秒归一到毫秒,毫秒保持', () => {
  assert.equal(parseMs(1710486000), 1710486000000);
  assert.equal(parseMs(1710486000000), 1710486000000);
});

test('parseMs: 空值返回 null', () => {
  assert.equal(parseMs(null), null);
  assert.equal(parseMs(undefined), null);
});
