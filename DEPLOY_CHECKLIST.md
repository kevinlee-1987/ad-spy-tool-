# Ad Spy Tool · VPS 部署 & 运维清单

> 私有仓库 → SSH 部署密钥 → PM2 + Nginx + Let's Encrypt + 每日 SQLite 备份。
> 第一次按 §1 跑一遍,以后改代码走 §2,出问题查 §4。

---

## 1. 首次部署(一次性,约 20 分钟)

### 1.1 准备 VPS

最低要求:1 vCPU / 1 GB RAM / 10 GB 磁盘 · Ubuntu 22.04+ 或 Debian 12+。

```bash
# 装系统包(better-sqlite3 编译需要;curl 用于装 Node)
sudo apt update
sudo apt install -y build-essential python3 curl git nginx

# 装 Node 20+(LTS)— Node 18 也行,但 20 更稳
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 装 PM2(进程守护)
sudo npm install -g pm2
```

### 1.2 配 GitHub Deploy Key(私有仓库专用)

```bash
# 生成专用 SSH key(无密码,自动化用)
ssh-keygen -t ed25519 -C "vps@ad-spy-tool" -f ~/.ssh/id_ed25519 -N ""

# 输出公钥
cat ~/.ssh/id_ed25519.pub
```

把公钥复制到 GitHub:
**项目 → Settings → Deploy keys → Add deploy key** → 粘贴 → **不要勾 "Allow write access"**(只读够用)

```bash
# 测试连通
ssh -T git@github.com    # 应该返回 "Hi <repo-name>! You've successfully authenticated..."
```

### 1.3 克隆 + 装依赖 + 构建

```bash
cd ~ && git clone git@github.com:<你的用户名>/ad-spy-tool.git
cd ad-spy-tool

npm install
npm install --prefix server
npm install --prefix client

npm run build    # 构建前端到 client/dist/
```

### 1.4 启动 PM2 + 开机自启 + 日志轮转

```bash
pm2 start ecosystem.config.cjs
pm2 save

# 注册系统服务,机器重启后自动拉起
pm2 startup
# 跟着提示运行它返回的那条 sudo systemctl 命令

# 防止 logs 撑爆磁盘 —— 一次性配置(全局生效)
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:compress true
pm2 set pm2-logrotate:rotateInterval '0 0 * * *'

# 看日志确认启动正常
pm2 logs ad-spy-tool --lines 30
# 应该能看到:
#   [auth] 自动生成 SESSION_SECRET 写入 .../server/data/.session-secret
#   [snapshotter] scheduled every 24h
#   [ad-spy-tool] listening on 0.0.0.0:3001
```

### 1.5 Nginx + HTTPS

```bash
# 复制示例配置 + 改域名
sudo cp nginx.example.conf /etc/nginx/sites-available/ad-spy-tool
sudo sed -i "s/your-domain.com/真实域名/g" /etc/nginx/sites-available/ad-spy-tool
sudo ln -s /etc/nginx/sites-available/ad-spy-tool /etc/nginx/sites-enabled/

# 签 HTTPS 证书(certbot 自动改写 nginx 配置加 ssl 部分)
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d 真实域名

# 重载 nginx
sudo nginx -t && sudo systemctl reload nginx
```

打开 `https://真实域名` 应该见到登录页。

### 1.6 注册第一个账号 = admin

打开网站 → 「去注册」 → 填邮箱+密码 → **第一个注册自动成为 admin**

⚠️ **务必你先注册**,否则别人抢到第一个就是 admin。

### 1.7 配 API Keys + 第一个任务

进 Settings 配:
- SearchApi.io API Key
- Gemini / OpenAI / DeepSeek 至少一个(推荐 DeepSeek,便宜)

去 Tasks 跑一个测试任务(5 关键词 × 20 条上限 ≈ 100 次 SearchApi 调用)验证全链路。

---

## 2. 例行升级(开发完 → 推到 VPS)

### 本地

```bash
git add . && git commit -m "..." && git push
```

### VPS

```bash
ssh vps
cd ~/ad-spy-tool && ./deploy.sh
```

`deploy.sh` 做的事:
1. `git fetch --all && git reset --hard origin/<current-branch>`
2. `npm install`(只装新增依赖)
3. `npm run build`(构建前端)
4. `pm2 reload ecosystem.config.cjs --update-env`(零停机重启)

**数据库不会被动**(`server/data/app.db` 在 `.gitignore` 里),schema 变更走 `db.js` 启动时的 `addColumnIfMissing` 自动迁移。

---

## 3. 备份策略(必做)

`app.db` 单文件丢了就什么都没了。

### 3.1 加每日备份 cron

