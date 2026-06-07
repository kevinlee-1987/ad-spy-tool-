# TODO

来源：2026-05-25 三路并行代码审查（server 安全/前端 UX/metapi 接入字段核对）。
按优先级分级，每条带文件:行号。修完打勾 `- [x]`。

---

## 🔴 必修（线上风险，应尽快处理）

### 安全 / 权限

- [x] **`/api/img` 没挂 `requireAuth`** — `server/index.js:82` ✅ 2026-06-04 已挂 requireAuth
  - 任何陌生人能把服务器当公开图床代理，消耗带宽 + 暴露 IP
  - 修：`app.use('/api/img', requireAuth, imageProxyRouter)`

- [x] **`/api/ads`（Meta Graph 透传）没挂 `requireAuth`** — ✅ 2026-06-06 核实已修
  - `proxy.js` 经 `index.js:83 app.use('/api', requireAuth, proxyRouter)` 挂了 requireAuth + 路由级 `adSearchLimiter`,且用 `req.user.id`(未登录到不了)

- [x] **`/api/llm/test` 没限流** — `server/routes/llm.js` ✅ 2026-06-06 已修
  - 加 per-user 10/分钟 `testLimiter`(keyGenerator=`llmtest:${user.id}`),冒烟验证:10 次通过 + 第 11 次起 429

- [ ] **任务 SSE 跨用户可监听** — `server/routes/tasks.js:221-263`
  - 只校验 `taskId` 不校验归属。知道别人 12 字符 nanoid 即可订阅其 progress/log（含 keyword 等）
  - 修：在 onTask/onLog 里二次校验 `taskBelongsTo(req.user.id)`

- [x] **登录限流按 email** — `server/auth.js` ✅ 2026-06-05 已修
  - 改为双维度：IP 总量 20/分钟（防换 email 密码喷洒）+ IP+email 组合 5/分钟（防单账号爆破）
  - 攻击者从自己 IP 锁不住受害者的 email，已冒烟验证

### metapi.io 接入

- [ ] **Base URL 错** — `server/workers/metapiClient.js:11`
  - 代码 `https://metapi.io`，文档 `https://api.metapi.io/v1`
  - 修：改 `METAPI_BASE = 'https://api.metapi.io'`，path 加 `/v1` 前缀

- [ ] **status 枚举不全** — `server/workers/metapiClient.js:93-95`
  - 代码判 `done/completed/success/finished`；文档实际 `running/succeeded/failed/timed_out/aborted`
  - 没匹配 `succeeded` 会一直轮询到超时
  - 修：成功集加 `succeeded`，失败集加 `timed_out/aborted`

- [ ] **任务 id 字段名** — `server/workers/metapiClient.js:55-57`
  - 文档是 `task_id` 不是 `uuid`，代码 fallback 第三才命中
  - 修：首选改 `json.task_id`，下游变量统一改 `taskId`

### 多租户

- [x] **全局任务队列 concurrency=1** — `server/queue.js` ✅ 2026-06-07 已修
  - 改为 per-user 队列（同一用户串行，保护其 API 配额）+ 全局并发上限 3（保护 VPS）
  - 空闲队列 `idle` 事件自动回收；重启恢复 `recoverTasks.js` 同样走 `enqueueUserTask(t.user_id, ...)`

---

## 🟡 应修（体验/正确性）

### 安全 / 数据

- [x] **CSRF 没做** — ✅ 2026-06-05 评估后关闭,不加 token
  - 双层已覆盖:`sameSite:'lax'` 下跨站 POST/PUT/DELETE 不带 cookie;且 `index.js` 动态 CORS 在路由前拒掉非法 Origin(现代浏览器跨站 POST 必带 Origin 头)
  - 状态变更接口全是 POST/PUT/DELETE,无 GET 副作用路由

- [x] **login/signup 后没 `session.regenerate()`** — `server/auth.js` ✅ 2026-06-05 已修
  - 登录/注册成功后先 `regenerateSession(req)` 再写 userId

