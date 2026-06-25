// Documentation — Overview. The platform docs hub inside the admin console: how Anvaya is
// built (architecture, entity model, control library, security, jurisdictions). Content is
// documentation, not business data.

import Link from 'next/link';

interface DocCard { title: string; blurb: string; href: string; live: boolean }

const CARDS: DocCard[] = [
  { title: 'Architecture', blurb: 'Apps → Control Library → Anvaya One Fabric → per-country cells (DB India/UK/US) + a Common DB. Data residency, the control plane, and how requests are routed.', href: '/admin/docs/architecture', live: true },
  { title: 'Security model', blurb: 'Defence in depth as deployed: envelope encryption at rest (records, files, profile, identity), PIN + authenticator step-up by sensitivity, the Digital Locker, hardening, residency, audit, and the KMS roadmap.', href: '/admin/docs/security', live: true },
  { title: 'Entity model', blurb: 'Every record type as a catalogued OneFabric entity, with base → per-country inheritance, typed fields and mandatory validation. Browse it live.', href: '/admin/fabric/entities', live: true },
  { title: 'People & Contacts', blurb: 'The golden-record identity model: one Person per real human (member or external), never duplicated, with the family address book layered on top. How persons and contacts relate and de-duplicate.', href: '/admin/docs/people-contacts', live: true },
  { title: 'OneFabric Catalogue', blurb: 'The data dictionary / vocabulary the whole platform renders from — control types, classifications, jurisdictions.', href: '/admin/catalogue', live: true },
  { title: 'Control Library', blurb: 'The single set of metadata-driven UI controls every app and screen is assembled from. Change a control once → it reflects everywhere.', href: '/admin/library', live: true },
];

export default function DocsPage() {
  return (
    <main>
      <h1 className="admin-h1">Documentation</h1>
      <p className="admin-lead">How the Anvaya platform is built — the architecture, the catalogued entity model, the
        shared control library, and the security/jurisdiction rules. These pages are generated from, and link into, the
        live admin surfaces so they stay current.</p>
      <p className="admin-note">Platform documentation · internal</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        {CARDS.map((c) => (
          <Link key={c.href} href={c.href} className="admin-card" style={{ textDecoration: 'none', display: 'block' }}>
            <h3>{c.title}</h3>
            <p>{c.blurb}</p>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}>Open →</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
