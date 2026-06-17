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
        // Bind all interfaces: ShitalEco's nginx runs in a container on a
        // user-defined Docker network and reaches the host via that network's
        // gateway (e.g. 172.18.0.1), NOT loopback or docker0. Binding 0.0.0.0
        // ensures the app is reachable on whichever bridge gateway the proxy uses.
        HOSTNAME: '0.0.0.0',
        NEXT_TELEMETRY_DISABLED: '1',
      },
      error_file: '/var/log/pm2/anvaya-web-error.log',
      out_file: '/var/log/pm2/anvaya-web-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
