import { Router } from 'express';
import db from '../db.js';
import { encrypt, decrypt } from '../crypto.js';
import { SECRET_FOR_ENCRYPTION } from '../auth.js';

const router = Router();

const KEY_FIELDS = ['searchapi_key', 'metapi_key', 'gemini_key', 'openai_key', 'deepseek_key'];
const VALID_PROVIDERS = ['gemini', 'openai', 'deepseek'];

function maskKey(s) {
  if (!s) return null;
  const plain = decrypt(s, SECRET_FOR_ENCRYPTION);
  if (!plain) return null;
  if (plain.length <= 8) return '****';
  return `${plain.slice(0, 4)}****${plain.slice(-4)}`;
}

// 拉当前用户的 settings(脱敏 — 只返显示用的末 4 位 + 是否已配)
router.get('/', (req, res) => {
  const row = db.prepare('SELECT * FROM user_settings WHERE user_id=?').get(req.user.id);
  const out = {
    has: { searchapi: false, metapi: false, gemini: false, openai: false, deepseek: false },
    masked: { searchapi: null, metapi: null, gemini: null, openai: null, deepseek: null },
    default_llm_provider: row?.default_llm_provider || 'gemini',
  };
  if (row) {
    for (const f of KEY_FIELDS) {
      const v = row[f];
      const provider = f.replace('_key', '');
      out.has[provider] = !!v;
      out.masked[provider] = maskKey(v);
    }
  }
  res.json(out);
});

// 设默认 LLM provider — 注意:必须放在通用 /:field 之前,否则被它先匹配掉
router.put('/default-llm-provider', (req, res) => {
  const v = String(req.body?.value || '').trim();
  if (!VALID_PROVIDERS.includes(v)) {
    return res.status(400).json({ error: { code: 'BAD_VALUE', message: `provider 必须是 ${VALID_PROVIDERS.join('/')}` } });
  }
  const now = Date.now();
  const exists = db.prepare('SELECT user_id FROM user_settings WHERE user_id=?').get(req.user.id);
  if (exists) {
    db.prepare(`UPDATE user_settings SET default_llm_provider=?, updated_at=? WHERE user_id=?`).run(v, now, req.user.id);
  } else {
    db.prepare(`INSERT INTO user_settings (user_id, default_llm_provider, updated_at) VALUES (?, ?, ?)`).run(req.user.id, v, now);
  }
  res.json({ ok: true });
});

// 保存某个 provider 的 key(给空串就清除)
router.put('/:field', (req, res) => {
  const field = req.params.field;
  if (!KEY_FIELDS.includes(field)) {
    return res.status(400).json({ error: { code: 'BAD_FIELD', message: `未知 field=${field}` } });
  }
  const raw = String(req.body?.value || '').trim() || null;
  const value = raw ? encrypt(raw, SECRET_FOR_ENCRYPTION) : null;
  const now = Date.now();
  const exists = db.prepare('SELECT user_id FROM user_settings WHERE user_id=?').get(req.user.id);
  if (exists) {
    db.prepare(`UPDATE user_settings SET ${field}=?, updated_at=? WHERE user_id=?`).run(value, now, req.user.id);
  } else {
    const fields = ['user_id', field, 'updated_at'];
    const placeholders = fields.map(() => '?').join(',');
    db.prepare(`INSERT INTO user_settings (${fields.join(',')}) VALUES (${placeholders})`).run(req.user.id, value, now);
  }
  res.json({ ok: true });
});

// 给服务端其它模块用:取明文 key(私有 API,不暴露给前端)
export function getUserKey(userId, field) {
  if (!KEY_FIELDS.includes(field)) return null;
  const row = db.prepare(`SELECT ${field} FROM user_settings WHERE user_id=?`).get(userId);
  const v = row?.[field];
  if (!v) return null;
  return decrypt(v, SECRET_FOR_ENCRYPTION);
}

export function getUserDefaultProvider(userId) {
  const row = db.prepare('SELECT default_llm_provider FROM user_settings WHERE user_id=?').get(userId);
  return row?.default_llm_provider || 'gemini';
}

export function getUserLLM(userId, requestedProvider) {
  const provider = requestedProvider || getUserDefaultProvider(userId);
  const key = getUserKey(userId, `${provider}_key`);
  if (key) return { provider, key };
  // fallback:按 gemini/openai/deepseek 顺序找一个有 key 的
  for (const p of VALID_PROVIDERS) {
    const k = getUserKey(userId, `${p}_key`);
    if (k) return { provider: p, key: k };
  }
  return null;
}

// 全用户都能拉的当前活跃公告
router.get('/announcements/active', (_req, res) => {
  const rows = db.prepare(`SELECT id, message, level, created_at FROM announcements WHERE active=1 ORDER BY created_at DESC LIMIT 5`).all();
  res.json({ data: rows });
});

export default router;
