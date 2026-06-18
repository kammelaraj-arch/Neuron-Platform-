'use client';

// Glossary — the reference for the icons, colours and markers used across every Anvaya
// control. The field chrome shows icons ONLY (no words) to stay clean; this page is
// where people look up what each one means. Pulls the same Icon set + tier colours the
// controls use, so it can never drift from what's on screen.

import type { ReactNode } from 'react';
import { ThemeProvider, Icon, type IconName } from '@anvaya/ui-web';

const GREEN = '#1B7A3D';
const AMBER = '#9A6700';
const RED = '#B11F1F';
const GREY = '#5B6472';

function Row({ mark, name, swatch, desc }: { mark: ReactNode; name: string; swatch?: string; desc: string }) {
  return (
    <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '13px 0', borderBottom: '1px solid #F1F3F6' }}>
      <span style={{ width: 34, display: 'inline-flex', justifyContent: 'center', flexShrink: 0, paddingTop: 1 }}>{mark}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 14, color: '#1F2A3D' }}>{name}</strong>
          {swatch ? <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, background: swatch, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }} /> : null}
        </div>
        <div style={{ fontSize: 13, color: '#5B6472', marginTop: 3, lineHeight: 1.5 }}>{desc}</div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="anv-card" style={{ padding: '18px 20px' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700, color: '#1F2A3D' }}>{title}</h2>
      {children}
    </section>
  );
}

const pill = (fg: string, bg: string, label: string) => (
  <span className="anv-pill" style={{ color: fg, background: bg }}><span className="dot" />{label}</span>
);
const tierIconMark = (name: IconName, color: string) => <Icon name={name} size={19} color={color} />;

export default function GlossaryPage() {
  return (
    <main>
      <h1 className="admin-h1">Glossary — icons &amp; colours</h1>
      <p className="admin-lead">
        Controls show <strong>icons only</strong> (no words) to stay clean and work in every language.
        This page is the reference: what each icon and colour means. It uses the exact same icon set
        and tier colours as the live controls, so it always matches what you see.
      </p>

      <ThemeProvider>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 760 }}>
          <Section title="Sensitivity tiers (the icon before each field label)">
            <Row mark={tierIconMark('shield-check', GREEN)} name="Standard" swatch={GREEN}
              desc="Green shield-check. The value is visible to anyone allowed to view the record — no masking." />
            <Row mark={tierIconMark('security', AMBER)} name="Sensitive" swatch={AMBER}
              desc="Amber shield. Masked by default; one tap reveals it. Every reveal is written to the audit log." />
            <Row mark={tierIconMark('block', RED)} name="Restricted" swatch={RED}
              desc="Red block. Redacted; revealing requires a PIN step-up. Reveals and denials are both audited." />
          </Section>

          <Section title="Field markers">
            <Row mark={<span style={{ color: RED, fontSize: 18, fontWeight: 700, lineHeight: 1 }}>*</span>} name="Required"
              desc="A red asterisk after the label means the field must be completed before saving." />
            <Row mark={tierIconMark('shield-check', GREEN)} name="Verified"
              desc="A green shield-check on the right of the label means the value has been verified against a source document. Hover it for the assurance percentage." />
            <Row mark={<Icon name="info" size={17} color={GREY} />} name="Information (i)"
              desc="Hover or click for the field's provenance: who set it, when, the source document, who can see it, and a link into the audit trail." />
            <Row mark={<Icon name="fact_check" size={17} color={GREY} />} name="Audited"
              desc="Sensitive actions — view, reveal, edit, share, export — are recorded in a tamper-evident, hash-chained audit log." />
            <Row mark={<Icon name="lock" size={16} color={GREY} />} name="Stored key"
              desc="A small monospace chip (e.g. on the address / linked-person controls) shows the stable id actually stored — the human-readable text is only the display." />
          </Section>

          <Section title="Grid status pills">
            <Row mark={pill(GREEN, 'rgba(27,122,61,0.12)', 'Verified')} name="Verified" swatch={GREEN}
              desc="Confirmed / complete — e.g. a verified person or document." />
            <Row mark={pill(AMBER, 'rgba(154,103,0,0.13)', 'Pending')} name="Pending" swatch={AMBER}
              desc="In progress / awaiting verification." />
            <Row mark={pill(RED, 'rgba(177,31,31,0.11)', 'Unverified')} name="Unverified" swatch={RED}
              desc="Not yet verified — needs attention." />
          </Section>

          <Section title="Grid cell visuals">
            <Row mark={<span className="anv-heat" style={{ background: 'color-mix(in srgb, var(--g-accent) 38%, transparent)', minWidth: 0, padding: '2px 7px' }}>142</span>} name="Value heatmap"
              desc="Numeric cells tint deeper as the value grows, so the largest values stand out at a glance. The tint follows the grid's colour theme." />
            <Row mark={<span style={{ display: 'inline-block', width: 26, height: 7, borderRadius: 999, background: 'linear-gradient(90deg,#2B95FF,#0A84FF)' }} />} name="Progress bar"
              desc="Shows a 0–100% measure (for example, assurance) as a filled track with the percentage beside it." />
            <Row mark={<span style={{ display: 'inline-block', width: 4, height: 20, borderRadius: 2, background: AMBER }} />} name="Field-card accent stripe"
              desc="On the Control Library, the coloured stripe down the left edge of each field card repeats its sensitivity tier (green / amber / red)." />
          </Section>
        </div>
      </ThemeProvider>
    </main>
  );
}
