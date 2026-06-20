// Idempotent schema migration — creates the control-plane + per-region tables. Run per
// region cell: `DATABASE_URL=... tsx src/db/migrate.ts`. Uses raw SQL (no engine binary)
// so it runs anywhere a Postgres connection is available.

import pgPkg from 'pg';

const DDL = `
CREATE TABLE IF NOT EXISTS organisations (
  id varchar(64) PRIMARY KEY, name text NOT NULL, home_region varchar(4) NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'active', created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS circles (
  circle_id varchar(64) PRIMARY KEY, organisation_id varchar(64) NOT NULL,
  circle_type varchar(24) NOT NULL DEFAULT 'family', region varchar(4) NOT NULL, created_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS persons (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  display_name text, legal_first_name text, surname text, marital_name text,
  mobile varchar(32), preferred_language varchar(12),
  attributes jsonb NOT NULL DEFAULT '{}', created_at bigint NOT NULL, updated_at bigint NOT NULL
);
ALTER TABLE persons ADD COLUMN IF NOT EXISTS mobile varchar(32);
ALTER TABLE persons ADD COLUMN IF NOT EXISTS preferred_language varchar(12);
CREATE TABLE IF NOT EXISTS memberships (
  id varchar(80) PRIMARY KEY, person_id varchar(64) NOT NULL, circle_id varchar(64) NOT NULL,
  role varchar(24) NOT NULL, scope text[] NOT NULL, relationship varchar(32), since bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id varchar(64) PRIMARY KEY, organisation_id varchar(64) NOT NULL, person_id varchar(64),
  username varchar(160) NOT NULL UNIQUE, email varchar(200) NOT NULL, password_hash text NOT NULL,
  display_name text, region varchar(4) NOT NULL, must_change_password boolean NOT NULL DEFAULT false,
  created_at bigint NOT NULL, last_login bigint
);
CREATE TABLE IF NOT EXISTS connections (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  provider_id varchar(64) NOT NULL, kind varchar(32) NOT NULL, auth_kind varchar(16) NOT NULL,
  credentials_ref text, config jsonb NOT NULL DEFAULT '{}', sync_mode varchar(24) NOT NULL DEFAULT 'on_demand',
  sync_interval_minutes bigint, last_synced_at bigint, last_sync_status varchar(16),
  status varchar(24) NOT NULL DEFAULT 'active', created_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id varchar(64) PRIMARY KEY, region varchar(4) NOT NULL, entity varchar(80) NOT NULL,
  operation varchar(16) NOT NULL, row_id varchar(80) NOT NULL, before_hash text, after_hash text,
  prev_entry_hash text, entry_hash text NOT NULL, changed_by varchar(64) NOT NULL, changed_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  person_id varchar(64), category varchar(48) NOT NULL, type varchar(48) NOT NULL,
  title text NOT NULL, data jsonb NOT NULL DEFAULT '{}', created_by varchar(64) NOT NULL,
  created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS records_circle_idx ON records (circle_id);
CREATE INDEX IF NOT EXISTS records_circle_type_idx ON records (circle_id, category, type);
ALTER TABLE records ADD COLUMN IF NOT EXISTS status varchar(16) NOT NULL DEFAULT 'current';
ALTER TABLE records ADD COLUMN IF NOT EXISTS version bigint NOT NULL DEFAULT 1;
ALTER TABLE records ADD COLUMN IF NOT EXISTS supersedes_id varchar(64);
ALTER TABLE records ADD COLUMN IF NOT EXISTS valid_from bigint;
ALTER TABLE records ADD COLUMN IF NOT EXISTS valid_to bigint;
ALTER TABLE records ADD COLUMN IF NOT EXISTS country varchar(4);
ALTER TABLE records ADD COLUMN IF NOT EXISTS zone varchar(16);
ALTER TABLE records ADD COLUMN IF NOT EXISTS entity_id varchar(64);
CREATE TABLE IF NOT EXISTS user_accounts (
  user_id varchar(64) NOT NULL, circle_id varchar(64) NOT NULL, organisation_id varchar(64) NOT NULL,
  person_id varchar(64) NOT NULL, region varchar(4) NOT NULL, label text NOT NULL,
  is_default boolean NOT NULL DEFAULT false, created_at bigint NOT NULL,
  PRIMARY KEY (user_id, circle_id)
);
CREATE INDEX IF NOT EXISTS user_accounts_user_idx ON user_accounts (user_id);
CREATE TABLE IF NOT EXISTS record_files (
  id varchar(64) PRIMARY KEY, record_id varchar(64) NOT NULL, circle_id varchar(64) NOT NULL,
  region varchar(4) NOT NULL, name text NOT NULL, mime varchar(120) NOT NULL, size bigint NOT NULL,
  data_base64 text NOT NULL, created_by varchar(64) NOT NULL, created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS record_files_record_idx ON record_files (record_id);
`;

export async function migrate(connectionString: string): Promise<void> {
  const client = new pgPkg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(DDL);
  } finally {
    await client.end();
  }
}

// Direct invocation: migrate the DATABASE_URL given in env.
if (require.main === module) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  migrate(url).then(
    () => { console.log('migration complete'); process.exit(0); },
    (err) => { console.error(err); process.exit(1); },
  );
}
