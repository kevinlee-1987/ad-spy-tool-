// 全用户 / 单用户 heat 重算 - 把 ads.heat_score 列填上,Library 排序就能走 SQL ORDER BY
import db from './db.js';
import { computeHeat, buildPageStats } from './heatScore.js';
import { domainOf, productHandleOf } from './workers/shopifyWorker.js';

export function rebuildHeatForUser(userId) {
  const ads = db.prepare(`SELECT * FROM ads WHERE user_id=?`).all(userId);
  if (ads.length === 0) return { user_id: userId, updated: 0 };

  for (const r of ads) r._product_handle = productHandleOf(r.link_url);
  const pageStats = buildPageStats(ads);

  const domains = Array.from(new Set(ads.map((r) => domainOf(r.link_url)).filter(Boolean)));
  let landingByDomain = new Map();
  if (domains.length > 0) {
    const ph = domains.map(() => '?').join(',');
    const lps = db.prepare(`SELECT * FROM landing_pages WHERE domain IN (${ph})`).all(...domains);
    landingByDomain = new Map(lps.map((l) => {
      try { l._products_map = l.products_map ? JSON.parse(l.products_map) : null; } catch {}
      return [l.domain, l];
    }));
  }

  const upd = db.prepare('UPDATE ads SET heat_score=? WHERE ad_id=?');
  const txn = db.transaction(() => {
    for (const ad of ads) {
      const d = domainOf(ad.link_url);
      const landing = d ? landingByDomain.get(d) || null : null;
      const pageStat = ad.page_id ? pageStats.get(ad.page_id) : null;
      const heat = computeHeat({ ad, landing, pageStat });
      upd.run(heat.score, ad.ad_id);
    }
  });
  txn();
  return { user_id: userId, updated: ads.length };
}

// 启动时给所有用户重算一次(确保 heat_score 列有值)
export function rebuildHeatAllUsersOnce() {
  const users = db.prepare(`SELECT DISTINCT user_id FROM ads WHERE user_id IS NOT NULL`).all();
  let total = 0;
  for (const u of users) {
    const r = rebuildHeatForUser(u.user_id);
    total += r.updated;
  }
  return { users: users.length, updated: total };
}
