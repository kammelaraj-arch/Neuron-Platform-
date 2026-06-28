// Single-Postgres data client for org.anvaya.one. Lazy pool; created on first use so importing
// never connects. (The governance plane is global — no region cells.)

import { Inject, Injectable } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pgPkg from 'pg';
import { ORG_CONFIG } from '../core.tokens';
import type { OrgConfig } from '../config';
import * as schema from './schema';

const { Pool } = pgPkg;
export type OrgDb = NodePgDatabase<typeof schema>;

@Injectable()
export class OrgDbService {
  private pool?: pgPkg.Pool;
  private database?: OrgDb;

  constructor(@Inject(ORG_CONFIG) private readonly cfg: OrgConfig) {}

  get db(): OrgDb {
    if (!this.database) {
      if (!this.cfg.databaseUrl) throw new Error('ORG_DATABASE_URL is not configured');
      this.pool = new Pool({ connectionString: this.cfg.databaseUrl });
      this.database = drizzle(this.pool, { schema });
    }
    return this.database;
  }

  async close(): Promise<void> {
    await this.pool?.end().catch(() => undefined);
  }
}
