#!/bin/bash
# Ad Spy Tool — 服务器一键更新脚本
# 用法:在服务器上 cd 到项目根目录,运行 ./deploy.sh
set -euo pipefail

cd "$(dirname "$0")"

echo "▸ 拉取最新代码..."
git fetch --all --prune
git reset --hard origin/$(git rev-parse --abbrev-ref HEAD)

echo "▸ 装依赖(如有变化)..."
npm install
npm install --prefix server
npm install --prefix client

echo "▸ 构建前端..."
npm run build

echo "▸ PM2 零停机重启..."
pm2 reload ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs

echo "✓ 部署完成 — $(date)"
pm2 status
