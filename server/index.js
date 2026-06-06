import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import proxyRouter from './routes/proxy.js';
import searchapiRouter from './routes/searchapi.js';
import metapiRouter from './routes/metapi.js';
import imageProxyRouter from './routes/imageProxy.js';
import tasksRouter from './routes/tasks.js';
import libraryRouter from './routes/library.js';
import llmRouter from './routes/llm.js';
import landingsRouter from './routes/landings.js';
import settingsRouter from './routes/settings.js';
import adminRouter from './routes/admin.js';
import './db.js';
import { startScheduler } from './workers/snapshotter.js';
import { recoverPendingTasks } from './workers/recoverTasks.js';
import authRouter, { sessionMiddleware, loadUser, requireAuth, requireAdmin } from './auth.js';
import trialRequestsRouter from './routes/trialRequests.js';
import { errorHandler } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// 受信任反代:让 Express 正确读出真实 client IP(X-Forwarded-For),供限流用 + req.hostname 用 X-Forwarded-Host
app.set('trust proxy', 'loopback');

// 允许:同源(无 Origin)/ Origin 主机名 == 请求 Host(反代后的同源)/ localhost / LAN / CLIENT_ORIGIN / PUBLIC_ORIGIN
// 同源场景包括:浏览器载入带 crossorigin 的 module 脚本(会带 Origin 头),反代过来后 origin.hostname == req.hostname。
const PUBLIC_ORIGINS = (process.env.PUBLIC_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function isAllowedOrigin(origin, req) {
  if (!origin) return true; // 同源 / curl / server-to-server
  if (origin === CLIENT_ORIGIN) return true;
  if (PUBLIC_ORIGINS.includes(origin)) return true;
  try {
    const u = new URL(origin);
    const h = u.hostname;
    // 自动放行:Origin 跟当前请求 Host 同名 = 同源(反代场景常见)
    if (req && h === req.hostname) return true;
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return true;
    // LAN(开发态团队访问)
    if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(h) && u.port === '5173') return true;
    return false;
  } catch {
    return false;
  }
}

// cors 中间件的"按请求动态配置"形式,以拿到 req
app.use((req, res, next) => {
  cors({
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin, req)) cb(null, true);
      else cb(new Error(`CORS blocked: ${origin}`));
    },
    credentials: true,
  })(req, res, next);
});
app.use(express.json());
app.use(morgan('dev'));
app.use(sessionMiddleware);
app.use(loadUser);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: Date.now() });
});

app.use('/api/auth', authRouter);
// 官网试用申请,公开但有限流
app.use('/api/trial-request', trialRequestsRouter);

// 以下路由全部需登录
app.use('/api', requireAuth, proxyRouter);
app.use('/api/searchapi', requireAuth, searchapiRouter);
app.use('/api/metapi', requireAuth, metapiRouter);
app.use('/api/img', requireAuth, imageProxyRouter);
app.use('/api/tasks', requireAuth, tasksRouter);
app.use('/api/library', requireAuth, libraryRouter);
app.use('/api/llm', requireAuth, llmRouter);
app.use('/api/landings', requireAuth, landingsRouter);
app.use('/api/settings', requireAuth, settingsRouter);
app.use('/api/admin', requireAdmin, adminRouter);

// 生产模式:Express 同时服务 client/dist/ 静态文件 + SPA fallback
// (开发用 Vite dev 时,client/dist/ 不存在,这块自动 noop)
const STATIC_DIR = process.env.STATIC_DIR || path.resolve(__dirname, '../client/dist');
if (existsSync(STATIC_DIR)) {
  console.log(`[ad-spy-tool] serving static from ${STATIC_DIR}`);
  app.use(express.static(STATIC_DIR, { maxAge: '1h', index: 'index.html' }));
  // SPA fallback:非 /api/* 的请求一律返回 index.html,让 React Router 接管
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(STATIC_DIR, 'index.html'));
  });
}

app.use(errorHandler);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[ad-spy-tool] listening on 0.0.0.0:${PORT}`);
  console.log(`[ad-spy-tool] CORS allow: localhost + LAN (192.168/10/172.16-31).x.x:5173`);
  startScheduler({ intervalHours: Number(process.env.SNAPSHOT_INTERVAL_HOURS) || 24 });
  recoverPendingTasks();
});