- [ ] **errorHandler 直打 err，可能泄漏 LLM key** — `server/middleware/errorHandler.js:5`
  - Gemini URL 把 `key=` 放 query string（`server/llm/gemini.js:9`），网络错误时 URL 进 message 落日志
  - 修：errorHandler 做 redact，把 `key=xxx` 脱敏

- [ ] **`crypto.js:38` 解密失败返原值**
  - 前端 mask 拿到密文 `enc:v1:xxx` 切片显示，UX 像泄漏
  - 修：解密失败返 null + 服务端日志

- [ ] **`data/app.db` 默认 0644** — `server/db.js:11`
  - Linux 多租户机其他用户可读 bcrypt hash + 加密密文
  - 修：建库后 `fs.chmodSync(DB_PATH, 0o600)`

- [ ] **`/api/landings/snapshot-all` 任意登录用户可触发** — `server/routes/landings.js:9-17`
  - 全量快照 IO/网络密集
  - 修：挂 `requireAdmin`

### 前端 UX

- [ ] **移动端侧边栏整体绑 close** — `client/src/components/Layout.tsx:57-62`
  - 点语言切换、admin 子项、退出登录都会顺带关抽屉；选完语言抽屉立刻消失
  - 修：onClick 只挂在背景遮罩或 NavLink 上

- [ ] **Settings 副标题文案过期** — `client/src/pages/SettingsPage.tsx:48` + `client/src/i18n/zh.json:136` + `en.json:136`
  - 仍写"仅保存在浏览器 localStorage"，但已改服务器存储
  - 修：改成"所有 API Key 加密存储于服务器，跨设备同步"

- [ ] **TasksPage SSE effect 依赖整个 tasks 数组** — `client/src/pages/TasksPage.tsx:77-128`
  - 每次 progress 更新 → setTasks → tasks 引用变 → effect 重跑
  - `streamRef.current[id]` 能避免重连但 onProgress 闭包是旧的
  - 修：拆成每个 task 单独 useEffect，或只在 listTasks 后对新增 running 任务订阅

- [ ] **Library/Favorites 搜索无 debounce** — `client/src/pages/LibraryPage.tsx:141-155` + `FavoritesPage`
  - 输一个字符发一次请求
  - 修：300ms debounce

- [ ] **导出 CSV 的 source 永远写死 searchapi** — `client/src/components/LibraryCard.tsx:37`
  - metapi 抓回的广告导出后也标 searchapi
  - 修：从 `ad.source` 取值

- [ ] **admin 改密码用 prompt + alert 明文回显** — `client/src/pages/AdminPage.tsx:188-190`
  - 密码会被截屏/录屏抓到
  - 修：生成随机密码 + 一次性 modal 显示 + 复制按钮

- [ ] **SettingsPage 未登录也开 SSE** — `client/src/pages/SettingsPage.tsx:22-28`
  - useEffect 没看 user，挂载就连接
  - 修：依赖 `useAuth().user`，未登录不连

- [ ] **alert/confirm/prompt 滥用（31 处）** — 全局
  - TasksPage(6) LibraryPage(4) KeywordsPage(4) AdminPage(7) SettingsPage(5) SearchPage(2) LibraryCard LandingTrendsModal AdvertiserPage
  - 修：抽全局 toast/dialog（react-hot-toast），保留 confirm 仅给真破坏性操作

### Worker / 调度

- [ ] **删任务后 worker 可能 NPE** — `server/routes/tasks.js:154-176`
  - `await sleep(1000)` 后强删，worker 内 `SELECT user_id FROM tasks` 返 undefined
  - 修：worker 内每次访问 task 行都判空

- [ ] **snapshotter setInterval 不判上轮是否完成** — `server/workers/snapshotter.js:171-173`
  - 上轮没跑完下轮又入队，PQueue 不去重 → 堆积重复全量快照
  - 修：加 isRunning flag，上轮完才入下轮

- [ ] **metapiClient 字段名靠"猜"+ 静默回退** — `server/workers/metapiClient.js:60-65,67-74`
  - 任何一种命名不对都静默返空
  - 修：拿到真接口后固化命名 + 在 raw 首次调用全打印一次

