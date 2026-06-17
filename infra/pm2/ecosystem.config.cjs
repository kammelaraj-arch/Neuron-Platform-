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
      // CI ships the standalone tree to /var/www/anvaya, so the server sits at
      // apps/web/server.js (with node_modules at the root).
      args: 'apps/web/server.js',
      cwd: '/var/www/anvaya',
      // Single fork instance + loopback bind — gentle on the shared 2 GB box.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        // Bind the docker0 gateway, not loopback: ShitalEco's nginx runs in a
        // container and reaches host services at 172.17.0.1 (not the container's
        // own 127.0.0.1). Not exposed on the public IP.
        HOSTNAME: '172.17.0.1',
        NEXT_TELEMETRY_DISABLED: '1',
      },
      error_file: '/var/log/pm2/anvaya-web-error.log',
      out_file: '/var/log/pm2/anvaya-web-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
