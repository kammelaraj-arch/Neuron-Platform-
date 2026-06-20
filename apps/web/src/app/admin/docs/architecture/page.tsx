// Documentation — Architecture. The layered, per-country (region-cell) architecture with a
// shared Common DB, written to match the platform diagram and the deployed code.

export default function ArchitectureDocPage() {
  return (
    <main style={{ maxWidth: 860 }}>
      <h1 className="admin-h1">Architecture</h1>
      <p className="admin-lead">Anvaya runs each jurisdiction as its own data cell, federated by a single fabric, with a
        shared control plane on top. Personal data stays in its home country; only global identity and routing are shared.</p>

      <Section title="The layers (top → bottom)">
        <ul style={ul}>
          <li><b>Apps / 3rd-party / API</b> — the family app, integrations, and the programmatic API.</li>
          <li><b>Control Library / UI</b> — one set of metadata-driven controls every app renders from. Change a control once and it reflects everywhere.</li>
          <li><b>Anvaya One Fabric</b> — the federation + control plane: serves the catalog, routes each request to the right country cell, and owns the Common DB.</li>
          <li><b>One Fabric &lt;country&gt;</b> (India, UK, US, …) — a region cell: its own database, knowledge graph and encryption keys.</li>
          <li><b>Databases</b> — <code>DB India</code>, <code>DB UK</code>, <code>DB US</code> (personal data, per country) plus a <code>Common DB</code> wired to Anvaya One Fabric.</li>
        </ul>
      </Section>

      <Section title="What lives where">
        <p style={p}><b>Common DB (control plane)</b> — global identity (<code>users</code>: login email + password) and account→country routing (<code>user_accounts</code>). No family personal values.</p>
        <p style={p}><b>Country DB (per cell)</b> — everything personal: organisations, circles, persons, memberships, records, document files, connections and the audit log. A family's data and keys never leave its home country.</p>
      </Section>

      <Section title="One login, many country accounts">
        <p style={p}>A single login can own several region-accounts — e.g. a UK account and an India account — and switch between
          them. Each account is its own organisation + family circle + person, created in that country's cell. The session
          carries the active account; signing in resolves it from the Common DB.</p>
      </Section>

      <Section title="Data residency & encryption">
        <p style={p}>Records and document scans are encrypted at rest with envelope encryption (a per-record key wrapped by a
          <b> per-country master key</b>, <code>DATA_KEK_&lt;REGION&gt;</code>), so a key compromise is contained to one country.
          The ciphertext is bound (AAD) to its record id + region and cannot be moved or replayed.</p>
        <p style={p}>Moving an account between countries is a real cross-cell move: rows are copied to the new cell and the
          encrypted data is re-sealed under the new country's key, then removed from the old cell.</p>
      </Section>

      <Section title="The entity model">
        <p style={p}>Each record type is a catalogued OneFabric entity with typed, validated fields. Documents whose official
          form differs by country (passport, driving licence, vehicle registration, bank account, certificates, MOT/PUC, birth
          certificate, visa) are an abstract <b>base entity</b> plus a <b>per-country entity</b> that inherits the common fields and
          adds only the country deltas. Every field carries a mandatory validation regex. Browse it under Data Fabric → Entity Model.</p>
      </Section>

      <Section title="Knowledge graph">
        <p style={p}>Alongside Postgres, each country cell mirrors people and the records they hold into a Neo4j knowledge
          graph (<code>(Person)-[:HOLDS]-&gt;(Document)</code>), storing only non-sensitive metadata — the start of the relationship
          and reasoning layer.</p>
      </Section>

      <Section title="Scaling to more countries">
        <p style={p}>Adding a country = a new cell (database + graph + key) + its jurisdiction rule set; the catalog and control
          library are unchanged. Today the cells run as separate databases in one cluster; moving a cell to its own in-country
          host later is a connection-string change, not a rewrite — the region router already abstracts it.</p>
      </Section>
    </main>
  );
}

const ul: React.CSSProperties = { margin: '0 0 4px', paddingLeft: 18, color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.7 };
const p: React.CSSProperties = { color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.65, margin: '0 0 10px' };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="admin-card" style={{ padding: 18, marginBottom: 14 }}>
      <h3 style={{ margin: '0 0 10px', fontSize: 15, color: 'var(--text-primary)' }}>{title}</h3>
      {children}
    </section>
  );
}
