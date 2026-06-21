// Idempotent schema migration — split into the CONTROL-PLANE (Common) schema and the
// per-country (region cell) schema, matching the architecture: Anvaya One Fabric owns the
// Common DB (global identity + account→country routing); each One Fabric <country> owns its
// country DB (all personal data). Run per target:
//   COMMON_DATABASE_URL=...   → migrateCommon   (users, user_accounts)
//   DATABASE_URL_UK=...       → migrateRegion   (organisations, circles, persons, records …)
// Uses raw SQL (no engine binary) so it runs anywhere a Postgres connection is available.
// Single-DB deployments (only DATABASE_URL) get BOTH schemas on the one database.

import pgPkg from 'pg';

// --- CONTROL-PLANE (Common DB): global identity + account→country routing. No personal data.
const COMMON_DDL = `
CREATE TABLE IF NOT EXISTS users (
  id varchar(64) PRIMARY KEY, organisation_id varchar(64) NOT NULL, person_id varchar(64),
  username varchar(160) NOT NULL UNIQUE, email varchar(200) NOT NULL, password_hash text NOT NULL,
  display_name text, region varchar(4) NOT NULL, must_change_password boolean NOT NULL DEFAULT false,
  created_at bigint NOT NULL, last_login bigint
);
CREATE TABLE IF NOT EXISTS user_accounts (
  user_id varchar(64) NOT NULL, circle_id varchar(64) NOT NULL, organisation_id varchar(64) NOT NULL,
  person_id varchar(64) NOT NULL, region varchar(4) NOT NULL, label text NOT NULL,
  is_default boolean NOT NULL DEFAULT false, created_at bigint NOT NULL,
  PRIMARY KEY (user_id, circle_id)
);
CREATE INDEX IF NOT EXISTS user_accounts_user_idx ON user_accounts (user_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by varchar(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at bigint;
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'active';
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS created_by varchar(64);
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS updated_at bigint;
-- Mandatory common fields: backfill existing NULLs, then enforce NOT NULL.
UPDATE users SET created_by='system' WHERE created_by IS NULL;
UPDATE users SET updated_by=COALESCE(created_by,'system') WHERE updated_by IS NULL;
UPDATE users SET updated_at=created_at WHERE updated_at IS NULL;
ALTER TABLE users ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE users ALTER COLUMN updated_by SET NOT NULL;
ALTER TABLE users ALTER COLUMN updated_at SET NOT NULL;
UPDATE user_accounts SET created_by='system' WHERE created_by IS NULL;
UPDATE user_accounts SET updated_by=COALESCE(created_by,'system') WHERE updated_by IS NULL;
UPDATE user_accounts SET updated_at=created_at WHERE updated_at IS NULL;
ALTER TABLE user_accounts ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE user_accounts ALTER COLUMN updated_by SET NOT NULL;
ALTER TABLE user_accounts ALTER COLUMN updated_at SET NOT NULL;
`;

