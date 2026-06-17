'use client';

// Control Library gallery — a live, in-browser showcase of the @anvaya/ui-web
// security-aware control library. Demonstration data only (see ./demo.ts); no real
// records. This is the visual counterpart to the contracts/tests.

import { useState } from 'react';
import {
  ThemeProvider,
  Box,
  Stack,
  Text,
  Icon,
  SensitivityBorder,
  SensitivityLabel,
  PermissionBadge,
  AuditBadge,
  VerifiedField,
  MaskedField,
  RedactedField,
  LoadingState,
  EmptyState,
  ErrorState,
} from '@anvaya/ui-web';
import { demoPermissionViewOnly, demoPermissionFull, demoPermissionStepUp } from './demo';

function Section({ title, blurb, children }: { title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: 36 }}>
      <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 4px', color: '#0B1B3A' }}>{title}</h2>
      <p style={{ margin: '0 0 16px', color: '#5B6577', fontSize: 14 }}>{blurb}</p>
      <div style={{ display: 'grid', gap: 16 }}>{children}</div>
    </section>
  );
}

export default function LibraryPage() {
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(false);

  function fakeReveal() {
    // Behaviour stub: simulates the server round-trip the real onRevealRequest performs.
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setRevealed(true);
    }, 700);
  }

  return (
    <ThemeProvider>
      <main style={{ maxWidth: 860, margin: '0 auto', padding: '40px 20px', fontFamily: 'system-ui, sans-serif' }}>
        <a href="/" style={{ color: '#3B6FD4', textDecoration: 'none', fontSize: 14 }}>← Anvaya portal</a>
        <h1 style={{ fontSize: 28, fontWeight: 800, margin: '12px 0 6px', color: '#0B1B3A' }}>
          Anvaya Control Library
        </h1>
        <p style={{ margin: '0 0 8px', color: '#5B6577' }}>
          The security-first, metadata-driven UI controls (<code>@anvaya/ui-web</code>). The trust
          language — sensitivity tiers, masking, provenance, audit — is the product&apos;s #1
          differentiator. Rendering only; all policy/reveal/audit logic lives in{' '}
          <code>@anvaya/ui-core</code>.
        </p>
        <p style={{ margin: '0 0 28px', fontSize: 12, color: '#94A0B5' }}>
          Demonstration data only — not real records.
        </p>

        <Section
          title="Sensitivity tiers (colour + icon + text — never colour alone)"
          blurb="Security level maps to a visual tier: standard (green), sensitive (amber), restricted (red)."
        >
          <SensitivityBorder tier="standard">
            <Text>Standard — public / personal data, shown normally.</Text>
          </SensitivityBorder>
          <SensitivityBorder tier="sensitive">
            <Text>Sensitive — confidential; masked by default, one-tap reveal.</Text>
          </SensitivityBorder>
          <SensitivityBorder tier="restricted">
            <Text>Restricted — secret/sensitive; redacted, PIN step-up to reveal.</Text>
          </SensitivityBorder>
          <Stack direction="row" gap={2}>
            <SensitivityLabel tier="standard" />
            <SensitivityLabel tier="sensitive" />
            <SensitivityLabel tier="restricted" />
          </Stack>
        </Section>

        <Section title="Masking & reveal" blurb="Masked values reveal via a server round-trip; redacted values require permission.">
          <MaskedField
            masked={revealed ? '+91 98765 43210' : '+91 ••••• ••210'}
            busy={busy}
            onReveal={revealed ? undefined : fakeReveal}
            revealLabel="Reveal"
          />
          <RedactedField note="Redacted — you don't have permission to view this field." />
          <Stack direction="row" gap={3}>
            <VerifiedField state="verified" assuranceLevel={0.95} />
            <VerifiedField state="disputed" />
            <VerifiedField state="expired" />
          </Stack>
        </Section>

        <Section title="Permission & audit badges" blurb="The server's decision, surfaced honestly in the UI.">
          <Stack direction="row" gap={2}>
            <PermissionBadge permissions={demoPermissionFull} />
            <PermissionBadge permissions={demoPermissionViewOnly} />
            <PermissionBadge permissions={demoPermissionStepUp} />
            <AuditBadge />
          </Stack>
        </Section>

        <Section title="States (real loading / empty / error — no fake content)" blurb="Every screen handles these explicitly.">
          <LoadingState label="Loading family records…" />
          <EmptyState title="No documents yet" description="Connect a source to begin organising your family's records." />
          <ErrorState message="Couldn't reach the catalogue service." />
        </Section>

        <Section title="Primitives & icons" blurb="The building blocks the controls compose from.">
          <Stack direction="row" gap={2}>
            <Icon name="shield-check" />
            <Icon name="shield-alert" />
            <Icon name="shield-lock" />
          </Stack>
          <Box>
            <Text>Box / Stack / Text primitives, themed via design tokens.</Text>
          </Box>
        </Section>
      </main>
    </ThemeProvider>
  );
}
