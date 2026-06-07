import bcrypt from 'bcryptjs';
import session from 'express-session';
import SQLiteStoreFactory from 'better-sqlite3-session-store';
import { Router } from 'express';
import { nanoid } from 'nanoid';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db.js';
import rateLimit from 'express-rate-limit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, 'data');
mkdirSync(DATA_DIR, { recursive: true });

// SESSION_SECRET 优先级:env > 持久化文件 > 自动生成
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
function resolveSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (existsSync(SECRET_FILE)) {
    const s = readFileSync(SECRET_FILE, 'utf8').trim();
    if (s.length >= 32) return s;
  }
  const fresh = randomBytes(48).toString('hex');
  writeFileSync(SECRET_FILE, fresh, 'utf8');
  try { chmodSync(SECRET_FILE, 0o600); } catch (e) {
    if (process.platform !== 'win32') console.warn(`[auth] chmod 600 失败: ${e.message}`);
  }
  console.log(`[auth] 自动生成 SESSION_SECRET 写入 ${SECRET_FILE}(也可设 env SESSION_SECRET 覆盖)`);
  return fresh;
}
const SESSION_SECRET = resolveSecret();
export const SECRET_FOR_ENCRYPTION = SESSION_SECRET;

const SQLiteStore = SQLiteStoreFactory(session);
const sessionStore = new SQLiteStore({
  client: db,
  expired: { clear: true, intervalMs: 60 * 60 * 1000 },
});

const IS_PROD = process.env.NODE_ENV === 'production';

export const sessionMiddleware = session({
  store: sessionStore,
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  name: 'ad_spy_sid',
  cookie: {
    httpOnly: true,
    maxAge: 30 * 24 * 3600_000, // 30 天
    sameSite: 'lax',
    secure: IS_PROD, // HTTPS 才发送
  },
});

// 把 req.user 从 session 注水
export function loadUser(req, _res, next) {
  const uid = req.session?.userId;
  if (uid) {
    const u = db.prepare('SELECT id, email, name, role FROM users WHERE id=?').get(uid);
    if (u) req.user = u;
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '请先登录' } });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '请先登录' } });
  if (req.user.role !== 'admin') return res.status(403).json({ error: { code: 'FORBIDDEN', message: '需要 admin 权限' } });
  next();
}

const router = Router();

// 防爆破:双维度。纯按 email 限流会让任何人都能用别人的 email 把对方锁死(DoS),
// 纯按 IP 又拦不住换 email 的密码喷洒 —— 所以 IP 总量 20/分钟 + 同 IP 对同 email 5/分钟。
// 受害者从自己的 IP 登录不受攻击者影响。
const RATE_MSG = { error: { code: 'RATE_LIMITED', message: '尝试过于频繁,1 分钟后再试' } };
const authLimiter = [
  rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: RATE_MSG,
  }),
  rateLimit({
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: RATE_MSG,
    keyGenerator: (req) => `${req.ip}|${String(req.body?.email || '').trim().toLowerCase()}`,
  }),
];

// session fixation 防护:登录态切换前换 session ID
function regenerateSession(req) {
  return new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
}

// 改密码/管理员重置后踢掉该用户的其他 session(exceptSid 留着当前设备)
export function destroyUserSessions(userId, exceptSid = '') {
  return db.prepare(`DELETE FROM sessions WHERE json_extract(sess, '$.userId') = ? AND sid <> ?`)
    .run(userId, exceptSid).changes;
}