// --- PER-COUNTRY (region cell): all personal data. Lives only in its home-country DB.
const REGION_DDL = `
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
CREATE INDEX IF NOT EXISTS records_entity_idx ON records (entity_id);
CREATE TABLE IF NOT EXISTS record_files (
  id varchar(64) PRIMARY KEY, record_id varchar(64) NOT NULL, circle_id varchar(64) NOT NULL,
  region varchar(4) NOT NULL, name text NOT NULL, mime varchar(120) NOT NULL, size bigint NOT NULL,
  data_base64 text NOT NULL, created_by varchar(64) NOT NULL, created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS record_files_record_idx ON record_files (record_id);
-- Standard audit/lifecycle columns on every personal entity table (createdBy/updatedBy +
-- status to manage old/current). Additive + idempotent.
ALTER TABLE organisations ADD COLUMN IF NOT EXISTS created_by varchar(64);
ALTER TABLE organisations ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE circles ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'active';
ALTER TABLE circles ADD COLUMN IF NOT EXISTS created_by varchar(64);
ALTER TABLE circles ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE circles ADD COLUMN IF NOT EXISTS updated_at bigint;
ALTER TABLE persons ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'active';
ALTER TABLE persons ADD COLUMN IF NOT EXISTS created_by varchar(64);
ALTER TABLE persons ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'active';
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS created_by varchar(64);
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS created_at bigint;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS updated_at bigint;
ALTER TABLE connections ADD COLUMN IF NOT EXISTS created_by varchar(64);
ALTER TABLE connections ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE connections ADD COLUMN IF NOT EXISTS updated_at bigint;
ALTER TABLE records ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE records ADD COLUMN IF NOT EXISTS compliance text[];
ALTER TABLE persons ADD COLUMN IF NOT EXISTS compliance text[];
ALTER TABLE record_files ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'active';
ALTER TABLE record_files ADD COLUMN IF NOT EXISTS updated_by varchar(64);
ALTER TABLE record_files ADD COLUMN IF NOT EXISTS updated_at bigint;
-- Mandatory common fields on every personal entity: backfill existing NULLs, then NOT NULL.
UPDATE organisations SET created_by='system' WHERE created_by IS NULL;
UPDATE organisations SET updated_by=COALESCE(created_by,'system') WHERE updated_by IS NULL;
ALTER TABLE organisations ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE organisations ALTER COLUMN updated_by SET NOT NULL;
UPDATE circles SET created_by='system' WHERE created_by IS NULL;
UPDATE circles SET updated_by=COALESCE(created_by,'system') WHERE updated_by IS NULL;
UPDATE circles SET updated_at=created_at WHERE updated_at IS NULL;
ALTER TABLE circles ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE circles ALTER COLUMN updated_by SET NOT NULL;
ALTER TABLE circles ALTER COLUMN updated_at SET NOT NULL;
UPDATE persons SET created_by='system' WHERE created_by IS NULL;
UPDATE persons SET updated_by=COALESCE(created_by,'system') WHERE updated_by IS NULL;
ALTER TABLE persons ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE persons ALTER COLUMN updated_by SET NOT NULL;
UPDATE memberships SET created_by='system' WHERE created_by IS NULL;
UPDATE memberships SET updated_by=COALESCE(created_by,'system') WHERE updated_by IS NULL;
UPDATE memberships SET created_at=since WHERE created_at IS NULL;
UPDATE memberships SET updated_at=COALESCE(created_at, since) WHERE updated_at IS NULL;
ALTER TABLE memberships ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE memberships ALTER COLUMN updated_by SET NOT NULL;
ALTER TABLE memberships ALTER COLUMN created_at SET NOT NULL;
ALTER TABLE memberships ALTER COLUMN updated_at SET NOT NULL;
UPDATE connections SET created_by='system' WHERE created_by IS NULL;
UPDATE connections SET updated_by=COALESCE(created_by,'system') WHERE updated_by IS NULL;
UPDATE connections SET updated_at=created_at WHERE updated_at IS NULL;
ALTER TABLE connections ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE connections ALTER COLUMN updated_by SET NOT NULL;
ALTER TABLE connections ALTER COLUMN updated_at SET NOT NULL;
UPDATE records SET updated_by=created_by WHERE updated_by IS NULL;
ALTER TABLE records ALTER COLUMN updated_by SET NOT NULL;
UPDATE record_files SET updated_by=created_by WHERE updated_by IS NULL;
UPDATE record_files SET updated_at=created_at WHERE updated_at IS NULL;
ALTER TABLE record_files ALTER COLUMN updated_by SET NOT NULL;
ALTER TABLE record_files ALTER COLUMN updated_at SET NOT NULL;
`;

