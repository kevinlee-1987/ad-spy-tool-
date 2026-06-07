import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, chmodSync, existsSync } from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_DIR = path.resolve(__dirname, 'data');
mkdirSync(DB_DIR, { recursive: true });
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'app.db');

const db = new Database(DB_PATH);
// 库里有 bcrypt hash + 加密 key,多用户 Linux 机别让其他系统账号可读
try {
  for (const f of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
    if (existsSync(f)) chmodSync(f, 0o600);
  }
} catch (e) {
  if (process.platform !== 'win32') console.warn(`[db] chmod 600 失败: ${e.message}`);
}
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS tasks (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  keywords      TEXT NOT NULL,
  country       TEXT NOT NULL DEFAULT 'US',
  active_status TEXT NOT NULL DEFAULT 'ACTIVE',
  media_type    TEXT NOT NULL DEFAULT 'ALL',
  per_keyword_limit INTEGER NOT NULL DEFAULT 60,
  status        TEXT NOT NULL DEFAULT 'pending',
  progress_done INTEGER NOT NULL DEFAULT 0,
  progress_total INTEGER NOT NULL DEFAULT 0,
  ads_count     INTEGER NOT NULL DEFAULT 0,
  ads_new       INTEGER NOT NULL DEFAULT 0,
  error         TEXT,
  created_at    INTEGER NOT NULL,
  started_at    INTEGER,
  finished_at   INTEGER
);

