// Idempotent schema migration + governed seed for org.anvaya.one. Raw SQL (no engine binary) so it
// runs anywhere a Postgres connection is available. Run with ORG_DATABASE_URL set.

import pgPkg from 'pg';
import { GUIDANCE_SEED, guidanceSeedId, GUIDANCE_KIND_ORDER } from '@anvaya/contracts';

const DDL = `
CREATE TABLE IF NOT EXISTS org_users (
  id varchar(64) PRIMARY KEY, email varchar(200) NOT NULL UNIQUE, password_hash text NOT NULL,
  display_name text, role varchar(16) NOT NULL DEFAULT 'viewer', status varchar(24) NOT NULL DEFAULT 'active',
  created_by varchar(64) NOT NULL, created_at bigint NOT NULL, updated_at bigint NOT NULL, last_login bigint
);
CREATE TABLE IF NOT EXISTS guidance_catalog (
  id varchar(96) PRIMARY KEY, country varchar(4) NOT NULL, entity_type varchar(48) NOT NULL,
  kind varchar(16) NOT NULL, label text NOT NULL, url text, summary text,
  sequence bigint NOT NULL DEFAULT 0, governed_by varchar(48) NOT NULL DEFAULT 'org.anvaya.one',
  status varchar(24) NOT NULL DEFAULT 'active', updated_by varchar(64) NOT NULL,
  created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS guidance_catalog_lookup_idx ON guidance_catalog (country, entity_type, status);
CREATE TABLE IF NOT EXISTS governance_rules (
  id varchar(96) PRIMARY KEY, country varchar(4) NOT NULL, entity_type varchar(48) NOT NULL,
  rule_kind varchar(32) NOT NULL, config jsonb NOT NULL DEFAULT '{}', description text,
  status varchar(24) NOT NULL DEFAULT 'active', updated_by varchar(64) NOT NULL,
  created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS governance_rules_lookup_idx ON governance_rules (country, entity_type, status);
CREATE TABLE IF NOT EXISTS dedapi_keys (
  id varchar(64) PRIMARY KEY, name text NOT NULL, prefix varchar(64) NOT NULL UNIQUE,
  hashed_secret text NOT NULL, scopes text[] NOT NULL, region varchar(4),
  status varchar(16) NOT NULL DEFAULT 'active', created_by varchar(64) NOT NULL,
  created_at bigint NOT NULL, last_used_at bigint
);
CREATE TABLE IF NOT EXISTS audit_log (
  id varchar(64) PRIMARY KEY, entity varchar(80) NOT NULL, operation varchar(16) NOT NULL,
  row_id varchar(96) NOT NULL, before_hash text, after_hash text, prev_entry_hash text,
  entry_hash text NOT NULL, changed_by varchar(64) NOT NULL, changed_at bigint NOT NULL
);
`;

const esc = (s: string) => s.replace(/'/g, "''");

// Seed the governed guidance catalogue from the shared @anvaya/contracts reference (official links).
// Insert-missing only (ON CONFLICT DO NOTHING) so admin edits are never clobbered on re-migrate.
function guidanceSeedSql(now: number): string {
  const values = GUIDANCE_SEED.map((s) => {
    const id = guidanceSeedId(s);
    const seq = GUIDANCE_KIND_ORDER.indexOf(s.kind);
    const url = s.url ? `'${esc(s.url)}'` : 'NULL';
    const summary = s.summary ? `'${esc(s.summary)}'` : 'NULL';
    return `('${id}','${s.country}','${esc(s.entityType)}','${s.kind}','${esc(s.label)}',${url},${summary},${seq},'org.anvaya.one','active','system',${now},${now})`;
  }).join(',\n ');
  return `INSERT INTO guidance_catalog (id,country,entity_type,kind,label,url,summary,sequence,governed_by,status,updated_by,created_at,updated_at) VALUES
 ${values}
ON CONFLICT (id) DO NOTHING;
`;
}

export async function migrateOrg(connectionString: string, now: number = Date.now()): Promise<void> {
  const client = new pgPkg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(DDL);
    await client.query(guidanceSeedSql(now));
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  const url = process.env.ORG_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) { console.error('Set ORG_DATABASE_URL'); process.exit(1); }
  migrateOrg(url)
    .then(() => { console.log('org.anvaya.one migration complete'); process.exit(0); })
    .catch((err) => { console.error(err); process.exit(1); });
}
