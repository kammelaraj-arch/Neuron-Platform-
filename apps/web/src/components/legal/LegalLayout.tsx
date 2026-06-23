// Shared chrome for the public legal pages (Privacy Policy, Terms). Light, readable, crawlable
// (server-rendered) — these URLs are referenced by the Google OAuth consent screen, so they must
// be public and stable.

import Link from 'next/link';
import type { ReactNode } from 'react';

export function LegalLayout({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: '32px 22px 80px', color: '#1F2A3D', fontSize: 15, lineHeight: 1.7 }}>
      <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, textDecoration: 'none', marginBottom: 28 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/anvaya-mark.svg" alt="Anvaya" width={38} height={38} style={{ borderRadius: 11 }} />
        <span style={{ fontWeight: 800, fontSize: 19, color: '#0F172A' }}>Anvaya</span>
      </Link>
      <h1 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.5px', margin: '0 0 4px', color: '#0F172A' }}>{title}</h1>
      <p style={{ color: '#64748B', fontSize: 13.5, margin: '0 0 28px' }}>Last updated: {updated}</p>
      {children}
      <hr style={{ border: 'none', borderTop: '1px solid #E5E9F0', margin: '40px 0 20px' }} />
      <p style={{ fontSize: 13, color: '#64748B' }}>
        <Link href="/privacypolicy" style={{ color: '#4F46E5' }}>Privacy Policy</Link>
        {' · '}
        <Link href="/tc" style={{ color: '#4F46E5' }}>Terms &amp; Conditions</Link>
        {' · '}
        <a href="mailto:privacy@anvaya.one" style={{ color: '#4F46E5' }}>privacy@anvaya.one</a>
      </p>
      <p style={{ fontSize: 12, color: '#94A3B8', marginTop: 8 }}>Anvaya is operated by OneNess Technologies. Anvaya, anvaya.one.</p>
    </main>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 style={{ fontSize: 19, fontWeight: 750, margin: '30px 0 8px', color: '#0F172A' }}>{children}</h2>;
}
export function P({ children }: { children: ReactNode }) {
  return <p style={{ margin: '0 0 12px', color: '#334155' }}>{children}</p>;
}
export function UL({ children }: { children: ReactNode }) {
  return <ul style={{ margin: '0 0 12px', paddingLeft: 22, color: '#334155' }}>{children}</ul>;
}