// --- PER-FABRIC configuration management (data sources + their typed config entries).
// Applied to EVERY fabric DB: the Common DB (Main/gateway fabric) and each country cell.
const CONFIG_DDL = `
-- Transition: an earlier build created a different 'settings' shape (key PK, no source_id).
-- Drop it ONLY if it predates the data-source model (it held no live config). Idempotent:
-- once the new table exists (has source_id) this never fires.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='settings')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='settings' AND column_name='source_id') THEN
    DROP TABLE settings;
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS data_sources (
  id varchar(64) PRIMARY KEY, kind varchar(64) NOT NULL, name text NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'active', updated_by varchar(64) NOT NULL, updated_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id varchar(160) PRIMARY KEY, source_id varchar(64) NOT NULL, key varchar(64) NOT NULL,
  value_envelope jsonb NOT NULL, secret boolean NOT NULL DEFAULT true,
  status varchar(24) NOT NULL DEFAULT 'active', updated_by varchar(64) NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS settings_source_idx ON settings (source_id);
CREATE TABLE IF NOT EXISTS catalog_entities (
  id varchar(64) PRIMARY KEY, name varchar(64) NOT NULL, label text NOT NULL, description text,
  sequence bigint NOT NULL DEFAULT 0, status varchar(24) NOT NULL DEFAULT 'active',
  updated_by varchar(64) NOT NULL, updated_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS catalog_fields (
  id varchar(160) PRIMARY KEY, entity_id varchar(64) NOT NULL, name varchar(64) NOT NULL, label text NOT NULL,
  data_type varchar(24) NOT NULL DEFAULT 'string', control_type varchar(32) NOT NULL DEFAULT 'text',
  validation_pattern_id varchar(64), category varchar(16) NOT NULL DEFAULT 'primary',
  required boolean NOT NULL DEFAULT false, read_only boolean NOT NULL DEFAULT false,
  is_primary_key boolean NOT NULL DEFAULT false, is_foreign_key boolean NOT NULL DEFAULT false,
  is_unique boolean NOT NULL DEFAULT false, fk_entity_id varchar(64),
  security_level varchar(24) NOT NULL DEFAULT 'personal', info text, default_value text,
  options jsonb NOT NULL DEFAULT '[]', control_options jsonb NOT NULL DEFAULT '{}',
  sequence bigint NOT NULL DEFAULT 0, status varchar(24) NOT NULL DEFAULT 'active',
  updated_by varchar(64) NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS catalog_fields_entity_idx ON catalog_fields (entity_id);
CREATE TABLE IF NOT EXISTS validation_patterns (
  id varchar(64) PRIMARY KEY, name text NOT NULL, pattern text NOT NULL, example text,
  message text NOT NULL, message_i18n jsonb NOT NULL DEFAULT '{}',
  status varchar(24) NOT NULL DEFAULT 'active', updated_by varchar(64) NOT NULL, updated_at bigint NOT NULL
);
`;