---

## 🟢 可修（细节/性能）

### 安全

- [ ] **trust proxy 是 `'loopback'`** — `server/index.js:30`
  - docker 桥接部署下 `req.ip` 是 nginx 内网 IP，限流按全局
  - 修：根据部署改 `1` 或具体 CIDR

- [ ] **删 admin 顺带删其所有未使用邀请码** — `server/routes/admin.js` + `invite_codes.created_by` FK CASCADE
  - 业务上可能不想要
  - 修：改成 `ON DELETE SET NULL` 或转移给另一个 admin

- [x] **signup 限流可被换 email 绕过** — `server/auth.js` ✅ 2026-06-05 已修
  - 同登录：IP 总量 20/分钟兜底，换 email 绕不开

- [ ] **`routes/library.js:573-705` _dashboardCache 无上限**
  - 多用户无限累积
  - 修：LRU 加上限（如 100 用户）

- [ ] **`routes/library.js:108-245` listAds post-filter `fetchLimit=2000`**
  - 用户广告库 >2000 且开 platform/heat 过滤，后面的拿不到
  - 修：把 heat_score 已写好的列下推到 SQL

- [ ] **`routes/library.js:725-727` facets.platforms 用 instr 全表扫**
  - 量大很慢，且 `foo.com` 假命中 `notfoo.com/xxx`
  - 修：写入 ads 时冗余 `domain` 列 + 索引

- [ ] **`routes/library.js:65-82` 数组直接进 SQL IN，未 cap 长度**
  - 修：cap 100

- [ ] **`db.js:228-230` startup 标 running/pending 为 failed**
  - 当前 `instances:1` OK；改 cluster 会互相误杀
  - 修：cluster 时去掉这段或加 instance lock

- [ ] **`routes/metapi.js:33` next_page_token uuid 未白名单校验**
  - 不会注入但建议加 `^[a-z0-9-]{8,64}$`

- [ ] **`routes/metapi.js:37` 运算符优先级容易误读**
  - 加显式括号

- [ ] **老库升级后老数据 user_id=NULL** — `server/db.js:218`
  - `auth.js:131` 的回填仅在"第一个用户注册"时执行；如果库已有 user 又有 NULL 数据，永远孤儿
  - 修：admin 后台加"回填孤儿数据到我"按钮

- [ ] **`routes/tasks.js:44` 日志打 user email**
  - PII 落盘到 `logs/out.log`
  - 修：脱敏或去掉

- [ ] **`auth.js:18` chmod 失败被吞**
  - 修：Linux 上失败要 console.warn

### 前端

- [ ] **i18n 覆盖率低** — `client/src/i18n/zh.json` / `en.json`
  - Layout 导航（素材库/关键词分析/快速试搜/账号管理/退出登录）全硬编码
  - TasksPage/LibraryPage/KeywordsPage/DashboardPage/AdminPage/FavoritesPage 文案大量硬编码
  - nav 字典缺 `library/keywords/searchQuick/admin/logout/confirmLogout`
  - en.json 与 zh.json key 集需对齐

- [ ] **`api/sources.ts` 死分支 `meta`**
  - DataSourcePicker 不渲染但 `getSource()` 仍可能返 meta（历史 localStorage 残留）
  - 修：`getSource()` 把 meta 归一到 searchapi，或从 SOURCES 删 meta

- [ ] **EventSource 收到 error 就 close** — `client/src/api/tasks.ts:140-143`
  - 网络瞬断主动 close 后无法恢复
  - 修：只对 readyState===CLOSED 才视为终止

- [ ] **`utils/export.ts:63` 行末 `\n`**
  - Excel Windows 习惯 `\r\n`
  - 修：换 CRLF

- [ ] **FavoritesPage favIds 派生 → 重复 fetch** — `client/src/pages/FavoritesPage.tsx:35-62`
  - useFavorites 每次引用变，favIds 也变
  - 修：序列化 key 或 hash 比较

- [ ] **`Notification.requestPermission` 进页就请求** — `client/src/pages/TasksPage.tsx:71-73`
  - Chrome 警告
  - 修：挪到第一次"提交任务"后

