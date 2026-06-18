'use client';

// Step 1 — Register. Collects the essentials and provisions the account via the real
// @anvaya/domain createAccount (org + family circle + owner + owner membership, region-
// pinned), held in onboarding context. Real auth/persistence are M2.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RegionCode } from '@anvaya/contracts';
import { useOnboarding } from '@/context/onboarding';
import { Stepper } from '@/components/family/Stepper';

const REGIONS: { code: RegionCode; label: string }[] = [
  { code: 'IN', label: '🇮🇳 India' }, { code: 'UK', label: '🇬🇧 United Kingdom' }, { code: 'US', label: '🇺🇸 United States' },
];

export default function SignupPage() {
  const router = useRouter();
  const { register } = useOnboarding();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [region, setRegion] = useState<RegionCode>('IN');
  const [consent, setConsent] = useState(false);

  const lastName = fullName.trim().split(/\s+/).slice(-1)[0] || '';
  const orgName = (familyName.trim() || (lastName ? `${lastName} family` : 'My family'));
  const valid = fullName.trim() && /.+@.+\..+/.test(email) && consent;

  const submit = () => {
    if (!valid) return;
    register({ fullName: fullName.trim(), email: email.trim(), username: email.trim(), orgName, region });
    router.push('/onboarding');
  };

  return (
    <main>
      <Stepper current={0} />
      <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 800, color: '#101828', letterSpacing: '-0.02em' }}>Create your family account</h1>
      <p style={{ margin: '0 0 20px', fontSize: 15, color: '#475467', lineHeight: 1.55, maxWidth: 560 }}>
        Anvaya brings your family’s scattered information — across drives, email and paper — into one
        trusted, private place. Your data is pinned to your home region and never leaves it.
      </p>

      <div className="anv-card" style={{ padding: 22, maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: '#475467' }}>
          Your full name
          <input className="anv-input" placeholder="e.g. Asha Mehta" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: '#475467' }}>
          Email
          <input className="anv-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: '#475467' }}>
          Family name <span style={{ color: '#98A2B3' }}>(optional)</span>
          <input className="anv-input" placeholder={lastName ? `${lastName} family` : 'My family'} value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: '#475467' }}>
          Home region <span style={{ color: '#98A2B3' }}>(where your data lives — can’t be changed later)</span>
          <select className="anv-select" value={region} onChange={(e) => setRegion(e.target.value as RegionCode)}>
            {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
          </select>
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 9, fontSize: 13, color: '#475467', lineHeight: 1.4 }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 2 }} />
          I agree that Anvaya will store my family’s information securely in my home region, and I can revoke access at any time.
        </label>
        <button type="button" className="anv-btn anv-btn-primary" onClick={submit} disabled={!valid} style={{ border: 'none', padding: '12px 16px', fontSize: 15 }}>
          Create account &amp; continue
        </button>
      </div>
    </main>
  );
}
