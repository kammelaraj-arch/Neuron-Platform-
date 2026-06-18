'use client';

// Public Glossary — the icon & colour reference, available to everyone (not just admins).
// Shares its body with /admin/glossary so the two never drift.

import Link from 'next/link';
import { GlossaryContent } from '../../components/glossary-content';

export default function PublicGlossaryPage() {
  return (
    <main style={{ minHeight: '100vh', background: '#F4F6FA', padding: '32px 20px' }}>
      <div style={{ maxWidth: 800, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#101828', letterSpacing: '-0.02em' }}>Anvaya — Glossary</h1>
          <Link href="/" style={{ fontSize: 13, color: '#0A84FF', fontWeight: 600, textDecoration: 'none' }}>← Home</Link>
        </div>
        <p style={{ margin: '0 0 18px', fontSize: 14, color: '#475467', maxWidth: 720, lineHeight: 1.55 }}>
          Anvaya controls show <strong>icons only</strong> (no words) to stay clean and work in every
          language. This page explains what each icon and colour means — sensitivity tiers, field
          markers, status pills and grid visuals — using the exact same icons you see on screen.
        </p>
        <GlossaryContent />
        <p style={{ marginTop: 20, fontSize: 12, color: '#98A2B3' }}>Anvaya — Family Digital Twin Platform · OneNess Technologies</p>
      </div>
    </main>
  );
}
