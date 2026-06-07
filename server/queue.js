import PQueue from 'p-queue';
import { EventEmitter } from 'node:events';

// 任务调度:per-user 队列(同一用户串行,保护其 API key 配额)+ 全局并发上限(保护 VPS)。
// 之前是全局 concurrency=1,A 用户的 200 关键词任务会把 B 用户堵死几十分钟。
const globalSlots = new PQueue({ concurrency: 3 });
const _userQueues = new Map();

export function enqueueUserTask(userId, fn) {
  let q = _userQueues.get(userId);
  if (!q) {
    q = new PQueue({ concurrency: 1 });
    q.on('idle', () => {
      if (_userQueues.get(userId) === q) _userQueues.delete(userId);
    });
    _userQueues.set(userId, q);
  }
  return q.add(() => globalSlots.add(fn));
}

// 仅测试用:观测空闲队列是否被回收
export function userQueueCount() {
  return _userQueues.size;
}

// 落地页全量快照专用队列:与用户任务隔离,否则定时全量快照(可跑数小时)会饿死所有人的搜索
export const snapshotQueue = new PQueue({ concurrency: 1 });

// 进度事件总线:routes 里挂 SSE,worker 里 emit
export const bus = new EventEmitter();
bus.setMaxListeners(0); // 允许任意数量 SSE 监听

// 事件类型:'task:update'  payload = { id, status, progress_done, progress_total, ads_count, ads_new, error }
//          'task:log'     payload = { id, msg, level }
export const TASK_EVT = 'task:update';
export const LOG_EVT = 'task:log';

// 镜像所有 task 日志到服务器 stdout,方便排查
bus.on(LOG_EVT, (p) => {
  const tag = p.level === 'error' ? '[task ERR]' : '[task]';
  console.log(`${tag} ${p.id} ${p.msg}`);
});

// 中止信号:taskId → AbortController。worker 长循环里检查 isAborted。
const _aborts = new Map();

export function registerAbort(taskId) {
  const ctrl = new AbortController();
  _aborts.set(taskId, ctrl);
  return ctrl;
}

export function abortTask(taskId) {
  const ctrl = _aborts.get(taskId);
  if (!ctrl) return false;
  ctrl.abort();
  return true;
}

export function isAborted(taskId) {
  return !!_aborts.get(taskId)?.signal.aborted;
}

export function clearAbort(taskId) {
  _aborts.delete(taskId);
}

// SSE 连接计数(per-user),防止单用户开太多 tab 拖死服务
const _sseCount = new Map();
const SSE_MAX_PER_USER = 8;

export function trySseConnect(userId) {
  const n = _sseCount.get(userId) || 0;
  if (n >= SSE_MAX_PER_USER) return false;
  _sseCount.set(userId, n + 1);
  return true;
}
export function sseDisconnect(userId) {
  const n = _sseCount.get(userId) || 0;
  if (n <= 1) _sseCount.delete(userId);
  else _sseCount.set(userId, n - 1);
}