// Country-SPECIFIC validation-pattern seed. Each fabric gets shared patterns PLUS its own
// country patterns (postal code / phone / national id differ per country); the same id (e.g.
// vp_postcode) carries the country-correct regex in each fabric. System seeds are fully
// managed here (replaced on each migrate); admin-authored patterns (updated_by ≠ 'system')
// are preserved. Scope: 'COMMON' for the gateway/Common, or a region for a cell.
type SeedScope = 'COMMON' | 'IN' | 'UK' | 'US';
const PHONE: Record<SeedScope, [string, string]> = {
  COMMON: ['^[+]?[0-9 ()-]{6,20}$', '+44 20 7946 0958'],
  IN: ['^(\\+?91[- ]?)?[6-9]\\d{9}$', '+91 98765 43210'],
  UK: ['^(\\+?44[- ]?)?0?[1-9]\\d{8,9}$', '+44 20 7946 0958'],
  US: ['^(\\+?1[- ]?)?\\(?\\d{3}\\)?[- ]?\\d{3}[- ]?\\d{4}$', '(555) 123-4567'],
};
const POSTCODE: Record<SeedScope, [string, string, string]> = {
  COMMON: ['^[A-Za-z0-9 -]{3,10}$', 'SW1A 1AA', 'Enter a valid postal code'],
  IN: ['^\\d{6}$', '560001', 'Enter a 6-digit PIN code'],
  UK: ['^[A-Za-z]{1,2}\\d[A-Za-z\\d]? ?\\d[A-Za-z]{2}$', 'SW1A 1AA', 'Enter a valid UK postcode'],
  US: ['^\\d{5}(-\\d{4})?$', '94105', 'Enter a valid ZIP code'],
};
// Patterns shared by every fabric.
const SHARED: Array<[string, string, string, string, string]> = [
  ['vp_text', 'Text (max 256)', '^[\\s\\S]{0,256}$', '', 'Up to 256 characters'],
  ['vp_textarea', 'Long text (max 2000)', '^[\\s\\S]{0,2000}$', '', 'Up to 2000 characters'],
  ['vp_date', 'Date (YYYY-MM-DD)', '^\\d{4}-\\d{2}-\\d{2}$', 'YYYY-MM-DD', 'Enter a valid date'],
  ['vp_email', 'Email address', '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$', 'name@example.com', 'Enter a valid email address'],
  ['vp_passport', 'Passport number', '^[A-Za-z0-9]{6,9}$', '123456789', 'Enter a valid passport number'],
  ['vp_account', 'Account number', '^[A-Za-z0-9-]{1,34}$', '12345678', 'Enter a valid account number'],
  ['vp_mrz', 'Machine-readable zone', '^[A-Z0-9<\\s]{0,200}$', '', 'Enter the MRZ'],
  ['vp_reg', 'Registration mark', '^[A-Za-z0-9 -]{1,20}$', 'AB12 CDE', 'Enter a valid registration'],
  ['vp_vin', 'VIN / chassis', '^[A-HJ-NPR-Za-hj-npr-z0-9]{11,17}$', '1HGCM82633A004352', 'Enter a valid VIN'],
  ['vp_money', 'Amount', '^[0-9][0-9.,]*$', '1000.00', 'Enter a valid amount'],
];
// Country-only patterns (national ids, banking codes).
const REGION_ONLY: Record<SeedScope, Array<[string, string, string, string, string]>> = {
  COMMON: [],
  IN: [
    ['vp_pan', 'PAN (India)', '^[A-Z]{5}[0-9]{4}[A-Z]$', 'AAAAA9999A', 'Enter a valid PAN (AAAAA9999A)'],
    ['vp_aadhaar', 'Aadhaar', '^\\d{4}\\s?\\d{4}\\s?\\d{4}$', '1234 5678 9012', 'Enter a 12-digit Aadhaar'],
    ['vp_ifsc', 'IFSC code', '^[A-Z]{4}0[A-Z0-9]{6}$', 'HDFC0001234', 'Enter a valid IFSC code'],
  ],
  UK: [
    ['vp_ni', 'NI number (UK)', '^[A-Za-z]{2}\\d{6}[A-Da-d]$', 'QQ123456C', 'Enter a valid NI number'],
    ['vp_sortcode', 'Sort code (UK)', '^\\d{2}-?\\d{2}-?\\d{2}$', '12-34-56', 'Enter a valid sort code'],
  ],
  US: [
    ['vp_ssn', 'SSN (US)', '^\\d{3}-?\\d{2}-?\\d{4}$', '123-45-6789', 'Enter a 9-digit SSN'],
    ['vp_routing', 'Routing number (US)', '^\\d{9}$', '021000021', 'Enter a 9-digit routing number'],
  ],
};
const esc = (s: string) => s.replace(/'/g, "''");
function patternSeedSql(scope: SeedScope): string {
  const rows: Array<[string, string, string, string, string]> = [
    ...SHARED,
    ['vp_phone', 'Phone number', PHONE[scope][0], PHONE[scope][1], 'Enter a valid phone number'],
    ['vp_postcode', POSTCODE[scope][1] === '560001' ? 'PIN code (India)' : POSTCODE[scope][2].replace('Enter a valid ', '').replace('Enter a ', ''), POSTCODE[scope][0], POSTCODE[scope][1], POSTCODE[scope][2]],
    ...REGION_ONLY[scope],
  ];
  const values = rows.map(([id, name, pat, ex, msg]) => `('${id}','${esc(name)}','${esc(pat)}','${esc(ex)}','${esc(msg)}','system',0)`).join(',\n ');
  // Replace the system-managed seed for this fabric, preserving admin-authored patterns.
  return `DELETE FROM validation_patterns WHERE updated_by='system';
INSERT INTO validation_patterns (id,name,pattern,example,message,updated_by,updated_at) VALUES
 ${values}
ON CONFLICT (id) DO NOTHING;
`;
}

async function run(connectionString: string, ddl: string): Promise<void> {
  const client = new pgPkg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(ddl);
  } finally {
    await client.end();
  }
}

