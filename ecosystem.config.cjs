// PM2 process manager 配置 —— Mac / Linux 通用
// 用法:
//   npm run pm2:start    构建 client + 启动 daemon
//   npm run pm2:logs     看实时日志
//   npm run pm2:reload   构建 + 零停机重启
//   npm run pm2:stop     停服务
//   pm2 startup          (一次性)注册到系统,机器重启后自动拉起
//   pm2 save             (一次性)保存当前进程列表到启动脚本
module.exports = {
  apps: [
    {
      name: 'ad-spy-tool',
      script: 'server/index.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};

// 防止 logs 塞满磁盘 —— 部署后在 VPS 一次性配置:
//   pm2 install pm2-logrotate
//   pm2 set pm2-logrotate:max_size 10M
//   pm2 set pm2-logrotate:retain 14
//   pm2 set pm2-logrotate:compress true
//   pm2 set pm2-logrotate:rotateInterval '0 0 * * *'
