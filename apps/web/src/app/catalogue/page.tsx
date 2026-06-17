// OneFabric Catalogue browser — renders the actual catalog meta-model vocabulary
// straight from the @anvaya/contracts exported enums. This is STRUCTURE/metadata
// (the product's data dictionary), not business data — so it is safe to show and is
// always in sync with the contracts.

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

export const dynamic = 'force-static';

function vals(obj: Record<string, string>): string[] {
  return Object.values(obj);
}

function Card({ title, note, items }: { title: string; note: string; items: string[] }) {
  return (
    <div
      style={{
        border: '1px solid #E2E6EE',
        borderRadius: 10,
        padding: 18,
        background: '#fff',
      }}
    >
      <h3 style={{ margin: '0 0 2px', fontSize: 15, fontWeight: 700, color: '#0B1B3A' }}>{title}</h3>
      <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#6B7588' }}>{note}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {items.map((v) => (
          <span
            key={v}
            style={{
              fontFamily: 'var(--anvaya-mono, monospace)',
              fontSize: 12,
              background: '#F1F4FA',
              color: '#28365A',
              borderRadius: 6,
              padding: '3px 8px',
            }}
          >
            {v}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function CataloguePage() {
  return (
    <main style={{ maxWidth: 980, margin: '0 auto', padding: '40px 20px', fontFamily: 'system-ui, sans-serif' }}>
      <a href="/" style={{ color: '#3B6FD4', textDecoration: 'none', fontSize: 14 }}>
        ← Anvaya portal
      </a>
      <h1 style={{ fontSize: 28, fontWeight: 800, margin: '12px 0 6px', color: '#0B1B3A' }}>
        OneFabric Catalogue
      </h1>
      <p style={{ margin: '0 0 4px', color: '#5B6577', maxWidth: 720 }}>
        The catalogue meta-model — OneFabric&apos;s data dictionary. Every source, entity, field,
        relationship and governance dimension is catalogued so policy/security/validation apply
        uniformly behind one typed API. This page reads the live <code>@anvaya/contracts</code>{' '}
        vocabulary, so it&apos;s always in sync with the code.
      </p>
      <p style={{ margin: '0 0 28px', fontSize: 12, color: '#94A0B5' }}>
        Structure / metadata only — contains no family or business data.
      </p>

      <h2 style={sectionStyle}>Catalog spine</h2>
      <div style={gridStyle}>
        <Card title="Data source kinds" note="Every system OneFabric connects to" items={vals(DataSourceKind)} />
        <Card title="Entity kinds" note="Object types within a source" items={vals(EntityKind)} />
        <Card title="Field data types" note="Typed field domains" items={vals(FieldDataType)} />
        <Card title="Relationship cardinality" note="Edge multiplicity" items={vals(Cardinality)} />
      </div>

      <h2 style={sectionStyle}>Family domain</h2>
      <div style={gridStyle}>
        <Card title="Relationship types" note="Typed, temporal edges (validFrom/validTo)" items={vals(RelationshipType)} />
        <Card title="Marital status" note="Derived from spouse_of edge" items={vals(MaritalStatus)} />
        <Card title="Circle types" note="Family = Circle{family}" items={vals(CircleType)} />
        <Card title="Circle roles" note="Membership roles" items={vals(CircleRole)} />
      </div>

      <h2 style={sectionStyle}>Governance & classification</h2>
      <div style={gridStyle}>
        <Card title="Security level" note="Drives the sensitivity tiers" items={vals(SecurityLevel)} />
        <Card title="Scope" note="Personal vs family/circle" items={vals(Scope)} />
        <Card title="Category" note="Importance axis" items={vals(Category)} />
        <Card title="Retention" note="Lifecycle / archiving" items={vals(Retention)} />
        <Card title="Temporal" note="Current vs historic (versioned attributes)" items={vals(Temporal)} />
        <Card title="Permissions" note="Server-decided actions" items={vals(Permission)} />
        <Card title="Jurisdictions" note="Rule sets / data residency" items={vals(JurisdictionCode)} />
      </div>

      <h2 style={sectionStyle}>Security: API keys & encryption</h2>
      <div style={gridStyle}>
        <Card title="API-key scopes" note="Least-privilege grants" items={vals(ApiKeyScope)} />
        <Card title="API-key status" note="Rotation lifecycle" items={vals(ApiKeyStatus)} />
        <Card title="Key hierarchy (envelope)" note="Platform → … → field KEKs" items={vals(KeyScope)} />
        <Card title="Encryption algorithm" note="Authenticated at-rest" items={vals(EncryptionAlgorithm)} />
      </div>

      <p style={{ marginTop: 28, fontSize: 13, color: '#6B7588' }}>
        Full processing tracker (status per item, source mapping, tests):{' '}
        <code>docs/anvaya-backlog.xlsx</code> → Catalog sheet.
      </p>
    </main>
  );
}

const sectionStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: '#3B6FD4',
  margin: '28px 0 12px',
};

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
  gap: 14,
};
