# TODO

来源：2026-05-25 三路并行代码审查（server 安全/前端 UX/metapi 接入字段核对）。
按优先级分级，每条带文件:行号。修完打勾 `- [x]`。

---

## 🔴 必修（线上风险，应尽快处理）

### 安全 / 权限

- [ ] **`/api/img` 没挂 `requireAuth`** — `server/index.js:82`
  - 任何陌生人能把服务器当公开图床代理，消耗带宽 + 暴露 IP
  - 修：`app.use('/api/img', requireAuth, imageProxyRouter)`

- [ ] **`/api/ads`（Meta Graph 透传）没挂 `requireAuth`** — `server/index.js:79`
  - 同上，被做成匿名代理
  - 修：挂 `requireAuth`，或裸路由保留但加严格 IP 限流

- [ ] **`/api/llm/test` 没限流** — `server/routes/llm.js`
  - `/api/llm` 整体有 `requireAuth`，但登录用户可不限速调用 LLM，刷爆 OpenAI/Gemini 配额
  - 修：加 per-user 10/分钟限流

- [ ] **任务 SSE 跨用户可监听** — `server/routes/tasks.js:221-263`
  - 只校验 `taskId` 不校验归属。知道别人 12 字符 nanoid 即可订阅其 progress/log（含 keyword 等）
  - 修：在 onTask/onLog 里二次校验 `taskBelongsTo(req.user.id)`

- [ ] **登录限流按 email** — `server/auth.js:80-90`
  - 攻击者用任意 email 触发别人账号 5/分钟限流 → 永久 DoS
  - 修：改 IP+email 组合，或只按 IP+UA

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

- [ ] **全局任务队列 concurrency=1** — `server/queue.js:5`
  - 用户 A 提交 200 关键词任务后，B 要等几十分钟才动
  - 修：per-user 队列，或全局并发提到 2-4

---

## 🟡 应修（体验/正确性）

### 安全 / 数据

- [ ] **CSRF 没做** — 全栈
  - 依赖 `sameSite:'lax'`，状态变更接口（删用户等）仍有风险
  - 修：状态变更加 CSRF token，或 session cookie 换 `sameSite:'strict'`

- [ ] **login/signup 后没 `session.regenerate()`** — `server/auth.js:142, 171`
  - session fixation 风险
  - 修：登录成功前调 `req.session.regenerate(cb)`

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

- [ ] **signup 限流可被换 email 绕过** — `server/auth.js`
  - 邀请码每个 ~59bit 不可枚举，但仍建议加 IP 维度二级限流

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

## 备注

- 任何一条修完，commit 信息用中文 `fix:` / `feat:` / `refactor:` 风格，参照 `git log --oneline`。
- 修 metapi 相关的三条必修前，建议先用真 key 抓一次响应贴出来，按真实字段调整再 commit。
- 多租户 concurrency=1 那条改 per-user 队列时，注意旧任务在重启后的恢复逻辑（`server/db.js:228-230` 那段）。
