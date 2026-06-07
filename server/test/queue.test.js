import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueUserTask, userQueueCount } from '../queue.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

test('enqueueUserTask: 同一用户串行', async () => {
  const order = [];
  const gate = deferred();
  const p1 = enqueueUserTask('u1', async () => { order.push('a-start'); await gate.promise; order.push('a-end'); });
  const p2 = enqueueUserTask('u1', async () => { order.push('b-start'); });
  await sleep(20);
  assert.deepEqual(order, ['a-start']); // b 必须等 a 完成
  gate.resolve();
  await Promise.all([p1, p2]);
  assert.deepEqual(order, ['a-start', 'a-end', 'b-start']);
});

test('enqueueUserTask: 不同用户互不阻塞', async () => {
  const started = [];
  const gate = deferred();
  const p1 = enqueueUserTask('u1', async () => { started.push('u1'); await gate.promise; });
  const p2 = enqueueUserTask('u2', async () => { started.push('u2'); await gate.promise; });
  await sleep(20);
  assert.deepEqual(started.sort(), ['u1', 'u2']);
  gate.resolve();
  await Promise.all([p1, p2]);
});

test('enqueueUserTask: 全局并发上限 3', async () => {
  let active = 0;
  let peak = 0;
  const gate = deferred();
  const ps = ['u1', 'u2', 'u3', 'u4', 'u5'].map((u) =>
    enqueueUserTask(u, async () => {
      active++;
      peak = Math.max(peak, active);
      await gate.promise;
      active--;
    }),
  );
  await sleep(30);
  assert.equal(peak, 3); // 5 个用户同时提交,只有 3 个真在跑
  gate.resolve();
  await Promise.all(ps);
  assert.equal(peak, 3);
});

test('enqueueUserTask: 空闲队列自动回收', async () => {
  await enqueueUserTask('recycle-user', async () => {});
  await sleep(20); // idle 事件异步触发
  assert.equal(userQueueCount(), 0);
});
