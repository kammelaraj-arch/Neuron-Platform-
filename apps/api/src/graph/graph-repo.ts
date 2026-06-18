// Neo4j graph repository — the family knowledge graph. Postgres is the source of truth;
// persons + typed relationships are mirrored here for relationship / as-of queries (the
// Digital-DNA graph). All writes are no-ops when no graph cell is configured (degrades to
// Postgres-only), so the app runs even before Neo4j is provisioned.

import type { Driver } from 'neo4j-driver';

export class GraphRepo {
  constructor(private readonly driver: Driver | null) {}

  get enabled(): boolean {
    return this.driver !== null;
  }

  async upsertPerson(p: { id: string; circleId: string; name: string }): Promise<void> {
    if (!this.driver) return;
    const session = this.driver.session();
    try {
      await session.run(
        'MERGE (p:Person {id: $id}) SET p.name = $name, p.circleId = $circleId',
        p,
      );
    } finally {
      await session.close();
    }
  }

  /** Typed, temporal relationship edge (e.g. spouse_of) between two persons. */
  async relate(fromId: string, toId: string, type: string, validFrom: number): Promise<void> {
    if (!this.driver) return;
    const session = this.driver.session();
    try {
      await session.run(
        'MATCH (a:Person {id:$fromId}), (b:Person {id:$toId}) ' +
          'MERGE (a)-[r:REL {type:$type}]->(b) SET r.validFrom = $validFrom',
        { fromId, toId, type, validFrom },
      );
    } finally {
      await session.close();
    }
  }

  async personsInCircle(circleId: string): Promise<{ id: string; name: string }[]> {
    if (!this.driver) return [];
    const session = this.driver.session();
    try {
      const res = await session.run('MATCH (p:Person {circleId:$circleId}) RETURN p.id AS id, p.name AS name', { circleId });
      return res.records.map((r) => ({ id: r.get('id') as string, name: r.get('name') as string }));
    } finally {
      await session.close();
    }
  }
}
