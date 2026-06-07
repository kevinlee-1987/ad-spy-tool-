# CLAUDE.md

给未来在这个仓库工作的 Claude Code 实例看的引导文件。**先读这里，再动代码。**

---

## 1. 项目概述

**Ad Spy Tool** — Meta Ad Library（Facebook 广告库）情报工具，给 Elandmake 团队内部使用。

核心用途：批量抓取 Meta 广告 + 自动打标分类 + 爬独立站（Shopify）销量 → 找爆款选品。

部署形态：单 VPS（`/opt/ad-spy-tool-`），PM2 守护，nginx 反代。多用户，邀请码注册，账号管理在 admin 后台。

---

## 2. 技术栈

| 层 | 技术 |
|---|---|
| 后端 | Node.js (ESM) + Express 4 + better-sqlite3 + express-session + p-queue |
| 前端 | React 18 + TypeScript + Vite 5 + Tailwind 3 + react-router-dom 6 + recharts |
| 数据库 | SQLite（WAL 模式，单文件 `server/data/app.db`）|
| 异步任务 | p-queue（per-user 队列串行 + 全局并发上限 3，`server/queue.js` 的 `enqueueUserTask`）|
| 进程管理 | PM2（`ecosystem.config.cjs`，fork 模式 instances=1）|
| 反代 | nginx（VPS 端，`trust proxy: 'loopback'`）|
| 外部 API | SearchApi.io（Meta 广告）、metapi.io（备选广告源）、OpenAI / Gemini / DeepSeek（打标 LLM）、Shopify 公开 API（独立站销量）|

---

## 3. 架构说明

### 目录结构

```
ad-spy-tool/
├── server/
│   ├── index.js              # Express 入口，路由挂载、CORS、SPA fallback
│   ├── db.js                 # SQLite schema + 增量迁移（addColumnIfMissing）
│   ├── auth.js               # session 中间件、登录/注册、requireAuth/requireAdmin
│   ├── crypto.js             # API key 加密（enc:v1: 前缀）
│   ├── queue.js              # 全局 p-queue（concurrency=1）
│   ├── llm/                  # gemini.js / openai.js / deepseek.js 适配
│   ├── middleware/
│   │   ├── rateLimiter.js    # express-rate-limit 封装
│   │   └── errorHandler.js
│   ├── routes/
│   │   ├── auth.js / admin.js / settings.js
│   │   ├── tasks.js          # 任务 CRUD + SSE 流
│   │   ├── library.js        # 素材库列表/筛选/dashboard
│   │   ├── searchapi.js / metapi.js  # 两个广告源透传
│   │   ├── llm.js / landings.js / imageProxy.js / proxy.js
│   └── workers/
│       ├── searchWorker.js   # 任务执行入口（按 source 分发）
│       ├── metapiClient.js   # metapi.io 异步任务封装
│       ├── metapiExtractor.js / adExtractor.js  # 字段映射
│       ├── shopifyWorker.js / snapshotter.js    # 独立站抓取 + 定时快照
│       ├── llmTagger.js / analyzer.js           # 打标/深度分析
│       └── keywordSuggester.js
│
├── client/
│   └── src/
│       ├── App.tsx           # 路由 + AuthProvider + SettingsProvider
│       ├── main.tsx          # 挂 I18nProvider + BrowserRouter
│       ├── pages/            # SearchPage / TasksPage / LibraryPage 等
│       ├── components/       # Layout / AdCard / FilterPanel / 各种 Modal
│       ├── api/              # fetch 封装：auth/tasks/library/settings/sources/...
│       ├── hooks/            # useAuth / useSettings / useAdSearch / useFavorites
│       ├── utils/            # normalize / export / landing 分类 / 分组
│       └── i18n/             # zh.json / en.json + 上下文 Provider
│
├── ecosystem.config.cjs      # PM2 配置
├── deploy.sh                 # VPS 部署脚本
└── package.json              # 根级：concurrently 起前后端
```

### 数据流（一次"保存为任务"完整链路）

```
前端 SearchPage / TasksPage
   ↓ POST /api/tasks { keywords, source, ... }
routes/tasks.js
   ↓ 校验 + 取 user_settings.{source}_key + INSERT tasks 行
   ↓ enqueueUserTask(userId, () => runSearchTask(id, apiKey, source))   # per-user 串行 + 全局并发 3
workers/searchWorker.js
   ↓ source='searchapi' → runKeywordSearchApi（同步分页）
   ↓ source='metapi'    → runKeywordMetapi（异步 task + 轮询）
   ↓ onPage(items) 回调 → extractor 映射字段 → 入库 ads 表
   ↓ (可选) llmTagger 打标 → ad_tags 表
   ↓ (可选) shopifyWorker 抓销量 → landing_pages 表
   ↓ 进度 push 到 SSE bus → 前端实时刷新
```

### 关键约定

