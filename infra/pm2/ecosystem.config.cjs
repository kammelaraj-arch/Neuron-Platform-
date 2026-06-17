/**
 * PM2 ecosystem config for Anvaya web portal.
 * Usage:
 *   pm2 start infra/pm2/ecosystem.config.cjs
 *   pm2 reload anvaya-web --update-env
 *   pm2 save && pm2 startup
 */

module.exports = {
  apps: [
    {
      name: 'anvaya-web',
      script: 'node',
      args: 'apps/web/.next/standalone/server.js',
      cwd: '/var/www/anvaya',
      instances: 2,
      exec_mode: 'cluster',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        NEXT_TELEMETRY_DISABLED: '1',
      },
      error_file: '/var/log/pm2/anvaya-web-error.log',
      out_file: '/var/log/pm2/anvaya-web-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
