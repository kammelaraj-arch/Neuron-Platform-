// Idempotent schema migration — split into the CONTROL-PLANE (Common) schema and the
// per-country (region cell) schema, matching the architecture: Anvaya One Fabric owns the
// Common DB (global identity + account→country routing); each One Fabric <country> owns its
// country DB (all personal data). Run per target:
//   COMMON_DATABASE_URL=...   → migrateCommon   (users, user_accounts)
//   DATABASE_URL_UK=...       → migrateRegion   (organisations, circles, persons, records …)
// Uses raw SQL (no engine binary) so it runs anywhere a Postgres connection is available.
// Single-DB deployments (only DATABASE_URL) get BOTH schemas on the one database.

import pgPkg from 'pg';
import { patternsForScope, type PatternScope } from '@anvaya/contracts';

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
-- Identity columns sealed at rest (email + display name); plaintext scrubbed on login migration.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_enc jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name_enc jsonb;
-- Internal account reference (stable, human-readable) — backfilled then made unique.
ALTER TABLE users ADD COLUMN IF NOT EXISTS account_ref varchar(24);
UPDATE users SET account_ref = 'ANV-'||upper(substr(md5(id||'ref'),1,10)) WHERE account_ref IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_account_ref_uidx ON users (account_ref);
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
-- Org-platform MOCK: a stand-in for the separate Organisation platform, served over the federation
-- API so the seam is real now. Repoint to org.Anvaya.one + drop this table when that platform lands.
CREATE TABLE IF NOT EXISTS org_mock (
  id varchar(64) PRIMARY KEY, name text NOT NULL, domains text[], sector text, country varchar(4),
  verified boolean NOT NULL DEFAULT true, created_at bigint NOT NULL
);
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
ALTER TABLE persons ADD COLUMN IF NOT EXISTS names_enc jsonb;
ALTER TABLE persons ADD COLUMN IF NOT EXISTS mobile varchar(32);
ALTER TABLE persons ADD COLUMN IF NOT EXISTS preferred_language varchar(12);
-- Country-specific profile id (region-prefixed) — backfilled then made unique per cell.
ALTER TABLE persons ADD COLUMN IF NOT EXISTS profile_ref varchar(24);
UPDATE persons SET profile_ref = region||'-'||upper(substr(md5(id),1,8)) WHERE profile_ref IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS persons_profile_ref_uidx ON persons (profile_ref);
-- De-duplication blind index of strong identifiers (national IDs / passport / licence).
CREATE TABLE IF NOT EXISTS identity_claims (
  id_key varchar(80) PRIMARY KEY, person_id varchar(64) NOT NULL, circle_id varchar(64) NOT NULL,
  region varchar(4) NOT NULL, kind varchar(32) NOT NULL, label text NOT NULL,
  created_by varchar(64) NOT NULL, created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS identity_claims_person_idx ON identity_claims (person_id);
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
-- Encryption/access owner: circle-shared (default) or private to a person.
ALTER TABLE records ADD COLUMN IF NOT EXISTS owner_scope varchar(16) NOT NULL DEFAULT 'circle';
ALTER TABLE records ADD COLUMN IF NOT EXISTS owner_person_id varchar(64);
-- Key hierarchy: circle/person owner keys, each wrapped under the region KEK.
CREATE TABLE IF NOT EXISTS crypto_keys (
  id varchar(80) PRIMARY KEY, scope varchar(16) NOT NULL, owner_id varchar(64) NOT NULL,
  region varchar(4) NOT NULL, wrapped jsonb NOT NULL, created_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS record_files (
  id varchar(64) PRIMARY KEY, record_id varchar(64) NOT NULL, circle_id varchar(64) NOT NULL,
  region varchar(4) NOT NULL, name text NOT NULL, mime varchar(120) NOT NULL, size bigint NOT NULL,
  data_base64 text NOT NULL, created_by varchar(64) NOT NULL, created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS record_files_record_idx ON record_files (record_id);
-- Contacts: the family address book (external people/orgs). Personal by default, shareable to circle.
CREATE TABLE IF NOT EXISTS contacts (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  owner_person_id varchar(64) NOT NULL, owner_scope varchar(16) NOT NULL DEFAULT 'person',
  linked_person_id varchar(64), name text, organisation text, emails text[], phones text[], notes text,
  source varchar(24) NOT NULL DEFAULT 'manual', source_account text,
  status varchar(24) NOT NULL DEFAULT 'active', created_by varchar(64) NOT NULL, updated_by varchar(64) NOT NULL,
  created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS contacts_circle_idx ON contacts (circle_id);
-- People & Contacts golden-record model: persons gains actor/person kind + contact points; a local
-- company directory; a blind-index dedup store; and the address-book edge. (Org platform stays separate.)
ALTER TABLE persons ADD COLUMN IF NOT EXISTS actor_kind varchar(16) NOT NULL DEFAULT 'human';
ALTER TABLE persons ADD COLUMN IF NOT EXISTS person_kind varchar(16) NOT NULL DEFAULT 'member';
ALTER TABLE persons ADD COLUMN IF NOT EXISTS emails text[];
ALTER TABLE persons ADD COLUMN IF NOT EXISTS phones text[];
CREATE TABLE IF NOT EXISTS companies (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  name text NOT NULL, domains text[], notes text, org_ref text, verified boolean NOT NULL DEFAULT false,
  source varchar(24) NOT NULL DEFAULT 'manual', status varchar(24) NOT NULL DEFAULT 'active',
  created_by varchar(64) NOT NULL, updated_by varchar(64) NOT NULL, created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS companies_circle_idx ON companies (circle_id);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS attributes jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE IF NOT EXISTS party_identifiers (
  id_key varchar(80) PRIMARY KEY, party_kind varchar(16) NOT NULL, party_id varchar(64) NOT NULL,
  kind varchar(16) NOT NULL, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL, created_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS party_identifiers_party_idx ON party_identifiers (party_id);
CREATE TABLE IF NOT EXISTS address_book (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  owner_person_id varchar(64) NOT NULL, party_kind varchar(16) NOT NULL, party_id varchar(64) NOT NULL,
  scope varchar(16) NOT NULL DEFAULT 'personal', notes text, source varchar(24) NOT NULL DEFAULT 'manual',
  source_account text, status varchar(24) NOT NULL DEFAULT 'active',
  created_by varchar(64) NOT NULL, updated_by varchar(64) NOT NULL, created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS address_book_owner_idx ON address_book (owner_person_id);
CREATE INDEX IF NOT EXISTS address_book_circle_idx ON address_book (circle_id);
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
ALTER TABLE connections ADD COLUMN IF NOT EXISTS account varchar(200);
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
-- Family/Identity: atomic person↔person relationship EDGES (the authoritative graph; labels
-- like father-in-law/mama are DERIVED, never stored). One row per relationship; edge_key is the
-- direction-independent identity so the same tie can't be stored twice. Marriage/divorce open/close
-- via valid_from/valid_to; a second marriage is a NEW edge. spouse_status holds the union's state.
CREATE TABLE IF NOT EXISTS relationship_edges (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  from_person_id varchar(64) NOT NULL, to_person_id varchar(64) NOT NULL,
  type varchar(24) NOT NULL, spouse_status varchar(16),
  valid_from bigint, valid_to bigint, edge_key varchar(160) NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'active', created_by varchar(64) NOT NULL, updated_by varchar(64) NOT NULL,
  created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS relationship_edges_from_idx ON relationship_edges (from_person_id);
CREATE INDEX IF NOT EXISTS relationship_edges_to_idx ON relationship_edges (to_person_id);
CREATE INDEX IF NOT EXISTS relationship_edges_circle_idx ON relationship_edges (circle_id);
-- One active row per direction-independent relationship within a circle (de-dup guarantee).
CREATE UNIQUE INDEX IF NOT EXISTS relationship_edges_key_uidx ON relationship_edges (circle_id, edge_key) WHERE status = 'active';
-- Consent-based linking & claim: a request to LINK an existing account, CLAIM a managed person,
-- or assert a RELATIONSHIP — requires the other party's confirmation. Tokens are stored HASHED,
-- never plaintext; the invited credential is a blind index. No data is absorbed without consent.
CREATE TABLE IF NOT EXISTS connection_requests (
  id varchar(64) PRIMARY KEY, circle_id varchar(64) NOT NULL, region varchar(4) NOT NULL,
  kind varchar(24) NOT NULL, from_person_id varchar(64) NOT NULL, to_person_id varchar(64),
  target_credential_key varchar(80), relationship_type varchar(24), token_hash varchar(80),
  state varchar(16) NOT NULL DEFAULT 'pending', expires_at bigint,
  status varchar(24) NOT NULL DEFAULT 'active', created_by varchar(64) NOT NULL, updated_by varchar(64) NOT NULL,
  created_at bigint NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS connection_requests_circle_idx ON connection_requests (circle_id);
CREATE INDEX IF NOT EXISTS connection_requests_target_idx ON connection_requests (to_person_id);
ALTER TABLE connection_requests ADD COLUMN IF NOT EXISTS share_level varchar(8);
CREATE INDEX IF NOT EXISTS connection_requests_cred_idx ON connection_requests (target_credential_key);
-- Person identity-assurance + the attributes kinship/resolution need. gender is server-side (drives
-- kinship label derivation); DOB / country-of-birth stay SEALED in attributes (only their blind
-- indexes land in party_identifiers), so no new plaintext PII column is added.
ALTER TABLE persons ADD COLUMN IF NOT EXISTS assurance_level varchar(24) NOT NULL DEFAULT 'asserted';
ALTER TABLE persons ADD COLUMN IF NOT EXISTS gender varchar(16) NOT NULL DEFAULT 'unknown';
ALTER TABLE persons ADD COLUMN IF NOT EXISTS has_account boolean NOT NULL DEFAULT false;
-- Cross-region family: where THIS member's Person physically lives (their cell). Left NULL for
-- existing rows — the app treats NULL as the circle own region; a cross-region member (an
-- India-resident parent in a UK family) carries their own. (memberships has no region column to
-- backfill from, so we just add the column.)
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS home_region varchar(4);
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
CREATE TABLE IF NOT EXISTS view_templates (
  id varchar(64) PRIMARY KEY, entity_id varchar(64) NOT NULL, name text NOT NULL,
  layout jsonb NOT NULL DEFAULT '{}', is_quick_card boolean NOT NULL DEFAULT false,
  status varchar(24) NOT NULL DEFAULT 'active', updated_by varchar(64) NOT NULL, updated_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS view_templates_entity_idx ON view_templates (entity_id);
CREATE TABLE IF NOT EXISTS validation_patterns (
  id varchar(64) PRIMARY KEY, name text NOT NULL, pattern text NOT NULL, example text,
  message text NOT NULL, message_i18n jsonb NOT NULL DEFAULT '{}',
  status varchar(24) NOT NULL DEFAULT 'active', updated_by varchar(64) NOT NULL, updated_at bigint NOT NULL
);
`;

// Country-SPECIFIC validation-pattern seed, built from the SHARED catalogue in
// @anvaya/contracts (the single source of truth shared with the web field-assignment). Each
// fabric gets shared patterns PLUS its own country patterns (postal code / phone / passport /
// licence / bank account / vehicle reg differ per country) PLUS its region-only IDs (PAN/
// Aadhaar/IFSC/EPIC/UPI/MICR in IN, NI/sort-code in UK, SSN/routing in US). The same id (e.g.
// vp_postcode) carries the country-correct regex in each fabric. System seeds are fully managed
// here (replaced on each migrate); admin-authored patterns (updated_by ≠ 'system') are kept.
type SeedScope = PatternScope;
const esc = (s: string) => s.replace(/'/g, "''");
function patternSeedSql(scope: SeedScope): string {
  const values = patternsForScope(scope)
    .map((p) => `('${p.id}','${esc(p.name)}','${esc(p.pattern)}','${esc(p.example)}','${esc(p.message)}','system',0)`)
    .join(',\n ');
  // Replace the system-managed seed for this fabric, preserving admin-authored patterns.
  return `DELETE FROM validation_patterns WHERE updated_by='system';
INSERT INTO validation_patterns (id,name,pattern,example,message,updated_by,updated_at) VALUES
 ${values}
ON CONFLICT (id) DO NOTHING;
`;
}

// Seed the Org-platform MOCK directory — reference stand-ins for the separate Organisation platform,
// served over the federation API so the seam works before that platform exists. NOT family data;
// replaced by the real org.Anvaya.one federation later. id = the global org ref the Person platform stores.
function orgMockSeedSql(): string {
  const mk = (slug: string, name: string, domains: string[], sector: string, country: string) => ({ id: `org://org.anvaya.one/${slug}`, name, domains, sector, country });
  const ORGS = [
    // UK — Banking
    mk('hsbc', 'HSBC', ['hsbc.co.uk', 'hsbc.com'], 'Banking', 'UK'),
    mk('barclays', 'Barclays', ['barclays.co.uk'], 'Banking', 'UK'),
    mk('lloyds', 'Lloyds Bank', ['lloydsbank.com'], 'Banking', 'UK'),
    mk('natwest', 'NatWest', ['natwest.com'], 'Banking', 'UK'),
    mk('santander-uk', 'Santander UK', ['santander.co.uk'], 'Banking', 'UK'),
    mk('nationwide', 'Nationwide Building Society', ['nationwide.co.uk'], 'Banking', 'UK'),
    mk('monzo', 'Monzo', ['monzo.com'], 'Banking', 'UK'),
    mk('starling', 'Starling Bank', ['starlingbank.com'], 'Banking', 'UK'),
    mk('halifax', 'Halifax', ['halifax.co.uk'], 'Banking', 'UK'),
    // UK — Insurance
    mk('aviva', 'Aviva', ['aviva.co.uk', 'aviva.com'], 'Insurance', 'UK'),
    mk('legal-general', 'Legal & General', ['legalandgeneral.com'], 'Insurance', 'UK'),
    mk('admiral', 'Admiral', ['admiral.com'], 'Insurance', 'UK'),
    mk('direct-line', 'Direct Line', ['directline.com'], 'Insurance', 'UK'),
    mk('axa-uk', 'AXA UK', ['axa.co.uk'], 'Insurance', 'UK'),
    mk('lv', 'LV=', ['lv.com'], 'Insurance', 'UK'),
    mk('hastings', 'Hastings Direct', ['hastingsdirect.com'], 'Insurance', 'UK'),
    // UK — Motoring
    mk('the-aa', 'The AA', ['theaa.com'], 'Breakdown cover', 'UK'),
    mk('rac', 'RAC', ['rac.co.uk'], 'Breakdown cover', 'UK'),
    mk('green-flag', 'Green Flag', ['greenflag.com'], 'Breakdown cover', 'UK'),
    // UK — Utilities & telecom
    mk('british-gas', 'British Gas', ['britishgas.co.uk'], 'Energy', 'UK'),
    mk('edf-energy', 'EDF Energy', ['edfenergy.com'], 'Energy', 'UK'),
    mk('eon-next', 'E.ON Next', ['eonnext.com'], 'Energy', 'UK'),
    mk('octopus-energy', 'Octopus Energy', ['octopus.energy'], 'Energy', 'UK'),
    mk('thames-water', 'Thames Water', ['thameswater.co.uk'], 'Water', 'UK'),
    mk('bt', 'BT', ['bt.com'], 'Telecom', 'UK'),
    mk('ee', 'EE', ['ee.co.uk'], 'Telecom', 'UK'),
    mk('vodafone-uk', 'Vodafone UK', ['vodafone.co.uk'], 'Telecom', 'UK'),
    mk('o2', 'O2', ['o2.co.uk'], 'Telecom', 'UK'),
    mk('sky', 'Sky', ['sky.com'], 'Telecom', 'UK'),
    mk('virgin-media', 'Virgin Media', ['virginmedia.com'], 'Telecom', 'UK'),
    // UK — Retail
    mk('tesco', 'Tesco', ['tesco.com'], 'Retail', 'UK'),
    mk('sainsburys', "Sainsbury's", ['sainsburys.co.uk'], 'Retail', 'UK'),
    mk('john-lewis', 'John Lewis', ['johnlewis.com'], 'Retail', 'UK'),
    mk('amazon-uk', 'Amazon UK', ['amazon.co.uk'], 'Retail', 'UK'),
    mk('argos', 'Argos', ['argos.co.uk'], 'Retail', 'UK'),
    // UK — Government / public
    mk('hmrc', 'HMRC', ['hmrc.gov.uk', 'tax.service.gov.uk'], 'Government', 'UK'),
    mk('dvla', 'DVLA', ['dvla.gov.uk'], 'Government', 'UK'),
    mk('gov-uk', 'GOV.UK', ['gov.uk'], 'Government', 'UK'),
    mk('nhs', 'NHS', ['nhs.uk'], 'Healthcare', 'UK'),
    mk('companies-house', 'Companies House', ['companieshouse.gov.uk'], 'Government', 'UK'),
    // India
    mk('hdfc-bank', 'HDFC Bank', ['hdfcbank.com'], 'Banking', 'IN'),
    mk('icici-bank', 'ICICI Bank', ['icicibank.com'], 'Banking', 'IN'),
    mk('sbi', 'State Bank of India', ['sbi.co.in', 'onlinesbi.sbi'], 'Banking', 'IN'),
    mk('lic', 'LIC', ['licindia.in'], 'Insurance', 'IN'),
    mk('airtel', 'Airtel', ['airtel.in'], 'Telecom', 'IN'),
    mk('jio', 'Jio', ['jio.com'], 'Telecom', 'IN'),
    // US
    mk('chase', 'Chase', ['chase.com'], 'Banking', 'US'),
    mk('bank-of-america', 'Bank of America', ['bankofamerica.com'], 'Banking', 'US'),
    mk('geico', 'GEICO', ['geico.com'], 'Insurance', 'US'),
    mk('verizon', 'Verizon', ['verizon.com'], 'Telecom', 'US'),
    mk('amazon', 'Amazon', ['amazon.com'], 'Retail', 'US'),
  ];
  const values = ORGS.map((o) => `('${o.id}','${esc(o.name)}',ARRAY[${o.domains.map((d) => `'${esc(d)}'`).join(',')}],'${esc(o.sector)}','${o.country}',true,0)`).join(',\n ');
  return `INSERT INTO org_mock (id,name,domains,sector,country,verified,created_at) VALUES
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
  await run(connectionString, COMMON_DDL + CONFIG_DDL + patternSeedSql('COMMON') + orgMockSeedSql());
}

/** Per-country schema (a region cell DB): personal data + that cell's config + its
 *  COUNTRY-SPECIFIC validation patterns. */
export async function migrateRegion(connectionString: string, region: 'IN' | 'UK' | 'US'): Promise<void> {
  await run(connectionString, REGION_DDL + CONFIG_DDL + patternSeedSql(region));
}

/** Apply ALL schemas to one DB — used by single-DB deployments (shared patterns). */
export async function migrate(connectionString: string): Promise<void> {
  await run(connectionString, COMMON_DDL + REGION_DDL + CONFIG_DDL + patternSeedSql('COMMON') + orgMockSeedSql());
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