- [ ] **AdminPage refresh catch 全吞** — `client/src/pages/AdminPage.tsx:55,106,162`
  - 公告/错误列表抓取失败无 UI 提示

- [ ] **`Layout.tsx:23` JSON.parse 无 try/catch**
  - localStorage 值损坏直接 Layout 崩

- [ ] **`SettingsPage.tsx:155-156` snapshotAll confirm 缺时长估算**

- [ ] **AdminPage UsersPanel 表格窄屏裁剪**
  - 操作列加 `whitespace-nowrap`

- [ ] **`LibraryPage.tsx:226` `prompt('预设名称?')`**
  - 不能 i18n / 不能校验长度

- [ ] **`SearchPage.tsx:91-92` classifyLanding 每次 filter 变都重算**
  - 数据量大时可在加载时一次性算好

### metapi（联调时再细调）

- [ ] **缺 `ad_type` 默认值** — `server/workers/metapiClient.js:44-51`
  - 文档支持 all/political_and_issue_ads 等；建议显式传 `ad_type: 'all'`

- [ ] **任务 count 与翻页 count 语义混淆** — `server/routes/metapi.js:47`
  - `pageLimit * 5` 当任务 count；建议任务 count 由调用方独立传（固定较大值）

- [ ] **count 上限被低估** — `metapiClient.js`
  - 代码 clamp 到 2000；文档允许 1–50000

- [ ] **未来可走同步 `/v1/ads`**
  - count ≤ 50 时跳过异步轮询，减一次延迟

- [ ] **normalize.ts fallback `publisher_platforms`** — `client/src/utils/normalize.ts:231`
  - 响应里其实只有 `data_sources`；fallback 不出错但容易误导

---

## 2026-06-04 全项目审计补充（/project-audit，4 路并行 + 回源码核实）

> 本轮重点是验证上面 5 条必修的真实状态 + 挖上面没覆盖的新问题。下列均已回源码核实。

### 必修状态复核
- [x] `/api/ads` 鉴权 — **已修**（commit adf128e，`index.js:79` 挂了 requireAuth）
- [x] 任务 SSE 跨用户监听 — **已修**（`tasks.js:238` 建连时已 `WHERE id=? AND user_id=?`）
- [x] `/api/img` 无 requireAuth — **2026-06-06 核实其实已修**（`index.js:86` 挂了 requireAuth,本条复核段是误报）
- [x] `/api/llm/test` 无限流 — **已修**（2026-06-06,per-user 10/分钟）
- [x] 登录限流按 email — **已修**（2026-06-05，IP 20/分 + IP+email 5/分 双维度）
- [ ] metapi base URL / status 枚举 / task_id 字段 — **三条全未修**，源仍 100% 超时失败

### 🔴 新必修

- [x] **落地页快照 SSRF** — `server/routes/landings.js:15` → `server/workers/shopifyWorker.js:81,96` ✅ 2026-06-04 已修
  - 新增 `server/lib/netGuard.js`（`isPublicHostname`/`isPublicUrl`），在 shopifyWorker + snapshotter 的 fetch chokepoint 拒绝内网/loopback/IP 字面量
  - 残留：`redirect:'follow'` 下公网域名 302 跳内网未拦（DNS-rebind 同理），低风险,后续可改 manual

- [x] **部署/重启吃掉所有排队任务（无恢复）** — `server/db.js:230` ✅ 2026-06-04 已修
  - db.js 启动只把 `running` 判 failed；新增 `server/workers/recoverTasks.js`，index.js 启动后 requeue 所有 pending（apiKey 从 user_settings 重取，缺 key 才判 failed）
  - 限制：auto_tag/auto_scrape_landing flag 未持久化,恢复只重跑核心搜索,打标需事后手动 retag

### 🟠 新应修

- [x] **Gemini key 经 error_logs 泄漏给 admin** — `server/llm/gemini.js:9` + `server/middleware/errorHandler.js:11` ✅ 2026-06-04 已修
  - gemini key 改走 header `x-goog-api-key`（移出 URL query）；errorHandler 加 `redact()` 脱敏 `key=` / `enc:v1:` / authorization

