import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { nanoid } from 'nanoid';
import db from '../db.js';
import { notifyTelegram } from '../lib/telegramNotify.js';

const router = Router();

// 公开接口,防灌水:每 IP 每小时 3 条
const trialLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: '提交过于频繁,请稍后再试或直接通过微信/邮箱联系我们' } },
});

router.post('/', trialLimiter, (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 50);
  const contact = String(req.body?.contact || '').trim().slice(0, 100);
  const note = String(req.body?.note || '').trim().slice(0, 500) || null;
  if (!name || !contact) {
    return res.status(400).json({ error: { code: 'BAD_INPUT', message: '称呼和联系方式必填' } });
  }
  const id = `tr_${nanoid(10)}`;
  db.prepare('INSERT INTO trial_requests (id, name, contact, note, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, name, contact, note, Date.now());
  notifyTelegram(`🔔 Lookads 新试用申请\n称呼:${name}\n联系:${contact}${note ? `\n用途:${note}` : ''}`);
  res.json({ ok: true });
});

export default router;
