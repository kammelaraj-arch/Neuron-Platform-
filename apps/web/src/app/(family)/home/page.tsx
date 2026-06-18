'use client';

// Post-onboarding Home — the "magic moment": a summary of the family account just set up,
// read entirely from the onboarding context (profile + family + connected accounts).

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { connectorLabel, isSyncable, membersOf } from '@anvaya/domain';
import { useOnboarding } from '@/context/onboarding';

const ROLE_COLOR: Record<string, string> = { owner: '#1B7A3D', admin: '#0A6CE0', guardian: '#9A6700', member: '#5B6472', viewer: '#5B6472' };

export default function HomePage() {
  const router = useRouter();
  const { account, fullName, email, region, people, memberships, connections } = useOnboarding();

  useEffect(() => { if (!account) router.replace('/signup'); }, [account, router]);
  if (!account) return null;

  const first = fullName.split(/\s+/)[0] || 'there';
  const members = membersOf(memberships, account.circle.circleId);

  return (
    <main>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(27,122,61,0.12)', color: '#1B7A3D', borderRadius: 999, padding: '5px 12px', fontSize: 13, fontWeight: 700, marginBottom: 12 }}>✓ You’re all set</div>
      <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 800, color: '#101828', letterSpacing: '-0.02em' }}>Welcome, {first}</h1>
      <p style={{ margin: '0 0 22px', fontSize: 15, color: '#475467', maxWidth: 620, lineHeight: 1.55 }}>
        Your family account is created in the <strong>{region}</strong> region. Here’s what we’ll start
        organising for you — your profile, your family, and the accounts you connected.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px,1fr))', gap: 16 }}>
        <section className="anv-card" style={{ padding: 18 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>Your profile</h2>
          <Row k="Name" v={fullName} />
          <Row k="Email" v={email} />
          <Row k="Family" v={account.organisation.name} />
          <Row k="Region" v={region} />
        </section>

        <section className="anv-card" style={{ padding: 18 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>Your family · {members.length}</h2>
          {members.map((m) => {
            const meta = people[m.personId];
            return (
              <div key={m.personId} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13.5 }}>
                <span style={{ color: '#1C2433' }}>{meta?.name ?? m.personId} <span style={{ color: '#98A2B3', textTransform: 'capitalize' }}>· {(meta?.relationship ?? '').replace(/_/g, ' ')}</span></span>
                <span style={{ fontSize: 12, fontWeight: 700, color: ROLE_COLOR[m.role] ?? '#5B6472', textTransform: 'capitalize' }}>{m.role}</span>
              </div>
            );
          })}
        </section>

        <section className="anv-card" style={{ padding: 18 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>Connected accounts · {connections.length}</h2>
          {connections.length === 0 ? (
            <p style={{ fontSize: 13.5, color: '#667085', margin: 0 }}>None yet — you can connect your drive or email any time.</p>
          ) : connections.map((c) => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13.5 }}>
              <span style={{ color: '#1C2433' }}>{connectorLabel(c.kind)}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: isSyncable(c) ? '#1B7A3D' : '#B11F1F' }}>{isSyncable(c) ? 'Connected' : 'Needs auth'}</span>
            </div>
          ))}
        </section>
      </div>

      <div className="anv-card" style={{ padding: 18, marginTop: 16 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>What happens next</h2>
        <p style={{ margin: 0, fontSize: 13.5, color: '#475467', lineHeight: 1.55 }}>
          Anvaya will organise the documents and information from your connected accounts into
          structured, verified facts — and show you <em>“here’s everything important we found about
          your family.”</em> Your data stays in your region; you control who sees what.
        </p>
      </div>
    </main>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div style={{ display: 'flex', gap: 10, padding: '4px 0', fontSize: 13.5 }}>
      <span style={{ color: '#98A2B3', minWidth: 72 }}>{k}</span>
      <span style={{ color: '#1C2433', fontWeight: 500 }}>{v}</span>
    </div>
  );
}