router.post('/signup', authLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const name = String(req.body?.name || '').trim() || email.split('@')[0];
  const inviteCode = String(req.body?.invite_code || '').trim();

  if (!email || !email.includes('@')) return res.status(400).json({ error: { code: 'BAD_EMAIL', message: '邮箱格式不对' } });
  if (password.length < 6) return res.status(400).json({ error: { code: 'BAD_PASSWORD', message: '密码至少 6 位' } });

  const exists = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (exists) return res.status(409).json({ error: { code: 'EMAIL_TAKEN', message: '邮箱已注册' } });

  const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const isFirstUser = userCount === 0;

  // 第一个用户跳过邀请码;否则必须有效未用
  let invite = null;
  if (!isFirstUser) {
    if (!inviteCode) {
      return res.status(403).json({ error: { code: 'NEED_INVITE', message: '不开放公开注册,请向管理员索取邀请码' } });
    }
    invite = db.prepare('SELECT * FROM invite_codes WHERE code=?').get(inviteCode);
    if (!invite) return res.status(403).json({ error: { code: 'BAD_INVITE', message: '邀请码无效' } });
    if (invite.used_by) return res.status(403).json({ error: { code: 'INVITE_USED', message: '邀请码已被使用' } });
    if (invite.expires_at && invite.expires_at < Date.now()) {
      return res.status(403).json({ error: { code: 'INVITE_EXPIRED', message: '邀请码已过期' } });
    }
  }

  const id = `u_${nanoid(10)}`;
  const hash = await bcrypt.hash(password, 10);
  const now = Date.now();

  // 上面的检查和这里隔着 bcrypt 的 await 窗口,并发注册会撞:email 唯一性、
  // 邀请码占用、"第一个用户"判定都必须在事务里原子裁决
  const createUser = db.transaction(() => {
    const isFirst = db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0;
    const role = isFirst ? 'admin' : 'user';
    db.prepare(`INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(id, email, hash, name, role, now);

    if (isFirst) {
      const tables = ['tasks', 'ads', 'ad_tags', 'ad_analyses', 'filter_presets'];
      for (const t of tables) {
        db.prepare(`UPDATE ${t} SET user_id=? WHERE user_id IS NULL`).run(id);
      }
    } else {
      const claimed = db.prepare('UPDATE invite_codes SET used_by=?, used_at=? WHERE code=? AND used_by IS NULL')
        .run(id, now, inviteCode);
      if (claimed.changes === 0) {
        const e = new Error('invite claimed concurrently');
        e.code = 'INVITE_RACE';
        throw e;
      }
      seedBuiltinPresets(id);
    }
    return role;
  });

  let role;
  try {
    role = createUser();
  } catch (e) {
    if (e.code === 'INVITE_RACE') {
      return res.status(403).json({ error: { code: 'INVITE_USED', message: '邀请码已被使用' } });
    }
    if (String(e.code || '').startsWith('SQLITE_CONSTRAINT')) {
      return res.status(409).json({ error: { code: 'EMAIL_TAKEN', message: '邮箱已注册' } });
    }
    throw e;
  }

  await regenerateSession(req);
  req.session.userId = id;
  res.json({ id, email, name, role });
});

function seedBuiltinPresets(userId) {
  const now = Date.now();
  const insert = db.prepare(`
    INSERT INTO filter_presets (id, user_id, name, is_builtin, conditions, sort_by, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?, ?, ?)
  `);
  const list = [
    ['preset-burning', '🔥 爆款(热度 ≥ 60)', { heat_gte: 60, has_landing_url: true }, 'heat:desc'],
    ['preset-high-score', '高分广告', { total_active_seconds_gte: 604800, is_active: true, stopped_within_days_gte: 3, has_landing_url: true }, 'total_active_seconds:desc'],
    ['preset-active-week', '近 7 天仍在投', { is_active: true, total_active_seconds_gte: 86400 }, 'updated_at:desc'],
    ['preset-evergreen', '常青广告(90 天+)', { total_active_seconds_gte: 7776000 }, 'total_active_seconds:desc'],
    ['preset-indie', '🎯 独立站精选(排除连锁/品牌)', { platform: ['shopify'], has_landing_url: true, has_tags: true, heat_gte: 30 }, 'heat:desc'],
  ];
  for (const [pid, name, conds, sort] of list) {
    insert.run(`${pid}-${userId.slice(-6)}`, userId, name, JSON.stringify(conds), sort, now, now);
  }
}

router.post('/login', authLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const u = db.prepare('SELECT id, email, password_hash, name, role FROM users WHERE email=?').get(email);
  if (!u) return res.status(401).json({ error: { code: 'BAD_CREDENTIALS', message: '邮箱或密码错' } });
  const ok = await bcrypt.compare(password, u.password_hash);
  if (!ok) return res.status(401).json({ error: { code: 'BAD_CREDENTIALS', message: '邮箱或密码错' } });
  await regenerateSession(req);
  req.session.userId = u.id;
  res.json({ id: u.id, email: u.email, name: u.name, role: u.role });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// session 被盗场景下旧密码也可能被试,按用户限流
const pwdLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: RATE_MSG,
  keyGenerator: (req) => `pwd:${req.user?.id || req.ip}`,
});

router.post('/change-password', pwdLimiter, async (req, res) => {
  if (!req.user) return res.status(401).json({ error: { code: 'UNAUTHENTICATED' } });
  const oldPwd = String(req.body?.old_password || '');
  const newPwd = String(req.body?.new_password || '');
  if (newPwd.length < 6) return res.status(400).json({ error: { code: 'BAD_PASSWORD', message: '新密码至少 6 位' } });
  const u = db.prepare('SELECT password_hash FROM users WHERE id=?').get(req.user.id);
  if (!u) return res.status(404).json({ error: { code: 'NOT_FOUND' } });
  const ok = await bcrypt.compare(oldPwd, u.password_hash);
  if (!ok) return res.status(401).json({ error: { code: 'BAD_OLD', message: '旧密码错' } });
  const hash = await bcrypt.hash(newPwd, 10);
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hash, req.user.id);
  destroyUserSessions(req.user.id, req.session.id);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: { code: 'UNAUTHENTICATED' } });
  res.json(req.user);
});

export default router;
