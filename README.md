# Ad Spy Tool

Meta Ad Library 广告情报工具 — Elandmake Team。多数据源(SearchApi.io + Meta 官方)的竞品广告搜索、分组、收藏与统计平台。

## 开发模式(本机)

```bash
npm run install:all     # 装所有依赖(根 + server + client)
npm run dev             # Vite 5173(前端 HMR) + Express 3001(API)
```

打开 http://localhost:5173 → 进 **Settings** 填 API Key → 回首页搜索。

---

## 生产部署 · Linux 云服务器(团队常驻)

形态:Express 在 3001 同时服务 `client/dist/` 静态文件 + `/api/*`,PM2 守护进程,Nginx 反代加 HTTPS 和 Basic Auth。

**整体架构**:
```
Internet → :443 Nginx (TLS + Basic Auth) → 127.0.0.1:3001 Express (PM2 daemon)
```

### 0. 选服务器

任何 Ubuntu 22.04+ / Debian 12+ 都行。规模建议:
- **最小**:1 vCPU / 1GB RAM(够 10 人团队)
- 海外节点(到 SearchApi.io 延迟低、无 GFW):DigitalOcean / Vultr / Hetzner / Linode 任一,$5-10/月
- 域名:从 Namecheap / Cloudflare 买,DNS A 记录指向服务器 IP

### 1. 一次性环境(服务器上)

```bash
# Node 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs git nginx
sudo npm install -g pm2

# 防火墙(只开 22/80/443,3001 不对外)
sudo ufw allow 22 && sudo ufw allow 80 && sudo ufw allow 443
sudo ufw enable

# HTTPS 证书工具
sudo apt-get install -y certbot python3-certbot-nginx
```

### 2. 拉代码 + 跑起来

```bash
cd /opt
sudo git clone https://github.com/<your-repo>/ad-spy-tool.git
sudo chown -R $USER:$USER ad-spy-tool
cd ad-spy-tool

npm run install:all
npm run pm2:start       # build + 起 daemon(端口 3001,只听本地)

# 验内部能通
curl http://localhost:3001/api/health
```

### 3. Nginx 反代 + HTTPS

```bash
sudo cp nginx.example.conf /etc/nginx/sites-available/ad-spy-tool
sudo sed -i 's/your-domain\.com/真实域名/g' /etc/nginx/sites-available/ad-spy-tool
sudo ln -s /etc/nginx/sites-available/ad-spy-tool /etc/nginx/sites-enabled/

# Let's Encrypt 自动签证书 + 改写 nginx 配置启用 HTTPS
sudo certbot --nginx -d 真实域名

sudo nginx -t && sudo systemctl reload nginx
```

### 4. 锁住:Basic Auth

```bash
sudo apt-get install -y apache2-utils
# 第一个用户(用 -c 创建文件)
sudo htpasswd -c /etc/nginx/.htpasswd-ad-spy alice
# 加其他成员(不要再用 -c,会清空原文件)
sudo htpasswd /etc/nginx/.htpasswd-ad-spy bob
sudo systemctl reload nginx
```

完成。打开 `https://你的域名` → 弹账号密码 → 进入工具 → Settings 填 SearchApi.io Key → 开搜。

### 5. 开机自启

```bash
pm2 startup            # 输出一行 sudo 命令,照着执行
pm2 save               # 保存当前进程列表
```

服务器重启后 PM2 会自动把 ad-spy-tool 拉起来。

---

## 后续更新

本地推 git → 服务器一条命令:

```bash
cd /opt/ad-spy-tool && ./deploy.sh
```

`deploy.sh` 干这些:`git pull` → `npm install` → `npm run build` → `pm2 reload --update-env`。零停机。

---

## PM2 常用命令

```bash
npm run pm2:status      # 看运行状态
npm run pm2:logs        # 实时日志(Ctrl+C 退出)
npm run pm2:reload      # build + 零停机重启
npm run pm2:stop        # 停服务
pm2 monit               # 全屏监控(CPU/内存/日志)
```

