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

  // The graph stores NO plaintext PII. A person is identified by id + a NAME TOKEN (a region-keyed
  // blind index of the name) so future identity/relationship queries can match on identity without
  // the name being readable in the graph. Display names always resolve from Postgres (decrypted).
  async upsertPerson(p: { id: string; circleId: string; nameToken: string }): Promise<void> {
    if (!this.driver) return;
    const session = this.driver.session();
    try {
      await session.run(
        'MERGE (p:Person {id: $id}) SET p.nameToken = $nameToken, p.circleId = $circleId',
        p,
      );
    } finally {
      await session.close();
    }
  }

  /** Mirror a record as a Document node + a (Person)-[:HOLDS]->(Document) edge. Generic
   *  over entity type (passport, aadhaar, …) — the start of the per-country knowledge graph.
   *  Stores only non-sensitive catalog metadata (id/entity/type) — never the title or sealed
   *  field data, so the graph holds no plaintext PII. */
  async upsertRecord(rec: { id: string; circleId: string; personId?: string | null; entity: string; type: string }): Promise<void> {
    if (!this.driver) return;
    const session = this.driver.session();
    try {
      await session.run(
        'MERGE (d:Document {id:$id}) SET d.entity=$entity, d.type=$type, d.circleId=$circleId',
        { id: rec.id, entity: rec.entity, type: rec.type, circleId: rec.circleId },
      );
      if (rec.personId) {
        await session.run(
          'MATCH (p:Person {id:$personId}), (d:Document {id:$id}) MERGE (p)-[:HOLDS]->(d)',
          { personId: rec.personId, id: rec.id },
        );
      }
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

  async personsInCircle(circleId: string): Promise<{ id: string; nameToken: string }[]> {
    if (!this.driver) return [];
    const session = this.driver.session();
    try {
      const res = await session.run('MATCH (p:Person {circleId:$circleId}) RETURN p.id AS id, p.nameToken AS nameToken', { circleId });
      return res.records.map((r) => ({ id: r.get('id') as string, nameToken: (r.get('nameToken') as string) ?? '' }));
    } finally {
      await session.close();
    }
  }
}
