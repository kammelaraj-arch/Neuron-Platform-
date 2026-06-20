// One-time, IDEMPOTENT, NON-DESTRUCTIVE data split: copy a legacy single-DB Anvaya into the
// per-country cells + Common DB. Reads LEGACY_DATABASE_URL and distributes:
//   * users, user_accounts            → COMMON_DATABASE_URL (global identity + routing)
//   * organisations/circles/persons/memberships/connections/records/record_files/audit_log
//                                     → DATABASE_URL_<region> by each row's region
// Every insert is ON CONFLICT DO NOTHING and the legacy DB is NEVER modified, so the cutover
// is reversible (point the URLs back at the legacy DB to revert). Safe to re-run.
//
//   LEGACY_DATABASE_URL=... COMMON_DATABASE_URL=... DATABASE_URL_IN=... DATABASE_URL_UK=... \
//   DATABASE_URL_US=... node dist/db/split.js

import pgPkg from 'pg';

type Row = Record<string, unknown>;
const REGIONS = ['IN', 'UK', 'US'] as const;
type Region = (typeof REGIONS)[number];

async function rows(client: pgPkg.Client, sql: string, params: unknown[] = []): Promise<Row[]> {
  const r = await client.query(sql, params);
  return r.rows as Row[];
}

/** Insert rows into a table by column names, skipping conflicts. No-op for an empty set. */
async function insertAll(client: pgPkg.Client, table: string, data: Row[]): Promise<number> {
  let n = 0;
  for (const row of data) {
    const cols = Object.keys(row);
    if (!cols.length) continue;
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
    const sql = `INSERT INTO ${table} (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
    const res = await client.query(sql, cols.map((c) => row[c]));
    n += res.rowCount ?? 0;
  }
  return n;
}

export async function split(): Promise<void> {
  const legacyUrl = process.env.LEGACY_DATABASE_URL ?? process.env.DATABASE_URL;
  const commonUrl = process.env.COMMON_DATABASE_URL;
  const cellUrls = Object.fromEntries(
    REGIONS.map((r) => [r, process.env[`DATABASE_URL_${r}`]]),
  ) as Record<Region, string | undefined>;
  if (!legacyUrl || !commonUrl || REGIONS.some((r) => !cellUrls[r])) {
    console.log('split: LEGACY_DATABASE_URL / COMMON_DATABASE_URL / DATABASE_URL_<region> not all set — skipping');
    return;
  }

  const legacy = new pgPkg.Client({ connectionString: legacyUrl });
  const common = new pgPkg.Client({ connectionString: commonUrl });
  const cells = Object.fromEntries(REGIONS.map((r) => [r, new pgPkg.Client({ connectionString: cellUrls[r]! })])) as Record<Region, pgPkg.Client>;
  await Promise.all([legacy.connect(), common.connect(), ...REGIONS.map((r) => cells[r].connect())]);

  // If the legacy DB has no users table (fresh install), nothing to split.
  const hasLegacy = (await rows(legacy, "SELECT to_regclass('public.users') AS t"))[0]?.t;
  if (!hasLegacy) { console.log('split: no legacy schema — skipping'); await closeAll(legacy, common, cells); return; }

  const region = (v: unknown): Region => (REGIONS.includes(v as Region) ? (v as Region) : 'IN');
  const byRegion = (data: Row[], key: string): Record<Region, Row[]> => {
    const out = { IN: [], UK: [], US: [] } as Record<Region, Row[]>;
    for (const r of data) out[region(r[key])].push(r);
    return out;
  };

  // Identity + routing → Common.
  const cu = await insertAll(common, 'users', await rows(legacy, 'SELECT * FROM users'));
  const ca = (await rows(legacy, "SELECT to_regclass('public.user_accounts') AS t"))[0]?.t
    ? await insertAll(common, 'user_accounts', await rows(legacy, 'SELECT * FROM user_accounts')) : 0;

  // Personal tables → the cell matching each row's region.
  let moved = 0;
  const orgs = byRegion(await rows(legacy, 'SELECT * FROM organisations'), 'home_region');
  const circles = byRegion(await rows(legacy, 'SELECT * FROM circles'), 'region');
  const persons = byRegion(await rows(legacy, 'SELECT * FROM persons'), 'region');
  // memberships carry no region — follow their circle.
  const memRows = await rows(legacy, 'SELECT m.*, c.region AS __region FROM memberships m JOIN circles c ON c.circle_id = m.circle_id');
  const mem = byRegion(memRows.map(({ __region, ...m }) => ({ ...m, __region })), '__region');
  const conns = byRegion(await rows(legacy, 'SELECT * FROM connections'), 'region');
  const recs = byRegion(await rows(legacy, 'SELECT * FROM records'), 'region');
  const files = byRegion(await rows(legacy, 'SELECT * FROM record_files'), 'region');
  const audit = byRegion(await rows(legacy, 'SELECT * FROM audit_log'), 'region');

  for (const r of REGIONS) {
    const c = cells[r];
    moved += await insertAll(c, 'organisations', orgs[r]);
    moved += await insertAll(c, 'circles', circles[r]);
    moved += await insertAll(c, 'persons', persons[r]);
    moved += await insertAll(c, 'memberships', mem[r].map(({ __region, ...m }) => m)); // drop helper col
    moved += await insertAll(c, 'connections', conns[r]);
    moved += await insertAll(c, 'records', recs[r]);
    moved += await insertAll(c, 'record_files', files[r]);
    moved += await insertAll(c, 'audit_log', audit[r]);
  }

  console.log(`split: copied ${cu} users, ${ca} accounts to Common; ${moved} personal rows to cells (legacy untouched)`);
  await closeAll(legacy, common, cells);
}

async function closeAll(legacy: pgPkg.Client, common: pgPkg.Client, cells: Record<Region, pgPkg.Client>): Promise<void> {
  await Promise.all([legacy.end(), common.end(), ...REGIONS.map((r) => cells[r].end())].map((p) => p.catch(() => undefined)));
}

if (require.main === module) {
  split().then(() => { console.log('split complete'); process.exit(0); }, (err) => { console.error(err); process.exit(1); });
}
