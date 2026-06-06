import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import db from '../db.js';
import { destroyUserSessions } from '../auth.js';

const router = Router();

function userOut(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    created_at: u.created_at,
  };
}

// === Users ===

// 列表 + 每人广告/任务数(让 admin 看每个用户用了多少)
router.get('/users', (req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.email, u.name, u.role, u.created_at,
      (SELECT COUNT(*) FROM tasks WHERE user_id=u.id) AS tasks_count,
      (SELECT COUNT(*) FROM ads WHERE user_id=u.id) AS ads_count
    FROM users u
    ORDER BY u.created_at ASC
  `).all();
  res.json({ data: rows });
});

// admin 手工建用户
router.post('/users', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const name = String(req.body?.name || '').trim() || email.split('@')[0];
  const role = req.body?.role === 'admin' ? 'admin' : 'user';

  if (!email || !email.includes('@')) return res.status(400).json({ error: { code: 'BAD_EMAIL', message: '邮箱格式不对' } });
  if (password.length < 6) return res.status(400).json({ error: { code: 'BAD_PASSWORD', message: '密码至少 6 位' } });

  const exists = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (exists) return res.status(409).json({ error: { code: 'EMAIL_TAKEN', message: '邮箱已注册' } });

  const id = `u_${nanoid(10)}`;
  const hash = await bcrypt.hash(password, 10);
  const now = Date.now();

  db.prepare(`INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(id, email, hash, name, role, now);

  // seed 预设
  const seedSql = db.prepare(`
    INSERT INTO filter_presets (id, user_id, name, is_builtin, conditions, sort_by, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?, ?, ?)
  `);
  const presets = [
    ['preset-burning', '🔥 爆款(热度 ≥ 60)', { heat_gte: 60, has_landing_url: true }, 'heat:desc'],
    ['preset-high-score', '高分广告', { total_active_seconds_gte: 604800, is_active: true, stopped_within_days_gte: 3, has_landing_url: true }, 'total_active_seconds:desc'],
    ['preset-active-week', '近 7 天仍在投', { is_active: true, total_active_seconds_gte: 86400 }, 'updated_at:desc'],
    ['preset-evergreen', '常青广告(90 天+)', { total_active_seconds_gte: 7776000 }, 'total_active_seconds:desc'],
    ['preset-indie', '🎯 独立站精选', { platform: ['shopify'], has_landing_url: true, has_tags: true, heat_gte: 30 }, 'heat:desc'],
  ];
  for (const [pid, name, conds, sort] of presets) {
    seedSql.run(`${pid}-${id.slice(-6)}`, id, name, JSON.stringify(conds), sort, now, now);
  }

  res.json(userOut({ id, email, name, role, created_at: now }));
});

// 删除用户(级联清他的 tasks/ads/tags/analyses/presets/settings + invite_codes)
router.delete('/users/:id', (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: { code: 'SELF_DELETE', message: '不能删自己' } });
  }
  const u = db.prepare('SELECT id, role FROM users WHERE id=?').get(req.params.id);
  if (!u) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'user not found' } });

  if (u.role === 'admin') {
    const adminCount = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE role='admin'`).get().n;
    if (adminCount <= 1) return res.status(400).json({ error: { code: 'LAST_ADMIN', message: '不能删唯一的 admin' } });
  }

  const txn = db.transaction(() => {
    const ads = db.prepare('SELECT ad_id FROM ads WHERE user_id=?').all(req.params.id);
    const adIds = ads.map((a) => a.ad_id);
    if (adIds.length > 0) {
      const ph = adIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM ad_tags WHERE ad_id IN (${ph})`).run(...adIds);
      db.prepare(`DELETE FROM ad_analyses WHERE ad_id IN (${ph})`).run(...adIds);
      db.prepare(`DELETE FROM ads WHERE ad_id IN (${ph})`).run(...adIds);
    }
    db.prepare('DELETE FROM tasks WHERE user_id=?').run(req.params.id);
    db.prepare('DELETE FROM filter_presets WHERE user_id=?').run(req.params.id);
    db.prepare('DELETE FROM user_settings WHERE user_id=?').run(req.params.id);
    db.prepare('DELETE FROM users WHERE id=?').run(req.params.id);
    destroyUserSessions(req.params.id);
  });
  txn();
  res.json({ ok: true });
});

