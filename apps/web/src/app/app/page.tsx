'use client';

// Dashboard — the modern post-login landing. A premium, card-first home: aurora hero with
// a live completion ring, glanceable stats, "needs your attention" prompts derived from the
// real account state, and richly styled section tiles. Reads from onboarding state.

import Link from 'next/link';
import { useOnboarding } from '@/context/onboarding';
import { FAMILY_MENU } from '@/lib/family-menu';
import { membersOf } from '@anvaya/domain';

function Ico({ d, size = 20 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

// Per-tile accent gradient — gives each section its own colour identity.
const TILE_ACCENT: Record<string, string> = {
  profile: 'linear-gradient(135deg,#4F46E5,#7C3AED)',
  identity: 'linear-gradient(135deg,#0A84FF,#06B6D4)',
  address: 'linear-gradient(135deg,#0EA5E9,#22C55E)',
  family: 'linear-gradient(135deg,#F59E0B,#EF4444)',
  bank: 'linear-gradient(135deg,#10B981,#0EA5E9)',
  assets: 'linear-gradient(135deg,#8B5CF6,#EC4899)',
  connections: 'linear-gradient(135deg,#6366F1,#0A84FF)',
};

const TILE_DESC: Record<string, string> = {
  profile: 'Your name, photo and contact details.',
  identity: 'Passport, national ID and key documents.',
  address: 'Your home address, looked up for your country.',
  family: 'Add the people in your family circle.',
  connections: 'Connect your drive and email to bring in documents.',
};

const ARROW = 'M5 12h14M13 6l6 6-6 6';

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
  const hasConn = connections.length > 0;
  const tiles = FAMILY_MENU.filter((m) => m.id !== 'overview');

  // Completion — a real measure of what's been set up so far.
  const steps = [Boolean(fullName), family > 1, hasConn, false /* identity */, false /* address */];
  const done = steps.filter(Boolean).length;
  const pct = Math.round((done / steps.length) * 100);

  // "Needs your attention" — derived from actual state, not faked.
  const attention: { id: string; icon: string; tone: string; bg: string; title: string; sub: string; href: string; cta: string }[] = [];
  if (family <= 1) attention.push({ id: 'fam', icon: 'M17 20v-2a4 4 0 00-3-3.9M9 20v-2a4 4 0 00-6 0v2M12 11a3 3 0 100-6 3 3 0 000 6z', tone: '#B54708', bg: '#FFFAEB', title: 'Add your family', sub: 'Invite the people in your circle to start building the record.', href: '/app/family', cta: 'Add members' });
  if (!hasConn) attention.push({ id: 'conn', icon: 'M13 7l5 5-5 5M3 12h13', tone: '#3538CD', bg: '#EEF4FF', title: 'Connect an account', sub: 'Link your email or drive so Anvaya can organise your documents.', href: '/app/connections', cta: 'Connect' });
  attention.push({ id: 'id', icon: 'M4 5h16v14H4zM8 9h4M8 13h8', tone: '#067647', bg: '#ECFDF3', title: 'Add your identity documents', sub: 'Passport and national ID — kept private and verified.', href: '/app/identity', cta: 'Add documents' });

  const ringR = 34;
  const ringC = 2 * Math.PI * ringR;

  return (
    <div>
      <div className="fam-hero">
        <div className="fam-hero-text">
          <h1>Welcome, {first} 👋</h1>
          <p>Let’s build your family record. Add your details, documents, family and accounts — everything stays private, in your {region} region.</p>
          <div className="fam-hero-actions">
            <Link href="/app/profile" className="fam-hero-btn">Complete your profile <Ico d={ARROW} size={15} /></Link>
            <Link href="/app/connections" className="fam-hero-btn ghost">Connect an account</Link>
          </div>
        </div>
        <div className="fam-ring">
          <svg width="92" height="92" viewBox="0 0 92 92">
            <circle cx="46" cy="46" r={ringR} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="8" />
            <circle cx="46" cy="46" r={ringR} fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={ringC} strokeDashoffset={ringC * (1 - pct / 100)} />
          </svg>
          <div className="fam-ring-label"><b>{pct}%</b><span>complete</span></div>
        </div>
      </div>

      <div className="fam-stats">
        <Stat label="Home region" value={region} icon="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z" grad="linear-gradient(135deg,#0EA5E9,#22C55E)" />
        <Stat label="Family members" value={String(family)} icon="M17 20v-2a4 4 0 00-3-3.9M9 20v-2a4 4 0 00-6 0v2M12 11a3 3 0 100-6 3 3 0 000 6z" grad="linear-gradient(135deg,#F59E0B,#EF4444)" />
        <Stat label="Connected accounts" value={String(connections.length)} icon="M13 7l5 5-5 5M3 12h13" grad="linear-gradient(135deg,#6366F1,#0A84FF)" />
      </div>

      <h2 className="fam-section-title">Recent &amp; notifications</h2>
      {hasConn ? (
        <Link href="/app/inbox" className="fam-alert">
          <span className="fam-alert-ico" style={{ background: '#EEF4FF', color: '#3538CD' }}><Ico d="M4 4h16v12H7l-3 3z" size={18} /></span>
          <span><b>Organising your connected accounts</b><span>Your relevant emails, bills and reminders — filed against the right person or organisation.</span></span>
          <span className="fam-alert-cta">Open inbox →</span>
        </Link>
      ) : (
        <Link href="/app/connections" className="fam-alert">
          <span className="fam-alert-ico" style={{ background: '#EEF4FF', color: '#3538CD' }}><Ico d="M4 4h16v12H7l-3 3z" size={18} /></span>
          <span><b>No messages yet</b><span>Connect your email and phone to see your family’s mail, bills and reminders here — every day.</span></span>
          <span className="fam-alert-cta">Connect →</span>
        </Link>
      )}

      <h2 className="fam-section-title">Needs your attention</h2>
      <div className="fam-attention">
        {attention.map((a) => (
          <Link key={a.id} href={a.href} className="fam-alert">
            <span className="fam-alert-ico" style={{ background: a.bg, color: a.tone }}><Ico d={a.icon} size={18} /></span>
            <span><b>{a.title}</b><span>{a.sub}</span></span>
            <span className="fam-alert-cta">{a.cta} →</span>
          </Link>
        ))}
      </div>

      <h2 className="fam-section-title">Complete your information</h2>
      <div className="fam-grid">
        {tiles.map((m) => (
          m.status === 'soon'
            ? <div key={m.id} className="fam-tile" style={{ opacity: 0.62 }}><span className="fam-tile-ico" style={{ background: TILE_ACCENT[m.id] ?? 'linear-gradient(135deg,#94A3B8,#64748B)' }}><Ico d={m.icon} /></span><h3>{m.label} <span className="fam-soon-tag">soon</span></h3><p>Coming soon.</p></div>
            : <Link key={m.id} href={m.href} className="fam-tile">
                <span className="fam-tile-arrow"><Ico d={ARROW} size={18} /></span>
                <span className="fam-tile-ico" style={{ background: TILE_ACCENT[m.id] ?? 'linear-gradient(135deg,#4F46E5,#0A84FF)' }}><Ico d={m.icon} /></span>
                <h3>{m.label}</h3>
                <p>{TILE_DESC[m.id] ?? ''}</p>
              </Link>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, icon, grad }: { label: string; value: string; icon: string; grad: string }) {
  return (
    <div className="fam-stat">
      <span className="fam-stat-ico" style={{ background: grad }}><Ico d={icon} size={20} /></span>
      <span><span className="l">{label}</span><div className="v">{value}</div></span>
    </div>
  );
}
