'use client';

// Inbox — the daily home for the family's messages. Emails, SMS and calls from connected
// accounts are linked to the person or organisation they concern (the entity-linker), so
// you can read everything as one stream or filter to a family member or an organisation
// (CRM-style 360°). No business data is invented: until accounts are connected and synced,
// this shows honest connect/organising states; the entity rail is built from your real
// family + the organisations seen in your data.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { EntityLink, EntityRef } from '@anvaya/contracts';
import { itemsForEntity } from '@anvaya/domain';
import { useOnboarding } from '@/context/onboarding';

function Ico({ d, size = 18 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

type Filter = { kind: 'all' } | { kind: 'family' } | { kind: 'orgs' } | { kind: 'entity'; ref: EntityRef; label: string };

export default function InboxPage() {
  const { account, people, connections } = useOnboarding();
  const [filter, setFilter] = useState<Filter>({ kind: 'all' });

  const hasConn = connections.length > 0;

  // Entity rail from real entered data: the family members (persons). Organisations would
  // be discovered from synced mail; none until the backend connects.
  const familyEntities = useMemo(
    () => Object.entries(people).map(([id, meta]) => ({ ref: { kind: 'person' as const, id }, label: meta.name })),
    [people],
  );

  // Linked items arrive from the backend sync; none yet.
  const links: EntityLink[] = useMemo(() => [], []);
  const visible = useMemo(() => {
    if (filter.kind === 'entity') return itemsForEntity(links, filter.ref);
    if (filter.kind === 'orgs') return links.filter((l) => l.entity.kind === 'organisation');
    if (filter.kind === 'family') return links.filter((l) => l.entity.kind === 'person');
    return links;
  }, [filter, links]);

  if (!account) {
    return <div><h1 className="fam-h1">Inbox</h1><p className="fam-lead">Create your account to start bringing in your family’s messages.</p><Link href="/signup" className="anv-btn anv-btn-primary" style={{ border: 'none', textDecoration: 'none', display: 'inline-flex' }}>Create account →</Link></div>;
  }

  return (
    <div>
      <h1 className="fam-h1">Inbox</h1>
      <p className="fam-lead">Your family’s emails, messages and calls — each one filed against the person or organisation it concerns. Pick a name on the left to see everything from them.</p>

      <div className="inbox-layout">
        {/* Entity rail (CRM 360 filter) */}
        <aside className="inbox-rail">
          <button type="button" className={`inbox-ent${filter.kind === 'all' ? ' is-active' : ''}`} onClick={() => setFilter({ kind: 'all' })}>
            <span className="inbox-ent-ico" style={{ background: 'linear-gradient(135deg,#4F46E5,#0A84FF)' }}><Ico d="M4 4h16v12H7l-3 3z" /></span>
            <span className="inbox-ent-main"><b>All messages</b><span>Everything, newest first</span></span>
          </button>
          <button type="button" className={`inbox-ent${filter.kind === 'family' ? ' is-active' : ''}`} onClick={() => setFilter({ kind: 'family' })}>
            <span className="inbox-ent-ico" style={{ background: 'linear-gradient(135deg,#F59E0B,#EF4444)' }}><Ico d="M17 20v-2a4 4 0 00-3-3.9M9 20v-2a4 4 0 00-6 0v2M12 11a3 3 0 100-6 3 3 0 000 6z" /></span>
            <span className="inbox-ent-main"><b>Family</b><span>Mail to &amp; from your people</span></span>
          </button>
          <button type="button" className={`inbox-ent${filter.kind === 'orgs' ? ' is-active' : ''}`} onClick={() => setFilter({ kind: 'orgs' })}>
            <span className="inbox-ent-ico" style={{ background: 'linear-gradient(135deg,#10B981,#0EA5E9)' }}><Ico d="M3 10l9-6 9 6M4 10v9h16v-9" /></span>
            <span className="inbox-ent-main"><b>Organisations</b><span>Banks, schools, utilities…</span></span>
          </button>

          {familyEntities.length > 0 && <div className="inbox-rail-head">Your people</div>}
          {familyEntities.map((e) => (
            <button key={e.ref.id} type="button" className={`inbox-ent${filter.kind === 'entity' && filter.ref.id === e.ref.id ? ' is-active' : ''}`} onClick={() => setFilter({ kind: 'entity', ref: e.ref, label: e.label })}>
              <span className="inbox-ent-avatar">{e.label.slice(0, 1).toUpperCase()}</span>
              <span className="inbox-ent-main"><b>{e.label}</b></span>
            </button>
          ))}
        </aside>

        {/* Message stream */}
        <div className="inbox-stream">
          {!hasConn ? (
            <div className="inbox-empty">
              <span className="inbox-empty-ico"><Ico d="M4 4h16v12H7l-3 3z" size={26} /></span>
              <h3>No messages yet</h3>
              <p>Connect your email and phone so Anvaya can bring in your family’s mail, bills and reminders — and file each one against the right person or organisation.</p>
              <Link href="/app/connections" className="anv-btn anv-btn-primary" style={{ border: 'none', textDecoration: 'none', display: 'inline-flex' }}>Connect an account →</Link>
            </div>
          ) : visible.length === 0 ? (
            <div className="inbox-empty">
              <span className="inbox-empty-ico"><Ico d="M12 6v6l4 2" size={26} /></span>
              <h3>Organising your messages</h3>
              <p>Your connected accounts are syncing. As messages come in, they’ll be linked to the right family member or organisation and appear here{filter.kind === 'entity' ? ` for ${filter.label}` : ''}.</p>
            </div>
          ) : (
            <div className="inbox-list">{/* message rows render here when synced */}</div>
          )}
        </div>
      </div>
    </div>
  );
}
