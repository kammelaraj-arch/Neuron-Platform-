'use client';

// Reusable, jurisdiction-aware consent block. Shows the country's privacy regime, links to the
// Terms and Privacy Policy, and captures the required, specific, revocable consents an account
// holder must give (Terms+Privacy, data processing & residency, age). One component so the legal
// wording stays consistent and compliant across signup and any future consent surface.

import Link from 'next/link';
import type { RegionCode } from '@anvaya/contracts';
import { regimeFor, countryName, LEGAL_LINKS, type LegalConsentState } from '@/lib/legal';

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 12.5, color: '#344054', lineHeight: 1.5, background: '#F8FAFF', border: `1px solid ${checked ? '#A6F4C5' : '#E0EAFF'}`, borderRadius: 12, padding: '11px 13px', cursor: 'pointer', transition: 'border-color .15s' }}>
      <input data-util type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 2, width: 16, height: 16, flexShrink: 0 }} />
      <span>{children}</span>
    </label>
  );
}

export function LegalConsent({ region, value, onChange }: { region: RegionCode; value: LegalConsentState; onChange: (s: LegalConsentState) => void }) {
  const regime = regimeFor(region);
  const set = (patch: Partial<LegalConsentState>) => onChange({ ...value, ...patch });
  const linkStyle = { color: '#4F46E5', fontWeight: 700, textDecoration: 'none' } as const;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p style={{ margin: 0, fontSize: 11.5, color: '#667085', lineHeight: 1.5 }}>
        Your data is stored in <b>{countryName[region] ?? 'your region'}</b> and protected under <b>{regime.full}</b>. You can access, correct, export or delete it — and withdraw consent — at any time.
      </p>
      <Check checked={value.terms} onChange={(v) => set({ terms: v })}>
        I have read and agree to the{' '}
        <Link href={LEGAL_LINKS.terms} target="_blank" style={linkStyle}>Terms of Service</Link> and{' '}
        <Link href={LEGAL_LINKS.privacy} target="_blank" style={linkStyle}>Privacy Policy</Link>.
      </Check>
      <Check checked={value.data} onChange={(v) => set({ data: v })}>
        I consent to Anvaya processing and storing my family’s information in {countryName[region] ?? 'my region'}, under {regime.short}, and understand I can revoke this at any time.
      </Check>
      <Check checked={value.age} onChange={(v) => set({ age: v })}>
        I am 18 or older. (Children are added as guardian-managed members, not account holders.)
      </Check>
    </div>
  );
}