日志在 `logs/out.log` 和 `logs/error.log`。

---

## 数据源

### SearchApi.io(推荐 · 主用)

注册 https://searchapi.io → 拿 API Key → Settings 页填入。Developer 档 $40/月 = 1 万次搜索。覆盖 US/EU/UK 商业广告 + 富数据(图片/CTA/落地页 URL)。**每个团队成员各自在浏览器填 Key**(localStorage 隔离),也可全员共用一个 Key(超配额会限速)。

### Meta 官方 Ad Library API(备用)

仅 EU/UK 商业广告有完整数据,US 只覆盖政治广告。

1. 注册 https://developers.facebook.com → 创建应用 → Graph API Explorer 生成 Access Token
2. Settings 页切换数据源到 Meta,粘贴 Token

---

## 目录结构

```
ad-spy-tool/
├── server/                    # Node.js Express(API + 静态文件)
│   ├── index.js               # 入口
│   ├── routes/                # /api/ads /api/searchapi/ads /api/img
│   ├── middleware/            # 限流、错误处理
│   └── .env.example           # 复制成 .env,填 PUBLIC_ORIGIN 等
├── client/                    # React + Vite + TS
│   ├── src/
│   │   ├── api/sources.ts     # 数据源 facade(SearchApi.io / Meta 切换)
│   │   ├── utils/landing.ts   # 落地页类型分类(独立站 / Amazon / ...)
│   │   ├── utils/grouping.ts  # 按广告主聚合
│   │   ├── i18n/              # zh/en 语言包
│   │   ├── components/        # PageHeader / AdCard / AdvertiserGroup / FilterPanel ...
│   │   └── pages/             # Search / Advertiser / Dashboard / Favorites / Settings
│   └── dist/                  # build 产物(prod 部署用)
├── ecosystem.config.cjs       # PM2 进程配置
├── nginx.example.conf         # Nginx 反代示例(拷到 /etc/nginx/sites-available/)
├── deploy.sh                  # 服务器一键更新
└── package.json               # 根脚本(dev / build / pm2:*)
```

---

## 功能清单

- ✅ 多数据源(SearchApi.io 主 + Meta 备),Settings 切换
- ✅ 关键词搜索 + 多维筛选(国家 / 平台 / 状态 / 媒体类型 / 落地页类型)
- ✅ 广告主监控(`/advertiser/:pageId`),AdCard 点广告主名直达
- ✅ 视图模式下拉:全部列表 / 按广告主分组 / 钻进单个广告主
- ✅ 落地页类型分类(🟢 独立站 / 🟠 Amazon / 其他 marketplace),分组视图左侧色条标识
- ✅ 数据统计(平台分布 / 投放时长 / TOP 广告主,Recharts)
- ✅ 收藏(localStorage) + CSV 导出(UTF-8 BOM,Excel 兼容,含富数据列)
- ✅ DPA / 视频广告自动识别 + 角标
- ✅ Server 图片代理(绕 Meta CDN 防盗链 + Amazon/Shopify CDN 白名单)
- ✅ i18n 中英切换
- ✅ 商业数据工具风 UI(Linear/Mixpanel 风,左侧 sidebar + Inter 字体 + 紧凑数据排版)
- ✅ 生产部署就绪(单进程 Express + PM2 + Nginx 反代 + HTTPS + Basic Auth)

## 已知行为

- **Key 浏览器隔离**:每个团队成员要在自己的浏览器 Settings 页填一次 Key(或共用一个)
- **SearchApi.io 单国家**:每次搜索只支持 1 个国家,多选国家时取第一个,FilterPanel 已标注
- **DPA 广告**:动态产品广告(`{{product.name}}` 模板)是 Meta 限制,Ad Library 截不到具体素材,卡片上紫色 DPA 徽章标识
- **未做**:LLM 文案分析(P5,PRD 标"未来迭代")
