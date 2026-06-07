import { Router } from 'express';
import db from '../db.js';
import { snapshotQueue, bus, LOG_EVT } from '../queue.js';
import { enqueueFullSnapshot, snapshotDomain } from '../workers/snapshotter.js';
import { requireAdmin } from '../auth.js';

const router = Router();

// 手动触发全量快照(后台跑,立即返回)。IO/网络密集,只给 admin
router.post('/snapshot-all', requireAdmin, (req, res) => {
  const force = req.body?.force === true;
  const queued = enqueueFullSnapshot({ minIntervalMs: force ? 0 : 20 * 3600_000 });
  res.json({ ok: true, queued });
});

// 单 domain 立刻快照(同步等结果)
router.post('/:domain/snapshot', async (req, res, next) => {
  try {
    const r = await snapshotDomain(req.params.domain);
    res.json(r);
  } catch (e) {
    next(e);
  }
});

// 历史快照列表 + 算 deltas
router.get('/:domain/history', (req, res) => {
  const limit = Math.min(60, Math.max(2, Number(req.query.limit) || 30));
  const rows = db.prepare(`
    SELECT id, captured_at, product_count, new_7d, new_30d, oos_rate, oos_count, price_min, price_max, price_median
    FROM landing_snapshots WHERE domain=? ORDER BY captured_at DESC LIMIT ?
  `).all(req.params.domain, limit);

  // 计算每条相对前一条(时间正序)的变化
  const ordered = [...rows].reverse();
  const enriched = ordered.map((cur, i) => {
    const prev = ordered[i - 1] || null;
    return {
      ...cur,
      delta: prev ? {
        product_count: (cur.product_count || 0) - (prev.product_count || 0),
        oos_count: (cur.oos_count || 0) - (prev.oos_count || 0),
        price_median: (cur.price_median || 0) - (prev.price_median || 0),
      } : null,
    };
  });

  res.json({ data: enriched });
});

// "Trending products" — 比较最近 2 个快照,找 available_variants 减少最多的产品(销量代理),
// 或 7 天内新出现的(新品),或刚断货的
router.get('/:domain/trending', (req, res) => {
  const lookback = Math.min(10, Math.max(2, Number(req.query.lookback) || 2));
  const snaps = db.prepare(`
    SELECT captured_at, products_state FROM landing_snapshots
    WHERE domain=? ORDER BY captured_at DESC LIMIT ?
  `).all(req.params.domain, lookback);

  if (snaps.length < 2) {
    return res.json({ ok: true, snapshots: snaps.length, message: '需要至少 2 次快照才能算 trending', data: [] });
  }

  const latest = parseState(snaps[0].products_state);
  const oldest = parseState(snaps[snaps.length - 1].products_state);
  const spanDays = Math.round((snaps[0].captured_at - snaps[snaps.length - 1].captured_at) / 86400_000);

  const movers = [];
  const newcomers = [];
  const goneOOS = [];
  const restocked = [];

  for (const [handle, cur] of Object.entries(latest)) {
    const old = oldest[handle];
    if (!old) {
      newcomers.push({ handle, title: cur.ts, price: cur.p });
      continue;
    }
    // available_variants 减少 = "卖了"(粗略)
    const drop = (old.av || 0) - (cur.av || 0);
    if (drop > 0 && cur.av >= 0) {
      movers.push({
        handle,
        title: cur.ts,
        price: cur.p,
        av_before: old.av,
        av_after: cur.av,
        drop,
        oos_now: cur.av === 0 && cur.tv > 0,
      });
    }
    if ((old.av || 0) > 0 && cur.av === 0 && cur.tv > 0) {
      goneOOS.push({ handle, title: cur.ts, price: cur.p });
    }
    if ((old.av || 0) === 0 && cur.av > 0) {
      restocked.push({ handle, title: cur.ts, price: cur.p });
    }
  }

  movers.sort((a, b) => b.drop - a.drop);

  res.json({
    domain: req.params.domain,
    span_days: spanDays,
    snapshots: snaps.length,
    counts: {
      movers: movers.length,
      newcomers: newcomers.length,
      gone_oos: goneOOS.length,
      restocked: restocked.length,
    },
    movers: movers.slice(0, 20),
    newcomers: newcomers.slice(0, 20),
    gone_oos: goneOOS.slice(0, 20),
    restocked: restocked.slice(0, 20),
  });
});

// SSE 推 snapshot 相关日志 + 当前队列长度
router.get('/snapshot-stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  // 启动时立刻发当前队列状态
  res.write(`event: queue\ndata: ${JSON.stringify({ size: snapshotQueue.size, pending: snapshotQueue.pending })}\n\n`);

  const onLog = (p) => {
    if (p.id !== 'snapshot') return;
    res.write(`event: log\ndata: ${JSON.stringify(p)}\n\n`);
  };
  bus.on(LOG_EVT, onLog);

  const ping = setInterval(() => {
    res.write(`event: queue\ndata: ${JSON.stringify({ size: snapshotQueue.size, pending: snapshotQueue.pending })}\n\n`);
  }, 5000);

  req.on('close', () => {
    bus.off(LOG_EVT, onLog);
    clearInterval(ping);
  });
});

function parseState(s) {
  if (!s) return {};
  try { return JSON.parse(s); } catch { return {}; }
}

export default router;