- **每用户隔离**：`tasks / ads / ad_tags / ad_analyses / filter_presets / planned_keywords` 都有 `user_id` 列。所有查询必须带 `WHERE user_id = ?`。`landing_pages` 和 `landing_snapshots` 是全局共享的（域名级数据）。
- **API key 存服务器**：`user_settings` 表，加密后存（`crypto.js`）。前端不再读 localStorage（除"默认数据源选择"这种 UI 偏好）。
- **数据源切换**：`client/src/api/sources.ts` 是单一来源，目前注册了 `searchapi` 和 `metapi`（旧的 `meta` Graph 路径还在但 UI 不暴露入口）。前端用 `currentSource()` + `useSettings()` 的 `hasSearchApi/hasMetapi` 判断当前 key 状态。
- **SSE**：任务进度走 `GET /api/tasks/:id/stream`，事件类型 `snapshot/progress/log/error`。

---

## 4. 已知问题（待办）

所有审查发现的 bug 和改进点已写入仓库根目录的 **[TODO.md](./TODO.md)**，按 🔴 必修 / 🟡 应修 / 🟢 可修 分级。

**当前最关键的几条**（必修，2026-06-07 复核）：

1. metapi.io 接入已按文档校正字段，但**从未拿真 key 联调过**，需跑通一次后固化

已修不要再报（新增）：`/api/llm/test` 限流（per-user 10/分）、任务队列改 per-user + 全局并发 3。

已修不要再报：`/api/ads`/`/api/img` 鉴权、任务 SSE 跨用户、登录/注册限流（IP 20/分 + IP+email 5/分 双维度）、session fixation、邀请码并发复用。

---

## 5. 开发注意事项

### 启动

```bash
npm run dev          # 同时起前端 (5173) + 后端 (3001)，concurrently
npm run dev:server   # 只起后端
npm run dev:client   # 只起前端（要前端单独跑必须配合后端，否则登录会拿 HTML 解析 JSON 报错）
```

VPS 部署：
```bash
cd /opt/ad-spy-tool-
git pull
npm run pm2:reload   # 自带 npm run build + 零停机重启
```

### 已踩过的坑（避免重复）

- **Express 路由顺序**：通用 `PUT /:field` 会吃掉具体路径如 `PUT /default-llm-provider`。**具体路径必须挂在通用之前**。`server/routes/settings.js` 修过一次。
- **SQLite 增量迁移**：用 `addColumnIfMissing(table, col, type)`（`server/db.js`）。所有表先 CREATE 完再跑 ALTER，否则新库部署会因表不存在崩。
- **API key 迁服务器存储后的兼容 stub**：`client/src/api/searchapi.ts` 的 `getSearchApiKey()` 是个 no-op，永远返回空串。**不要再读它**，用 `useSettings().hasSearchApi`。
- **前端 dev 单独跑**：`cd client && npm run dev` 不带后端，登录会"Failed to execute 'json' on Response: Unexpected end of JSON input"。必须根目录 `npm run dev`。
- **metapi.io 是异步任务模式**：create task → poll status → fetch results，不是同步分页。已在 `searchWorker.js` 里包了轮询，但端点和字段是猜的，见 TODO 必修 #2。
- **VPS 路径**：是 `/opt/ad-spy-tool-`（**尾部带横杠**，别漏）。
- **PM2 reload 自动 build**：改前端代码 push 后 `pm2:reload` 会自动 `npm run build`，不要忘了 reload。
- **生产 SPA fallback**：`server/index.js` 在 `client/dist` 存在时挂静态文件 + 非 `/api/*` 一律返回 `index.html`。本地 dev 时这块自动 noop。

### 代码风格

- **不要加多余注释**：只解释 WHY（约束、奇怪逻辑、踩过的坑），不解释 WHAT。
- **不要加预防性的错误处理 / 兼容层**。trust 内部代码和框架。
- **每用户隔离永远要写 `WHERE user_id = ?`**：新加的列表/查询路由必须带，否则会跨租户泄漏。
- **新加 API 路由记得挂中间件**：要登录的 `requireAuth`，要管理员的 `requireAdmin`，要限流的 `rateLimiter`。看 `server/index.js` 集中挂载点。
- **commit 信息用中文**：项目历史 commit 都是中文 `feat:` / `fix:` 风格，保持一致。
- **不要主动 push**：除非用户明确说，commit 完停下来等指示。

### 调试技巧

- **F12 → Network 看 `/api/*` 的 response body**：很多前端 bug 根因是后端返了不对的字段或 401，看真实响应比猜快。
- **`pm2 logs ad-spy-tool` 看后端日志**：worker 异常、SQL 错误都在这。
- **任务卡住**：进 `data/app.db`，`SELECT status, error FROM tasks ORDER BY created_at DESC LIMIT 10;` 看是不是被 startup 时的"清理 running"逻辑标了 failed。
