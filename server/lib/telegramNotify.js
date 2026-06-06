// Telegram Bot 推送(给 admin 的事件通知,如新试用申请)
// 配置:.env 里 TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID,缺任一则静默跳过
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

export function notifyTelegram(text) {
  if (!TOKEN || !CHAT_ID) return;
  // fire-and-forget:通知失败不能影响业务请求
  fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text }),
  })
    .then(async (r) => {
      if (!r.ok) console.error('[telegram] 推送失败', r.status, await r.text().catch(() => ''));
    })
    .catch((e) => console.error('[telegram] 推送失败', e.message));
}
