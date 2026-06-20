// RegionRouter — resolves the datastore cell for a tenant's home region. This is the seam
// that lets MVP run a single Postgres+Neo4j while the code already routes by region, so
// splitting into physically-separate IN/UK/US cells later is configuration, not a rewrite.
// Lazy: a pool/driver is created on first use of a region, so importing never connects.

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pgPkg from 'pg';
import neo4j, { type Driver } from 'neo4j-driver';
import type { RegionCode } from '@anvaya/contracts';
import type { AppConfig, RegionDbConfig } from '../config';
import * as schema from './schema';

const { Pool } = pgPkg;

export type Db = NodePgDatabase<typeof schema>;

interface Cell {
  config: RegionDbConfig;
  db?: Db;
  pool?: pgPkg.Pool;
  graph?: Driver | null;
}

export class RegionRouter {
  private readonly cells = new Map<RegionCode, Cell>();
  private readonly commonUrl: string | null;
  private commonDb?: Db;
  private commonPool?: pgPkg.Pool;
  readonly defaultRegion: RegionCode;

  constructor(config: AppConfig) {
    this.defaultRegion = config.defaultRegion;
    this.commonUrl = config.commonUrl;
    for (const c of config.regions) this.cells.set(c.region, { config: c });
  }

  hasRegion(region: RegionCode): boolean {
    return this.cells.has(region);
  }

  /**
   * The Common (control-plane) DB — global identity (users) + account→country routing
   * (user_accounts), owned by Anvaya One Fabric. Falls back to the default region cell's
   * Postgres when COMMON_DATABASE_URL isn't set (single-DB deployments). Lazy.
   */
  common(): Db {
    if (!this.commonDb) {
      const url = this.commonUrl ?? this.cell(this.defaultRegion).config.postgresUrl;
      this.commonPool = new Pool({ connectionString: url });
      this.commonDb = drizzle(this.commonPool, { schema });
    }
    return this.commonDb;
  }

  /** Configured region cells (control-plane: used to locate a user across cells). */
  regions(): RegionCode[] {
    return [...this.cells.keys()];
  }

  /** Postgres (drizzle) for a region — created on first use. */
  db(region: RegionCode): Db {
    const cell = this.cell(region);
    if (!cell.db) {
      cell.pool = new Pool({ connectionString: cell.config.postgresUrl });
      cell.db = drizzle(cell.pool, { schema });
    }
    return cell.db;
  }

  /** Neo4j driver for a region (null if not configured) — created on first use. */
  graph(region: RegionCode): Driver | null {
    const cell = this.cell(region);
    if (cell.graph === undefined) {
      cell.graph = cell.config.neo4j
        ? neo4j.driver(cell.config.neo4j.uri, neo4j.auth.basic(cell.config.neo4j.user, cell.config.neo4j.password))
        : null;
    }
    return cell.graph;
  }

  async close(): Promise<void> {
    for (const cell of this.cells.values()) {
      await cell.pool?.end().catch(() => undefined);
      await cell.graph?.close().catch(() => undefined);
    }
    await this.commonPool?.end().catch(() => undefined);
  }

  private cell(region: RegionCode): Cell {
    const cell = this.cells.get(region);
    if (!cell) throw new Error(`No data cell configured for region '${region}'. Set DATABASE_URL_${region}.`);
    return cell;
  }
}
