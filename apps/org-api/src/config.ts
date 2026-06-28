// Runtime configuration for org.anvaya.one (the Organisation governance platform). It owns a single
// control-plane Postgres (the governed catalogue + governance rules + dedapi keys + org users) — it
// does NOT hold any family personal data; that stays in me.anvaya's per-country cells. Secrets come
// from env (a vault in production), never hardcoded.

export interface OrgConfig {
  port: number;
  /** Signs the org-admin session cookie. Rotate to invalidate all sessions. */
  sessionSecret: string;
  /** The Organisation platform's own Postgres (governed catalogue + rules + keys + users). */
  databaseUrl: string;
  /** Allowed admin-console origins for CORS (credentials are cookies). */
  appOrigins: string[];
  /** Provenance label stamped on served guidance. */
  governedBy: string;
}

export function loadConfig(): OrgConfig {
  const databaseUrl = process.env.ORG_DATABASE_URL ?? process.env.DATABASE_URL ?? '';
  return {
    port: Number(process.env.ORG_PORT ?? process.env.PORT ?? 4100),
    sessionSecret: process.env.ORG_SESSION_SECRET ?? process.env.SESSION_SECRET ?? 'org-anvaya-dev-secret',
    databaseUrl,
    appOrigins: (process.env.ORG_APP_BASE ?? 'https://org.anvaya.one').split(',').map((s) => s.trim()).filter(Boolean),
    governedBy: process.env.ORG_GOVERNED_BY ?? 'org.anvaya.one',
  };
}