CREATE TABLE IF NOT EXISTS ads (
  ad_id         TEXT PRIMARY KEY,
  task_id       TEXT,
  keyword       TEXT,
  page_id       TEXT,
  page_name     TEXT,
  link_url      TEXT,
  image_url     TEXT,
  video_url     TEXT,
  display_format TEXT,
  cta_text      TEXT,
  cta_type      TEXT,
  is_active     INTEGER,
  is_video      INTEGER,
  total_active_seconds INTEGER,
  delivery_start_time TEXT,
  delivery_stop_time  TEXT,
  publisher_platforms TEXT,
  countries     TEXT,
  body_text     TEXT,
  raw           TEXT NOT NULL,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_ads_task    ON ads(task_id);
CREATE INDEX IF NOT EXISTS idx_ads_page    ON ads(page_id);
CREATE INDEX IF NOT EXISTS idx_ads_active  ON ads(is_active);
CREATE INDEX IF NOT EXISTS idx_ads_keyword ON ads(keyword);
CREATE INDEX IF NOT EXISTS idx_tasks_status_created ON tasks(status, created_at DESC);

CREATE TABLE IF NOT EXISTS ad_tags (
  ad_id         TEXT PRIMARY KEY,
  category      TEXT,
  creative_type TEXT,
  selling_point TEXT,
  price_range   TEXT,
  confidence    REAL,
  llm_provider  TEXT,
  llm_model     TEXT,
  llm_at        INTEGER NOT NULL,
  FOREIGN KEY (ad_id) REFERENCES ads(ad_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tags_category ON ad_tags(category);
CREATE INDEX IF NOT EXISTS idx_tags_creative ON ad_tags(creative_type);

CREATE TABLE IF NOT EXISTS filter_presets (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  is_builtin  INTEGER NOT NULL DEFAULT 0,
  conditions  TEXT NOT NULL,
  sort_by     TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS landing_pages (
  domain          TEXT PRIMARY KEY,
  platform        TEXT,        -- shopify | woocommerce | shoplazza | shopline | unknown | error
  product_count   INTEGER,     -- 抓到的产品总数(<= 2500,Shopify 上限)
  price_min       REAL,
  price_max       REAL,
  price_median    REAL,
  price_currency  TEXT,
  new_7d          INTEGER,     -- 近 7 天 published_at 计数
  new_30d         INTEGER,
  new_90d         INTEGER,
  oos_rate        REAL,        -- 断货率(variants 全部 available=false 的产品占比)
  top_product     TEXT,        -- JSON: {title, handle, price, image}
  scraped_at      INTEGER,     -- 上次抓取时间
  error           TEXT
);
CREATE INDEX IF NOT EXISTS idx_landing_platform ON landing_pages(platform);
`);

// 增量 schema:ALTER ADD COLUMN(better-sqlite3 没有 IF NOT EXISTS,用 try/catch 兼容老库)
function addColumnIfMissing(table, col, type) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  }
}
// 先把所有表都建出来,再做 addColumnIfMissing 增量迁移(否则新库会因表不存在崩)
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name          TEXT,
  role          TEXT NOT NULL DEFAULT 'user',  -- 'admin' (first user) | 'user'
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_analyses (
  ad_id        TEXT PRIMARY KEY,
  analysis     TEXT NOT NULL,         -- JSON
  provider     TEXT,
  model        TEXT,
  created_at   INTEGER NOT NULL,
  FOREIGN KEY (ad_id) REFERENCES ads(ad_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS landing_snapshots (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  domain          TEXT NOT NULL,
  captured_at     INTEGER NOT NULL,
  product_count   INTEGER,
  new_7d          INTEGER,
  new_30d         INTEGER,
  new_90d         INTEGER,
  oos_rate        REAL,
  oos_count       INTEGER,
  price_min       REAL,
  price_max       REAL,
  price_median    REAL,
  -- per-product 状态:JSON map { handle: { ts: title, p: price, av: available_variants_count, tv: total_variants_count } }
  products_state  TEXT
);
CREATE INDEX IF NOT EXISTS idx_snap_domain_time ON landing_snapshots(domain, captured_at DESC);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id              TEXT PRIMARY KEY,
  searchapi_key        TEXT,
  gemini_key           TEXT,
  openai_key           TEXT,
  deepseek_key         TEXT,
  default_llm_provider TEXT DEFAULT 'gemini',
  updated_at           INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS announcements (
  id          TEXT PRIMARY KEY,
  message     TEXT NOT NULL,
  level       TEXT NOT NULL DEFAULT 'info',
  active      INTEGER NOT NULL DEFAULT 1,
  created_by  TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ann_active ON announcements(active, created_at DESC);

CREATE TABLE IF NOT EXISTS error_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT,
  message     TEXT NOT NULL,
  stack       TEXT,
  url         TEXT,
  method      TEXT,
  status      INTEGER,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_err_time ON error_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS planned_keywords (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL,
  keyword       TEXT NOT NULL,
  note          TEXT,
  priority      TEXT DEFAULT 'medium',
  status        TEXT NOT NULL DEFAULT 'pending',
  added_at      INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (user_id, keyword)
);
CREATE INDEX IF NOT EXISTS idx_planned_user ON planned_keywords(user_id, status);

CREATE TABLE IF NOT EXISTS invite_codes (
  code         TEXT PRIMARY KEY,
  created_by   TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  used_by      TEXT,
  used_at      INTEGER,
  note         TEXT,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_invite_unused ON invite_codes(used_by) WHERE used_by IS NULL;

CREATE TABLE IF NOT EXISTS trial_requests (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  contact      TEXT NOT NULL,         -- 微信号/TG/邮箱,自由填
  note         TEXT,
  status       TEXT NOT NULL DEFAULT 'pending',  -- pending | done
  created_at   INTEGER NOT NULL
);
`);

// 所有表已就绪 → 跑 ALTER ADD COLUMN 增量迁移(给已有表补字段)
addColumnIfMissing('landing_pages', 'newest_product_at', 'TEXT');
addColumnIfMissing('landing_pages', 'products_map', 'TEXT');
addColumnIfMissing('tasks', 'user_id', 'TEXT');
addColumnIfMissing('ads', 'user_id', 'TEXT');
addColumnIfMissing('ads', 'heat_score', 'INTEGER');
addColumnIfMissing('ad_tags', 'user_id', 'TEXT');
addColumnIfMissing('ad_analyses', 'user_id', 'TEXT');
addColumnIfMissing('filter_presets', 'user_id', 'TEXT');
addColumnIfMissing('invite_codes', 'expires_at', 'INTEGER');
addColumnIfMissing('user_settings', 'metapi_key', 'TEXT');
addColumnIfMissing('user_settings', 'meta_token', 'TEXT');
addColumnIfMissing('tasks', 'source', "TEXT NOT NULL DEFAULT 'searchapi'");

// 启动时:running 任务的中间态已脏(部分 ads 已入库),标 failed;pending 任务还没开跑,
// 留着由 recoverPendingTasks() 在 server 启动后重新入队(否则一次 pm2:reload 就吃掉所有排队任务)。
const stale = db.prepare(`UPDATE tasks SET status='failed', error='服务器重启,任务中断', finished_at=? WHERE status='running'`).run(Date.now());
if (stale.changes > 0) console.log(`[db] 清理 ${stale.changes} 个崩溃残留的 running 任务`);

db.exec(`
CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_ads_user ON ads(user_id);
CREATE INDEX IF NOT EXISTS idx_tags_user ON ad_tags(user_id);
CREATE INDEX IF NOT EXISTS idx_analyses_user ON ad_analyses(user_id);
CREATE INDEX IF NOT EXISTS idx_presets_user ON filter_presets(user_id);
`);

// 内置预设种子(用 OR IGNORE,允许加新内置预设时只补缺失的)
{
  const now = Date.now();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO filter_presets (id, name, is_builtin, conditions, sort_by, created_at, updated_at)
    VALUES (?, ?, 1, ?, ?, ?, ?)
  `);
  insert.run(
    'preset-burning',
    '🔥 爆款(热度 ≥ 60)',
    JSON.stringify({ heat_gte: 60, has_landing_url: true }),
    'heat:desc',
    now,
    now,
  );
  insert.run(
    'preset-indie',
    '🎯 独立站精选(排除连锁/品牌)',
    JSON.stringify({
      platform: ['shopify'],   // 只看 Shopify 店,自动排除 petsuppliesplus / chewy / amazon 等
      has_landing_url: true,
      has_tags: true,          // 排除还没打标的(避免漏审)
      heat_gte: 30,            // 至少温热,过滤 COLD 噪音
    }),
    'heat:desc',
    now,
    now,
  );
  insert.run(
    'preset-high-score',
    '高分广告',
    JSON.stringify({
      total_active_seconds_gte: 604800,
      is_active: true,
      stopped_within_days_gte: 3,
      has_landing_url: true,
    }),
    'total_active_seconds:desc',
    now,
    now,
  );
  insert.run(
    'preset-active-week',
    '近 7 天仍在投',
    JSON.stringify({ is_active: true, total_active_seconds_gte: 86400 }),
    'updated_at:desc',
    now,
    now,
  );
  insert.run(
    'preset-evergreen',
    '常青广告(90 天+)',
    JSON.stringify({ total_active_seconds_gte: 7776000 }),
    'total_active_seconds:desc',
    now,
    now,
  );
}


export default db;
