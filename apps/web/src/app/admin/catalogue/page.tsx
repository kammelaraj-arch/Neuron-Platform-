// OneFabric Catalogue browser — renders the actual catalog meta-model vocabulary
// straight from the @anvaya/contracts exported enums. STRUCTURE/metadata only (the
// product's data dictionary), not business data, so it's safe to show and always in
// sync with the contracts.

import {
  DataSourceKind,
  EntityKind,
  FieldDataType,
  Cardinality,
  RelationshipType,
  MaritalStatus,
  SecurityLevel,
  Scope,
  Category,
  Retention,
  Temporal,
  CircleType,
  CircleRole,
  JurisdictionCode,
  Permission,
  ApiKeyScope,
  ApiKeyStatus,
  KeyScope,
  EncryptionAlgorithm,
} from '@anvaya/contracts';

export const metadata = { title: 'OneFabric Catalogue — Anvaya Admin' };

function vals(obj: Record<string, string>): string[] {
  return Object.values(obj);
}

function Card({ title, note, items }: { title: string; note: string; items: string[] }) {
  return (
    <div className="admin-card">
      <h3>{title}</h3>
      <p>{note}</p>
      <div className="admin-chips">
        {items.map((v) => (
          <span key={v} className="admin-chip">
            {v}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function CataloguePage() {
  return (
    <main>
      <h1 className="admin-h1">OneFabric Catalogue</h1>
      <p className="admin-lead">
        The catalogue meta-model — OneFabric&apos;s data dictionary. Every source, entity,
        field, relationship and governance dimension is catalogued so policy/security/
        validation apply uniformly behind one typed API. This page reads the live{' '}
        <code>@anvaya/contracts</code> vocabulary, so it&apos;s always in sync with the code.
      </p>
      <p className="admin-note">Structure / metadata only — contains no family or business data.</p>

      <h2 className="admin-section-title">Catalog spine</h2>
      <div className="admin-grid">
        <Card title="Data source kinds" note="Every system OneFabric connects to" items={vals(DataSourceKind)} />
        <Card title="Entity kinds" note="Object types within a source" items={vals(EntityKind)} />
        <Card title="Field data types" note="Typed field domains" items={vals(FieldDataType)} />
        <Card title="Relationship cardinality" note="Edge multiplicity" items={vals(Cardinality)} />
      </div>

      <h2 className="admin-section-title">Family domain</h2>
      <div className="admin-grid">
        <Card title="Relationship types" note="Typed, temporal edges (validFrom/validTo)" items={vals(RelationshipType)} />
        <Card title="Marital status" note="Derived from spouse_of edge" items={vals(MaritalStatus)} />
        <Card title="Circle types" note="Family = Circle{family}" items={vals(CircleType)} />
        <Card title="Circle roles" note="Membership roles" items={vals(CircleRole)} />
      </div>

      <h2 className="admin-section-title">Governance &amp; classification</h2>
      <div className="admin-grid">
        <Card title="Security level" note="Drives the sensitivity tiers" items={vals(SecurityLevel)} />
        <Card title="Scope" note="Personal vs family/circle" items={vals(Scope)} />
        <Card title="Category" note="Importance axis" items={vals(Category)} />
        <Card title="Retention" note="Lifecycle / archiving" items={vals(Retention)} />
        <Card title="Temporal" note="Current vs historic (versioned attributes)" items={vals(Temporal)} />
        <Card title="Permissions" note="Server-decided actions" items={vals(Permission)} />
        <Card title="Jurisdictions" note="Rule sets / data residency" items={vals(JurisdictionCode)} />
      </div>

      <h2 className="admin-section-title">Security: API keys &amp; encryption</h2>
      <div className="admin-grid">
        <Card title="API-key scopes" note="Least-privilege grants" items={vals(ApiKeyScope)} />
        <Card title="API-key status" note="Rotation lifecycle" items={vals(ApiKeyStatus)} />
        <Card title="Key hierarchy (envelope)" note="Platform → … → field KEKs" items={vals(KeyScope)} />
        <Card title="Encryption algorithm" note="Authenticated at-rest" items={vals(EncryptionAlgorithm)} />
      </div>

      <p className="admin-note" style={{ marginTop: 28 }}>
        Full processing tracker (status per item, source mapping, tests):{' '}
        <code>docs/anvaya-backlog.xlsx</code> → Catalog sheet.
      </p>
    </main>
  );
}
