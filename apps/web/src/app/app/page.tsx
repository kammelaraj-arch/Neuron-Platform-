'use client';

// Dashboard — the modern post-login landing. Welcomes the user and guides them to enrich
// their information (each section is a tile). Reads the account from onboarding state.

import Link from 'next/link';
import { useOnboarding } from '@/context/onboarding';
import { FAMILY_MENU } from '@/lib/family-menu';
import { membersOf } from '@anvaya/domain';

function Ico({ d }: { d: string }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

export default function Dashboard() {
  const { account, fullName, region, memberships, connections } = useOnboarding();

  if (!account) {
    return (
      <div className="anv-card" style={{ padding: 28, maxWidth: 420, textAlign: 'center' }}>
        <h1 className="fam-h1" style={{ marginBottom: 8 }}>Welcome to Anvaya</h1>
        <p className="fam-lead">Create your account to get started.</p>
        <Link href="/signup" className="anv-btn anv-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', border: 'none' }}>Create account →</Link>
      </div>
    );
  }

  const first = (fullName || 'there').split(/\s+/)[0];
  const family = membersOf(memberships, account.circle.circleId).length;
  const tiles = FAMILY_MENU.filter((m) => m.id !== 'overview');

  return (
    <div>
      <div className="fam-hero">
        <h1>Welcome, {first} 👋</h1>
        <p>Let’s build your family record. Add your details, documents, family and accounts — everything stays private, in your {region} region.</p>
      </div>

      <div style={{ display: 'flex', gap: 18, marginBottom: 6, flexWrap: 'wrap' }}>
        <Stat label="Home region" value={region} />
        <Stat label="Family members" value={String(family)} />
        <Stat label="Connected accounts" value={String(connections.length)} />
      </div>

      <h2 className="fam-section-title">Complete your information</h2>
      <div className="fam-grid">
        {tiles.map((m) => (
          m.status === 'soon'
            ? <div key={m.id} className="fam-tile" style={{ opacity: 0.6 }}><span className="fam-tile-ico"><Ico d={m.icon} /></span><h3>{m.label} <span style={{ fontSize: 11, color: '#98A2B3' }}>· soon</span></h3><p>Coming soon.</p></div>
            : <Link key={m.id} href={m.href} className="fam-tile"><span className="fam-tile-ico"><Ico d={m.icon} /></span><h3>{m.label}</h3><p>{TILE_DESC[m.id] ?? ''}</p></Link>
        ))}
      </div>
    </div>
  );
}

const TILE_DESC: Record<string, string> = {
  profile: 'Your name, photo and contact details.',
  identity: 'Passport, national ID and key documents.',
  address: 'Your home address, looked up for your country.',
  family: 'Add the people in your family circle.',
  connections: 'Connect your drive and email to bring in documents.',
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="anv-card" style={{ padding: '14px 18px', minWidth: 130 }}>
      <div style={{ fontSize: 12, color: '#98A2B3', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: '#101828' }}>{value}</div>
    </div>
  );
}