/** Control-plane schema (Common DB): global identity + account routing + the Main fabric's
 *  own data-source configuration + shared validation patterns. */
export async function migrateCommon(connectionString: string): Promise<void> {
  await run(connectionString, COMMON_DDL + CONFIG_DDL + patternSeedSql('COMMON'));
}

/** Per-country schema (a region cell DB): personal data + that cell's config + its
 *  COUNTRY-SPECIFIC validation patterns. */
export async function migrateRegion(connectionString: string, region: 'IN' | 'UK' | 'US'): Promise<void> {
  await run(connectionString, REGION_DDL + CONFIG_DDL + patternSeedSql(region));
}

/** Apply ALL schemas to one DB — used by single-DB deployments (shared patterns). */
export async function migrate(connectionString: string): Promise<void> {
  await run(connectionString, COMMON_DDL + REGION_DDL + CONFIG_DDL + patternSeedSql('COMMON'));
}

// Direct invocation: migrate the Common DB + every configured region cell. With only
// DATABASE_URL set, common + all regions resolve to the same DB (both schemas applied once).
if (require.main === module) {
  const base = process.env.DATABASE_URL;
  const commonUrl = process.env.COMMON_DATABASE_URL ?? base;
  const regionUrls = ['IN', 'UK', 'US']
    .map((r) => process.env[`DATABASE_URL_${r}`] ?? base)
    .filter((u): u is string => Boolean(u));
  if (!commonUrl && regionUrls.length === 0) {
    console.error('Set COMMON_DATABASE_URL and/or DATABASE_URL[_IN|_UK|_US]');
    process.exit(1);
  }
  void regionUrls;
  (async () => {
    if (commonUrl) await migrateCommon(commonUrl);
    // Group regions by their DB URL so each DEDICATED cell DB gets its COUNTRY-SPECIFIC
    // patterns, while shared/single-DB modes get the generic (COMMON) set (one DB can't hold
    // three different country pattern sets).
    const byUrl = new Map<string, ('IN' | 'UK' | 'US')[]>();
    for (const r of ['IN', 'UK', 'US'] as const) {
      const u = process.env[`DATABASE_URL_${r}`] ?? base;
      if (u) byUrl.set(u, [...(byUrl.get(u) ?? []), r]);
    }
    for (const [u, rs] of byUrl) {
      if (u === commonUrl) await run(u, REGION_DDL + CONFIG_DDL); // shares Common → keep COMMON patterns
      else if (rs.length === 1) await migrateRegion(u, rs[0]!); // dedicated cell → country-specific
      else await run(u, REGION_DDL + CONFIG_DDL + patternSeedSql('COMMON')); // shared by many → generic
    }
    console.log('migration complete');
    process.exit(0);
  })().catch((err) => { console.error(err); process.exit(1); });
}
