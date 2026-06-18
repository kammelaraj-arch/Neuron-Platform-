export const metadata = { title: 'Overview — Anvaya Admin' };

export default function AdminOverviewPage() {
  return (
    <main>
      <h1 className="admin-h1">Admin Console</h1>
      <p className="admin-lead">
        Administration for Anvaya and the OneFabric platform. Browse the live catalog
        meta-model and the security-aware control library; back-office modules
        (tenants/families, users, audit, secrets) are designed and will appear here as
        they&apos;re built.
      </p>
      <p className="admin-note">Internal — not for public distribution.</p>

      <h2 className="admin-section-title">Available now</h2>
      <div className="admin-grid">
        <a className="admin-tile" href="/admin/catalogue">
          <h3>OneFabric Catalogue →</h3>
          <p>
            The data dictionary — sources, entities, fields, relationships, governance and
            security dimensions, read live from the contracts.
          </p>
        </a>
        <a className="admin-tile" href="/admin/library">
          <h3>Control Library →</h3>
          <p>
            The security-first UI controls — sensitivity tiers, masking/reveal, provenance,
            audit and permission badges.
          </p>
        </a>
      </div>

      <h2 className="admin-section-title">What&apos;s built so far</h2>
      <div className="admin-grid">
        <div className="admin-card">
          <h3>Foundation</h3>
          <p>OneFabric contracts, headless ui-core, ui-web control library, metadata renderer.</p>
        </div>
        <div className="admin-card">
          <h3>Family domain</h3>
          <p>Typed temporal relationships (before/after marriage), name-change versioning.</p>
        </div>
        <div className="admin-card">
          <h3>Security</h3>
          <p>API-key lifecycle + AES-256-GCM envelope encryption primitives (server-side).</p>
        </div>
      </div>
    </main>
  );
}