// 改角色
router.put('/users/:id/role', (req, res) => {
  const role = req.body?.role;
  if (role !== 'admin' && role !== 'user') return res.status(400).json({ error: { code: 'BAD_ROLE', message: 'role 必须是 admin/user' } });

  const target = db.prepare('SELECT id, role FROM users WHERE id=?').get(req.params.id);
  if (!target) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

  // 如果是把自己从 admin 降级,且自己是唯一 admin → 阻止
  if (target.id === req.user.id && target.role === 'admin' && role === 'user') {
    const adminCount = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE role='admin'`).get().n;
    if (adminCount <= 1) return res.status(400).json({ error: { code: 'LAST_ADMIN', message: '不能把唯一的 admin 降级' } });
  }

  db.prepare('UPDATE users SET role=? WHERE id=?').run(role, req.params.id);
  res.json({ ok: true });
});

// 重置密码
router.put('/users/:id/password', async (req, res) => {
  const password = String(req.body?.password || '');
  if (password.length < 6) return res.status(400).json({ error: { code: 'BAD_PASSWORD', message: '密码至少 6 位' } });
  const u = db.prepare('SELECT id FROM users WHERE id=?').get(req.params.id);
  if (!u) return res.status(404).json({ error: { code: 'NOT_FOUND' } });
  const hash = await bcrypt.hash(password, 10);
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hash, req.params.id);
  // 重置密码多半是账号出事,把该用户所有登录态全踢掉
  destroyUserSessions(req.params.id);
  res.json({ ok: true });
});

// === Invite codes ===

router.get('/invites', (req, res) => {
  const rows = db.prepare(`
    SELECT i.code, i.created_at, i.used_at, i.note, i.expires_at,
      c.email AS created_by_email,
      u.email AS used_by_email
    FROM invite_codes i
    LEFT JOIN users c ON c.id = i.created_by
    LEFT JOIN users u ON u.id = i.used_by
    ORDER BY i.created_at DESC
  `).all();
  res.json({ data: rows });
});

router.post('/invites', (req, res) => {
  const note = String(req.body?.note || '').trim() || null;
  const expiresDays = Number(req.body?.expires_days) || 30;
  const code = nanoid(10).toUpperCase();
  const now = Date.now();
  const expiresAt = expiresDays > 0 ? now + expiresDays * 86400_000 : null;
  db.prepare('INSERT INTO invite_codes (code, created_by, created_at, note, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run(code, req.user.id, now, note, expiresAt);
  res.json({ code, created_at: now, note, expires_at: expiresAt });
});

router.delete('/invites/:code', (req, res) => {
  const r = db.prepare('DELETE FROM invite_codes WHERE code=? AND used_by IS NULL').run(req.params.code);
  if (r.changes === 0) return res.status(400).json({ error: { code: 'NOT_DELETABLE', message: '邀请码不存在或已被使用' } });
  res.json({ ok: true });
});

// === Trial requests(官网试用申请)===
router.get('/trial-requests', (_req, res) => {
  const rows = db.prepare('SELECT * FROM trial_requests ORDER BY created_at DESC LIMIT 200').all();
  res.json({ data: rows });
});

router.put('/trial-requests/:id/done', (req, res) => {
  const r = db.prepare(`UPDATE trial_requests SET status='done' WHERE id=?`).run(req.params.id);
  if (r.changes === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });
  res.json({ ok: true });
});

router.delete('/trial-requests/:id', (req, res) => {
  db.prepare('DELETE FROM trial_requests WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// === Announcements(全用户看得到的 banner)===
router.get('/announcements', (_req, res) => {
  const rows = db.prepare('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 50').all();
  res.json({ data: rows });
});

router.post('/announcements', (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (!message) return res.status(400).json({ error: { code: 'EMPTY' } });
  const level = ['info', 'warning', 'success'].includes(req.body?.level) ? req.body.level : 'info';
  const id = `ann_${nanoid(8)}`;
  const now = Date.now();
  db.prepare('INSERT INTO announcements (id, message, level, active, created_by, created_at) VALUES (?, ?, ?, 1, ?, ?)')
    .run(id, message, level, req.user.id, now);
  res.json({ id });
});

router.put('/announcements/:id/active', (req, res) => {
  const active = req.body?.active ? 1 : 0;
  db.prepare('UPDATE announcements SET active=? WHERE id=?').run(active, req.params.id);
  res.json({ ok: true });
});

router.delete('/announcements/:id', (req, res) => {
  db.prepare('DELETE FROM announcements WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// === Error logs ===
router.get('/errors', (_req, res) => {
  const limit = 100;
  const rows = db.prepare(`
    SELECT e.*, u.email AS user_email
    FROM error_logs e
    LEFT JOIN users u ON u.id = e.user_id
    ORDER BY e.created_at DESC LIMIT ?
  `).all(limit);
  res.json({ data: rows });
});

router.delete('/errors', (_req, res) => {
  const cutoff = Date.now() - 7 * 86400_000; // 删 7 天前的
  const r = db.prepare('DELETE FROM error_logs WHERE created_at < ?').run(cutoff);
  res.json({ deleted: r.changes });
});

export default router;
