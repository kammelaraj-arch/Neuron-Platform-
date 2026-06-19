'use client';

// Dashboard — the daily command center. A full-width digest that surfaces what matters
// today with clear priority separation: "Needs your attention" (action required, urgent
// first) vs "For your information" (FYI), an "Upcoming" reminder timeline so nothing is
// missed, a family glance, and quick access to the Information Library. Items are derived
// from real account state; mail-driven items light up once accounts are connected (no fake
// business data).

import Link from 'next/link';
import { useOnboarding } from '@/context/onboarding';
import { membersOf } from '@anvaya/domain';
import { INFO_LIBRARY } from '@/lib/info-library';

function Ico({ d, size = 18 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

const AV_GRAD = ['linear-gradient(135deg,#6366F1,#0A84FF)', 'linear-gradient(135deg,#EC4899,#EF4444)', 'linear-gradient(135deg,#F59E0B,#EAB308)', 'linear-gradient(135deg,#10B981,#0EA5E9)', 'linear-gradient(135deg,#8B5CF6,#6366F1)'];

export default function Dashboard() {
  const { account, fullName, region, people, memberships, connections } = useOnboarding();

  if (!account) {
    return (
      <div className="dash-card" style={{ padding: 28, maxWidth: 420, textAlign: 'center' }}>
        <h1 className="fam-h1" style={{ marginBottom: 8 }}>Welcome to Anvaya</h1>
        <p className="fam-lead">Create your account to get started.</p>
        <Link href="/signup" className="anv-btn anv-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', border: 'none' }}>Create account →</Link>
      </div>
    );
  }

  const first = (fullName || 'there').split(/\s+/)[0];
  const familyRows = membersOf(memberships, account.circle.circleId);
  const family = familyRows.length;
  const hasConn = connections.length > 0;
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  // Completion ring.
  const steps = [Boolean(fullName), family > 1, hasConn, false, false];
  const pct = Math.round((steps.filter(Boolean).length / steps.length) * 100);
  const ringR = 30;
  const ringC = 2 * Math.PI * ringR;

  // "Needs your attention" — action items derived from real setup state (urgent first).
  const attention: { id: string; icon: string; tone: string; bg: string; title: string; sub: string; href: string; when: string; whenCls: string; level: string }[] = [];
  if (family <= 1) attention.push({ id: 'fam', icon: 'M17 20v-2a4 4 0 00-3-3.9M9 20v-2a4 4 0 00-6 0v2M12 11a3 3 0 100-6 3 3 0 000 6z', tone: '#B54708', bg: '#FFFAEB', title: 'Add your family', sub: 'Build the record for the people in your circle.', href: '/app/family', when: 'To do', whenCls: 'dash-when-amber', level: 'warn' });
  if (!hasConn) attention.push({ id: 'conn', icon: 'M13 7l5 5-5 5M3 12h13', tone: '#B42318', bg: '#FEF3F2', title: 'Connect your email & phone', sub: 'So we can surface bills, renewals and reminders for you.', href: '/app/connections', when: 'Important', whenCls: 'dash-when-red', level: 'urgent' });
  attention.push({ id: 'id', icon: 'M4 5h16v14H4zM8 9h4M8 13h8', tone: '#3538CD', bg: '#EEF4FF', title: 'Add identity documents', sub: 'Passport and national ID — kept private and verified.', href: '/app/identity', when: 'To do', whenCls: 'dash-when-grey', level: 'normal' });

  const libTop = INFO_LIBRARY.slice(0, 8);

  return (
    <div>
      <div className="dash-hero">
        <div>
          <h1>Good to see you, {first} 👋</h1>
          <p className="sub">{today} · here’s what matters today. Everything stays private, in your {region} region.</p>
        </div>
        <div className="fam-ring" style={{ width: 76, height: 76 }}>
          <svg width="76" height="76" viewBox="0 0 76 76">
            <circle cx="38" cy="38" r={ringR} fill="none" stroke="#E9EDF5" strokeWidth="7" />
            <circle cx="38" cy="38" r={ringR} fill="none" stroke="url(#g)" strokeWidth="7" strokeLinecap="round" strokeDasharray={ringC} strokeDashoffset={ringC * (1 - pct / 100)} transform="rotate(-90 38 38)" />
            <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4F46E5" /><stop offset="1" stopColor="#0A84FF" /></linearGradient></defs>
          </svg>
          <div className="fam-ring-label" style={{ color: '#101828' }}><b style={{ fontSize: 18 }}>{pct}%</b><span style={{ color: '#8A94A6' }}>set up</span></div>
        </div>
      </div>

      <div className="dash-grid">
        {/* MAIN COLUMN */}
        <div className="dash-col">
          {/* Needs your attention (important) */}
          <section className="dash-card">
            <div className="dash-card-head">
              <span className="pip" style={{ background: 'linear-gradient(135deg,#F04438,#F79009)' }}><Ico d="M12 9v4M12 17h.01M10.3 3.9l-8 14A2 2 0 004 21h16a2 2 0 001.7-3l-8-14a2 2 0 00-3.4 0z" size={16} /></span>
              <h2>Needs your attention</h2>
              <span className="badge" style={{ background: '#FEF3F2', color: '#B42318' }}>{attention.length}</span>
            </div>
            <div className="dash-card-body">
              {attention.map((a) => (
                <Link key={a.id} href={a.href} className={`dash-row ${a.level}`}>
                  <span className="dash-row-ico" style={{ background: a.bg, color: a.tone }}><Ico d={a.icon} size={17} /></span>
                  <span className="dash-row-main"><b>{a.title}</b><span>{a.sub}</span></span>
                  <span className={`dash-row-when ${a.whenCls}`}>{a.when}</span>
                </Link>
              ))}
            </div>
          </section>

          {/* For your information (FYI) */}
          <section className="dash-card">
            <div className="dash-card-head">
              <span className="pip" style={{ background: 'linear-gradient(135deg,#0A84FF,#06B6D4)' }}><Ico d="M12 16v-4M12 8h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" size={16} /></span>
              <h2>For your information</h2>
            </div>
            {hasConn ? (
              <div className="dash-card-body">
                <Link href="/app/inbox" className="dash-row">
                  <span className="dash-row-ico" style={{ background: '#EEF4FF', color: '#3538CD' }}><Ico d="M4 4h16v12H7l-3 3z" size={17} /></span>
                  <span className="dash-row-main"><b>Organising your messages</b><span>Statements, receipts and updates will appear here as they arrive.</span></span>
                  <span className="dash-row-when dash-when-grey">Inbox</span>
                </Link>
              </div>
            ) : (
              <div className="dash-empty">Connect an account and your bills, statements and updates will be summarised here. <Link href="/app/connections">Connect →</Link></div>
            )}
          </section>
        </div>

        {/* SIDE COLUMN */}
        <div className="dash-col">
          {/* Upcoming reminders */}
          <section className="dash-card">
            <div className="dash-card-head">
              <span className="pip" style={{ background: 'linear-gradient(135deg,#7C3AED,#6366F1)' }}><Ico d="M8 2v4M16 2v4M4 8h16M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1z" size={16} /></span>
              <h2>Upcoming</h2>
            </div>
            <div className="dash-empty">Renewals, expiries and due dates will appear here — passport expiry, insurance renewal, bill due dates — so you never miss them. {hasConn ? 'We’re scanning your accounts.' : <Link href="/app/connections">Connect to begin →</Link>}</div>
          </section>

          {/* Family glance */}
          <section className="dash-card">
            <div className="dash-card-head">
              <span className="pip" style={{ background: 'linear-gradient(135deg,#F59E0B,#EF4444)' }}><Ico d="M17 20v-2a4 4 0 00-3-3.9M9 20v-2a4 4 0 00-6 0v2M12 11a3 3 0 100-6 3 3 0 000 6z" size={16} /></span>
              <h2>Your family</h2>
              <Link href="/app/family" className="badge" style={{ background: '#EEF4FF', color: '#3538CD', textDecoration: 'none' }}>Manage</Link>
            </div>
            <div className="dash-fam">
              {familyRows.map((m, i) => {
                const meta = people[m.personId];
                return (
                  <Link key={m.personId} href="/app/inbox" className="dash-fam-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                    <span className="dash-fam-av" style={{ background: AV_GRAD[i % AV_GRAD.length] }}>{(meta?.name ?? '?').slice(0, 1).toUpperCase()}</span>
                    <span><b style={{ display: 'block' }}>{meta?.name ?? m.personId}</b><span style={{ textTransform: 'capitalize' }}>{(meta?.relationship ?? m.role).replace(/_/g, ' ')}</span></span>
                  </Link>
                );
              })}
              {family <= 1 && <Link href="/app/family" className="dash-empty" style={{ display: 'block', textDecoration: 'none' }}>Add your family members →</Link>}
            </div>
          </section>
        </div>
      </div>

      {/* Information Library quick access */}
      <section className="dash-card" style={{ marginTop: 18 }}>
        <div className="dash-card-head">
          <span className="pip" style={{ background: 'linear-gradient(135deg,#4F46E5,#0A84FF)' }}><Ico d="M4 6a2 2 0 012-2h6v16H6a2 2 0 00-2 2zM20 6a2 2 0 00-2-2h-6v16h6a2 2 0 012 2z" size={16} /></span>
          <h2>Information library</h2>
          <Link href="/app/library" className="badge" style={{ background: '#EEF4FF', color: '#3538CD', textDecoration: 'none' }}>Open all</Link>
        </div>
        <div className="dash-lib">
          {libTop.map((c) => (
            <Link key={c.id} href="/app/library" className="dash-lib-chip">
              <span className="dash-lib-ico" style={{ background: c.accent }}><Ico d={c.icon} size={17} /></span>
              <span><b>{c.label}</b><span>{c.types.length} types</span></span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
