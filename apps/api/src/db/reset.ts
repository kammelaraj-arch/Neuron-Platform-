// One-time FACTORY RESET (testing) — purge ALL accounts + family data from the Common DB and every
// region cell, while KEEPING configuration/catalog/audit (data_sources, settings, catalog_*,
// view_templates, validation_patterns, org_mock, audit_log). Mirrors the admin "factory reset"
// endpoint, but runnable server-side from the deploy so a clean slate doesn't require an admin login.
//
// SAFETY: refuses to run unless ANVAYA_RESET=WIPE-ALL is set, so it can NEVER fire on an ordinary
// deploy. Uses the same DB env vars as migrate.ts (COMMON_DATABASE_URL / DATABASE_URL[_IN|_UK|_US],
// falling back to DATABASE_URL).

import pgPkg from 'pg';

// Common DB (control plane): the global logins + account→country routing.
const COMMON_TABLES = ['user_accounts', 'users'];
// Region cell (personal data) — children → parents so foreign keys never block a delete.
const REGION_TABLES = [
  'record_files', 'records', 'identity_claims', 'relationship_edges', 'connection_requests',
  'memberships', 'crypto_keys', 'address_book', 'party_identifiers', 'contacts', 'companies',
  'connections', 'persons', 'circles', 'organisations',
];

async function purge(connectionString: string, tables: string[], label: string): Promise<void> {
  const client = new pgPkg.Client({ connectionString });
  await client.connect();
  try {
    for (const t of tables) {
      try {
        const r = await client.query(`DELETE FROM ${t}`);
        console.log(`  [${label}] cleared ${t} (${r.rowCount ?? 0} rows)`);
      } catch (e) {
        // A table that doesn't exist in this cell is simply a no-op.
        console.log(`  [${label}] skip ${t} (${(e as Error).message})`);
      }
    }
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  if ((process.env.ANVAYA_RESET ?? '') !== 'WIPE-ALL') {
    console.error('Refusing to reset: set ANVAYA_RESET=WIPE-ALL to confirm a full data wipe.');
    process.exit(1);
  }
  const base = process.env.DATABASE_URL;
  const commonUrl = process.env.COMMON_DATABASE_URL ?? base;
  if (!commonUrl && !base) {
    console.error('Set COMMON_DATABASE_URL and/or DATABASE_URL[_IN|_UK|_US]');
    process.exit(1);
  }
  (async () => {
    // Collect EVERY distinct DB: the Common DB, each region cell, and the legacy single DB.
    // De-duplicated by URL so a DB shared by several roles (or single-DB mode) is purged once.
    const urls = new Set<string>();
    if (commonUrl) urls.add(commonUrl);
    if (base) urls.add(base);
    for (const r of ['IN', 'UK', 'US']) {
      const u = process.env[`DATABASE_URL_${r}`] ?? base;
      if (u) urls.add(u);
    }
    // Purge each DB with BOTH table sets (region children → parents, then common). Tables absent
    // in a given DB are no-ops, so this safely covers dedicated cells, the Common DB, and the
    // legacy DB (which holds both schemas).
    for (const u of urls) await purge(u, [...REGION_TABLES, ...COMMON_TABLES], 'db');
    console.log('FACTORY RESET COMPLETE — all accounts and family data removed (config/catalog/audit kept).');
    process.exit(0);
  })().catch((err) => { console.error(err); process.exit(1); });
}