- [x] **删 running 任务残留孤儿广告** — `server/routes/tasks.js:158` + `server/workers/searchWorker.js:241` ✅ 2026-06-04 已修
  - onPage 入库前检查 `isAborted` + `SELECT 1 FROM tasks WHERE id=?`，任务已删则跳过写入；pushTaskState 加 null 守卫

- [x] **snapshotter 全量快照塞进 concurrency=1 主队列 → 定时饿死全站搜索** — `server/workers/snapshotter.js:167,172` ✅ 2026-06-04 已修
  - queue.js 新增独立 `snapshotQueue`；新增 `enqueueFullSnapshot()` 带 isRunning + 队列空守卫；landings 路由 + scheduler 都改走它

- [x] **前端无全局 401 处理：session 过期后全站假死** — `client/src/api/*` ✅ 2026-06-04 已修
  - 新增 `client/src/api/httpInterceptor.ts` 全局拦截 /api/* 的 401 → 广播事件；useAuth 监听后清 user → ProtectedRoutes 跳 /login。装一次覆盖所有 fetch

### 🟡 新可修

- [x] **metapi 当前必然超时失败** — `metapiClient.js` ✅ 2026-06-04 部分修(⚠️仍需真 key 联调)
  - base URL 改 `https://api.metapi.io`；成功态加 `succeeded`，失败态加 `timed_out/aborted`；task_id 优先；create/status/results 各打一次原始响应样本便于核对真实字段
- [x] **SSE cleanup 非幂等 + `res.write` 无 try/catch** — `tasks.js` ✅ 2026-06-04 已修
  - 抽幂等 `cleanup()`(只跑一次) + `safeWrite()`(writableEnded/异常即清理),终态走 cleanup 而非裸 res.end
- [x] **useAdSearch 请求竞态** — `client/src/hooks/useAdSearch.ts` ✅ 2026-06-04 已修(reqId 版本号丢弃旧响应)
- [x] **热度滑块 + FavoritesPage 搜索无 debounce** ✅ 2026-06-04 已修
  - 新增 `useDebounce` hook;LibraryPage debounce 整个 query(250ms),FavoritesPage debounce q(300ms)
- [x] **i18n 根因：`t()` 不支持插值** — `client/src/i18n/index.tsx` ✅ 2026-06-04 已修
  - `t(key, params?)` 支持 `{name}` 模板替换,后续可逐步把硬编码动态文案改成带参 key
- [x] **shopify `/products.json` 响应无大小上限** — `shopifyWorker.js` + `snapshotter.js` ✅ 2026-06-04 已修(content-length > 10MB 拒绝)
- [~] **AbCompareModal 在 selected≠2 时仍开** — `AbCompareModal.tsx:4` 已有 `if (ads.length !== 2) return null` 守卫,**核实后非 bug**,无需改
- [x] **AdminPage 多个 async onClick 的 reject 没接** — `AdminPage.tsx:89/92/113` ✅ 2026-06-04 已修(try/catch+alert;用户管理类本就有 try/catch)
- [ ] **heatRebuild 每次小任务完成全表载入内存重算** — `server/heatRebuild.js:7` ⏸ **暂不改**
  - 全量重算是语义需要(页级 distinct creatives 等统计跨该用户所有 ads,新增广告会改既有广告分数),改增量有正确性风险。正解是 Library 容忍 stale heat + 防抖批量重算,属更大改动,留后续

### 架构/技术债（中长期）
- [x] **重复可萃取:LLM 适配 + extractor** ✅ 2026-06-04 已做
  - extractor ×3 共用 `workers/extractorUtils.js`(toISODate/parseMs);LLM 抽 `llm/parseJson.js` + openai/deepseek 合并成 `llm/index.js` 的 COMPAT 表(删 2 文件)
- [x] **补最小测试(重构安全网)** ✅ 2026-06-04 已做
  - Node 内置 test runner;`heatScore` + `extractorUtils` + `libraryQuery` 共 22 用例;`npm test --prefix server`
- [~] **拆 service 层** 进行中
  - [x] `library.js` 查询编译(compileConditions/compileSort)→ `services/libraryQuery.js` + 单测(796→711 行)
  - [ ] `library.js` 剩余 DB 耦合逻辑(listAds 补 landing+heat / dashboard 缓存 / facets / 关键词分析)→ LibraryService
  - [ ] `tasks.js`(344 行,路由+调度+SSE 混)→ TaskService
  - [ ] `searchWorker.js`(source 分发 → strategy 模式)
- 前端 fetch 统一:已抽 `httpInterceptor`(401),错误/解析统一的 `apiFetch` 待做
- 死代码可删:`api/searchapi.ts` no-op stub、`sources.ts` 的 `meta` 死分支
- 依赖健康:`npm audit` 0 漏洞,版本都新

---

## 剩余待办汇总（2026-06-04 截止,按优先级）

> 本轮(/project-audit + 修复 + 重构)已处理 🔴🟠🟡 全部 + extractor/LLM 去重 + 测试 + library 查询编译抽离。以下是明确留到后续的:

### 优先(有外部依赖/影响功能)
- [ ] **metapi 真 key 联调** —— base URL/状态枚举/字段名已按文档校正并加原始响应采样,但**从未真实跑通**。拿到 key 跑一次任务,看 `pm2 logs` 的 `[metapi] create/status/results 原始响应样本`,对字段后固化(去掉兜底猜测)
- [x] **登录限流按 email 可被 DoS** — ✅ 2026-06-05 已修(IP 20/分 + IP+email 5/分 双维度,含 signup)
- [x] **`/api/llm/test` 无 per-user 限流** — ✅ 2026-06-06 已修(10/分钟)

### 架构重构(风险高,建议先搭集成测试)
- [ ] 拆 LibraryService / TaskService / searchWorker strategy(见上"架构/技术债")
- [ ] 拆前先让 `db` 支持内存库,写 listAds/dashboard 集成测试做安全网

### 🟢 细节项(独立、低风险,可随时挑做)
- [ ] CSV 导出行末改 CRLF — `utils/export.ts`
- [ ] `trust proxy` 按部署改具体网段 — `index.js:30`
- [ ] facets.platforms 全表扫 + 假命中 → 写入时冗余 domain 列+索引 — `library.js`
- [ ] `_dashboardCache` 无上限 → 加 LRU — `library.js`
- [ ] listAds post-filter `fetchLimit=2000` 截断 → 热度列下推 SQL
- [ ] SQL `IN` 数组未 cap 长度 → cap 100
- [ ] `tasks.js` 日志打用户 email(PII)→ 脱敏
- [ ] 老库 `user_id=NULL` 孤儿数据 → admin 加"回填到我"按钮
- [ ] EventSource 收到 error 即 close → 只在真 CLOSED 才停 — `api/tasks.ts`
- [ ] `Notification.requestPermission` 进页就请求 → 挪到首次提交任务后
- [ ] i18n 覆盖率:导航/多页面硬编码文案 → 用已支持插值的 `t(key, params)` 逐步替换
- [ ] heatRebuild 全表重算 → Library 容忍 stale + 防抖批量重算(较大改动)
- [ ] 前端统一 `apiFetch`(错误/解析)
- [ ] app.db chmod 600 等剩余 🟡 安全项(见上文各条)
  - 2026-06-05 已处理:session.regenerate、CSRF(评估后关闭,lax+Origin 双层已覆盖)、change-password 限流、改密码/admin 重置/删用户踢 session

---

## 备注

- 任何一条修完，commit 信息用中文 `fix:` / `feat:` / `refactor:` 风格，参照 `git log --oneline`。
- 修 metapi 相关的三条必修前，建议先用真 key 抓一次响应贴出来，按真实字段调整再 commit。
- 多租户 concurrency=1 那条改 per-user 队列时，注意旧任务在重启后的恢复逻辑（`server/db.js:228-230` 那段）。