```bash
sudo mkdir -p /backup/ad-spy-tool
sudo chown $USER /backup/ad-spy-tool

# 装 sqlite3 CLI(用它的 .backup 命令,DB 在跑也能安全备份)
sudo apt install -y sqlite3

crontab -e
```

加这一行(每天凌晨 3 点备份,保留 30 天):

```cron
0 3 * * * sqlite3 /home/$USER/ad-spy-tool/server/data/app.db ".backup /backup/ad-spy-tool/app-$(date +\%F).db" && find /backup/ad-spy-tool -name "app-*.db" -mtime +30 -delete
```

### 3.2 异地备份(强烈建议)

VPS 挂了备份也没了 —— 把 `/backup/ad-spy-tool/` 同步到 S3 / Backblaze / 另一台机器:

```bash
# 示例:rclone 同步到 S3 兼容存储(Backblaze B2 / R2)
rclone copy /backup/ad-spy-tool/ b2:my-bucket/ad-spy-tool/ --max-age 7d
```

加进同一个 cron(3:30 跑同步)。

### 3.3 恢复

```bash
pm2 stop ad-spy-tool
cp /backup/ad-spy-tool/app-2026-05-20.db ~/ad-spy-tool/server/data/app.db
pm2 start ad-spy-tool
```

---

## 4. 故障排查

### 4.1 服务起不来

```bash
pm2 logs ad-spy-tool --err --lines 50
```

常见错:
- **`Error: Cannot find module`** → 没装依赖,跑 `npm install` 和 `npm install --prefix server`
- **`SQLITE_CANTOPEN`** → `server/data/` 目录权限不对,`chmod 755 server/data`
- **`EADDRINUSE :3001`** → 端口被占,`lsof -i :3001` 看是谁

### 4.2 实时进度不动(SSE 卡住)

如果 Tasks/快照页面进度条不动但服务器在跑,八成是 nginx 没关 buffering。检查:

```bash
grep -A 5 "stream" /etc/nginx/sites-enabled/ad-spy-tool
# 应能看到 proxy_buffering off;
```

没有的话拿仓库里的 `nginx.example.conf` 对一遍。

### 4.3 重启后所有人都得重新登录

意料之外的话:
```bash
ls -la ~/ad-spy-tool/server/data/
# 应该有 .session-secret 和 app.db
# 如果没有 .session-secret 说明启动有问题,看 pm2 logs
```

### 4.4 登录提示 "尝试过于频繁"

正常防爆破限流(5 次/分钟/IP),等 1 分钟。如果你自己被锁了:
```bash
pm2 restart ad-spy-tool    # 重启清空内存限流计数(session 不丢,因为存 SQLite)
```

### 4.5 Shopify 快照大量失败

VPS IP 被 Cloudflare 拦了。临时方案:
```bash
# 看 pm2 logs 里 [task] snapshot 行,如果全是 failed 这是平台拦
# 解决:换 VPS IP / 加代理 / 给 shopifyWorker 加重试逻辑
```

### 4.6 LLM 调用突然全 fail

- Gemini:国内 IP 直连屏蔽 → 必须挂代理,或换成 DeepSeek
- DeepSeek:充值用完 → 平台余额页查
- OpenAI:同 Gemini,且账号要绑信用卡

---

## 5. 升级 Node / Nginx / PM2

```bash
# Node 升级(LTS 大版本)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
pm2 update           # 让 PM2 在新 Node 上重新跑

# Nginx 配置改了之后
sudo nginx -t && sudo systemctl reload nginx

# certbot 证书自动续期(已是默认 cron,不用管)
sudo certbot renew --dry-run    # 想验证可手动跑
```

---

## 6. 不能往 git 里放的东西

`.gitignore` 已挡,但**手贱别加这些**:

- `server/data/` 整个目录(含 `app.db` + `.session-secret`)
- `.env` / `.env.local` / `server/.env`
- `logs/`
- 任何 `*.db` / `*.key` / `*.pem`

---

## 7. 紧急联系点

| 现象 | 第一步 |
|---|---|
| 网站打不开 | `pm2 logs ad-spy-tool --lines 50` |
| 数据库损坏 | 从 `/backup/ad-spy-tool/` 恢复最近一份 |
| 密码忘了 | 直接改 DB:`sqlite3 app.db "UPDATE users SET password_hash='$(node -e "require('bcryptjs').hash('newpass', 10).then(h => console.log(h))")' WHERE email='...'"` |
| 服务器 IP 被封 | 联系 VPS 商,或换一台 + 拷 `app.db` 过去 |
| HTTPS 证书过期 | `sudo certbot renew && sudo systemctl reload nginx` |
