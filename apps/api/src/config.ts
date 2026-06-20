// Runtime configuration. Region-aware: each region cell has its own Postgres + Neo4j.
// MVP can run a single cell (IN); add UK/US by supplying their DATABASE_URL_<REGION> +
// NEO4J_<REGION>_* env. Secrets/credentials are read from env (a vault in production),
// never hardcoded.

import type { RegionCode } from '@anvaya/contracts';

export interface RegionDbConfig {
  region: RegionCode;
  postgresUrl: string;
  neo4j: { uri: string; user: string; password: string } | null;
}

export interface AppConfig {
  port: number;
  sessionSecret: string;
  /** Region cells available to this deployment (at least the home region). */
  regions: RegionDbConfig[];
  /** Default home region for new tenants when not specified. */
  defaultRegion: RegionCode;
  /**
   * Control-plane (Common) DB — global identity (users) + account→country routing
   * (user_accounts), owned by Anvaya One Fabric. Distinct from the per-country cells.
   * Falls back to DATABASE_URL so a single-DB deployment keeps working until the Common
   * DB is provisioned.
   */
  commonUrl: string | null;
}

function regionFromEnv(region: RegionCode): RegionDbConfig | null {
  // Single-box deployment: one Postgres + Neo4j back ALL regions, rows tagged by the
  // `region` column. A region uses its own DATABASE_URL_<REGION> if supplied (a real
  // physical cell), else falls back to the shared DATABASE_URL — so IN/UK/US all work on
  // one DB until cells are physically split (then just set the per-region URLs).
  const url = process.env[`DATABASE_URL_${region}`] ?? process.env.DATABASE_URL;
  if (!url) return null;
  const uri = process.env[`NEO4J_URI_${region}`] ?? process.env.NEO4J_URI;
  const user = process.env[`NEO4J_USER_${region}`] ?? process.env.NEO4J_USER;
  const password = process.env[`NEO4J_PASSWORD_${region}`] ?? process.env.NEO4J_PASSWORD;
  return {
    region,
    postgresUrl: url,
    neo4j: uri && user && password ? { uri, user, password } : null,
  };
}

export function loadConfig(): AppConfig {
  const defaultRegion = (process.env.DEFAULT_REGION as RegionCode) ?? 'IN';
  const regions = (['IN', 'UK', 'US'] as RegionCode[])
    .map(regionFromEnv)
    .filter((r): r is RegionDbConfig => r !== null);
  return {
    port: Number(process.env.PORT ?? 4000),
    sessionSecret: process.env.SESSION_SECRET ?? 'dev-insecure-session-secret-change-me',
    regions,
    defaultRegion,
    commonUrl: process.env.COMMON_DATABASE_URL ?? process.env.DATABASE_URL ?? null,
  };
}
