'use client';

// "Your country profiles" — shown at the top of My profile. One login can hold a profile in each
// country it lives in/relates to (e.g. My UK + My India), each stored in that country's region and
// switchable. Pick a chip to switch (then view/edit it); "+ Add country profile" creates a new
// in-country profile with the same login. Mirrors the signup cross-country model.

import { useEffect, useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, ApiError, type AccountSummary } from '@/lib/api';

const COUNTRY: Record<RegionCode, string> = { IN: 'India', UK: 'United Kingdom', US: 'United States' };
const ALL: RegionCode[] = ['UK', 'IN', 'US'];

export function CountryProfileBar() {
  const [accounts, setAccounts] = useState<AccountSummary[] | null>(null);
  const [activeCircle, setActiveCircle] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!apiEnabled()) { setAccounts([]); return; }
    Promise.all([api.accounts(), api.me()])
      .then(([a, m]) => { setAccounts(a); setActiveCircle(m.circleId ?? ''); })
      .catch(() => setAccounts([]));
  }, []);

  const switchTo = async (a: AccountSummary) => {
    if (a.circleId === activeCircle || busy) return;
    setBusy(true); setErr('');
    try { await api.switchAccount(a.circleId); window.location.reload(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not switch profile.'); setBusy(false); }
  };
  const add = async (region: RegionCode) => {
    setBusy(true); setErr(''); setAdding(false);
    try { await api.addAccount(region, `My ${COUNTRY[region] ?? region} profile`); window.location.reload(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not add the profile.'); setBusy(false); }
  };

  if (accounts === null) return null;
  const have = new Set(accounts.map((a) => a.region));
  const addable = ALL.filter((r) => !have.has(r));

  return (
    <div className="anv-card" style={{ padding: '12px 16px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', border: '1px solid var(--fam-line)', borderRadius: 14 }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: '#667085', marginRight: 2 }}>Your profiles</span>
      {accounts.map((a) => {
        const active = a.circleId === activeCircle;
        return (
          <button key={a.circleId} type="button" disabled={busy} onClick={() => void switchTo(a)}
            title={active ? 'Current profile' : `Switch to your ${COUNTRY[a.region] ?? a.region} profile`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, padding: '6px 12px', borderRadius: 999, cursor: active ? 'default' : 'pointer',
              color: active ? '#fff' : '#3538CD', background: active ? 'linear-gradient(135deg,#4F46E5,#0A84FF)' : '#EEF4FF', border: `1px solid ${active ? 'transparent' : '#D9E2FE'}` }}>
            My {a.region}{a.isDefault ? ' · default' : ''}{active ? <Icon name="check" size={13} color="#fff" /> : null}
          </button>
        );
      })}
      {addable.length > 0 && (
        <span style={{ position: 'relative', display: 'inline-flex' }}>
          <button type="button" disabled={busy} onClick={() => setAdding((o) => !o)} className="anv-btn" style={{ fontSize: 12.5 }}>
            <Icon name="add" size={14} color="#4F46E5" /> Add country profile
          </button>
          {adding && (
            <div style={{ position: 'absolute', top: '120%', left: 0, zIndex: 30, minWidth: 200, background: '#fff', border: '1px solid #E4E7EC', borderRadius: 10, boxShadow: '0 10px 28px rgba(16,24,40,.18)', padding: 6 }}>
              {addable.map((r) => (
                <button key={r} type="button" onClick={() => void add(r)} disabled={busy}
                  style={{ display: 'flex', width: '100%', textAlign: 'left', gap: 8, border: 'none', background: 'transparent', borderRadius: 8, padding: '8px 10px', cursor: 'pointer', fontSize: 13, color: '#1F2A3D' }}>
                  <Icon name="place" size={14} color="#0A6CE0" /> My {COUNTRY[r]} profile
                </button>
              ))}
              <p style={{ margin: '4px 8px 2px', fontSize: 10.5, color: '#98A2B3', lineHeight: 1.4 }}>Same name &amp; date of birth; its own documents &amp; address. Stored in that country.</p>
            </div>
          )}
        </span>
      )}
      {busy && <span style={{ fontSize: 12, color: '#98A2B3' }}>Working…</span>}
      {err && <span style={{ fontSize: 12, color: '#B42318', fontWeight: 600 }}>{err}</span>}
    </div>
  );
}
