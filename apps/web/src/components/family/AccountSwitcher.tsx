'use client';

// Account switcher — one login can own several region-accounts (e.g. an India account and
// a UK account, each with its own data in its own region) and switch between them. There is
// no limit: you can add as many as you like, including more than one in the same country.
// Switching / adding re-issues the session cookie server-side, then we reload so the whole
// app re-hydrates against the now-active account.

import { useEffect, useRef, useState } from 'react';
import type { RegionCode } from '@anvaya/contracts';
import { api, apiEnabled, type AccountSummary } from '@/lib/api';

const REGIONS: { code: RegionCode; label: string }[] = [
  { code: 'IN', label: '🇮🇳 India' }, { code: 'UK', label: '🇬🇧 United Kingdom' }, { code: 'US', label: '🇺🇸 United States' },
];
const flag = (r: string) => REGIONS.find((x) => x.code === r)?.label.split(' ')[0] ?? '🌐';

export function AccountSwitcher({ activeCircleId }: { activeCircleId?: string | null }) {
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newRegion, setNewRegion] = useState<RegionCode>('UK');
  const [newLabel, setNewLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!apiEnabled()) return;
    api.accounts().then(setAccounts).catch(() => { /* not signed in / no backend */ });
  }, []);

  // Close the popover on an outside click.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  if (!apiEnabled() || accounts.length === 0) return null;

  const active = accounts.find((a) => a.circleId === activeCircleId) ?? accounts.find((a) => a.isDefault) ?? accounts[0];

  const switchTo = async (circleId: string) => {
    if (circleId === active?.circleId) { setOpen(false); return; }
    setBusy(true); setError('');
    try { await api.switchAccount(circleId); window.location.reload(); }
    catch { setError('Could not switch account'); setBusy(false); }
  };

  const add = async () => {
    setBusy(true); setError('');
    try { await api.addAccount(newRegion, newLabel.trim() || undefined); window.location.reload(); }
    catch { setError('Could not add account'); setBusy(false); }
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left',
          background: '#fff', border: '1px solid var(--fam-line)', color: 'var(--fam-ink)',
          borderRadius: 10, padding: '8px 10px', cursor: 'pointer',
        }}
      >
        <span style={{ fontSize: 16 }}>{flag(active?.region ?? '')}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{active?.label}</span>
          <span style={{ display: 'block', fontSize: 10.5, color: 'var(--fam-ink-3)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{active?.region} account</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--fam-ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {open && (
        <div style={{
          position: 'absolute', bottom: 'calc(100% + 6px)', left: 0, right: 0, zIndex: 50,
          background: '#fff', border: '1px solid var(--fam-line)', borderRadius: 12,
          boxShadow: '0 12px 32px rgba(16,24,40,.16)', padding: 6, color: 'var(--fam-ink)',
        }}>
          {accounts.map((a) => (
            <button
              key={a.circleId} type="button" disabled={busy} onClick={() => switchTo(a.circleId)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left',
                background: a.circleId === active?.circleId ? 'rgba(79,70,229,.10)' : 'transparent',
                border: 'none', borderRadius: 8, padding: '8px 9px', cursor: 'pointer', color: 'var(--fam-ink)',
              }}
            >
              <span style={{ fontSize: 15 }}>{flag(a.region)}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.label}</span>
              {a.circleId === active?.circleId && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
              )}
            </button>
          ))}

          <div style={{ height: 1, background: 'var(--fam-line)', margin: '6px 4px' }} />

          {!adding ? (
            <button
              type="button" onClick={() => setAdding(true)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', background: 'transparent', border: 'none', borderRadius: 8, padding: '8px 9px', cursor: 'pointer', color: 'var(--fam-accent)', fontSize: 12.5, fontWeight: 700 }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
              Add another country
            </button>
          ) : (
            <div style={{ padding: '6px 6px 4px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <select
                value={newRegion} onChange={(e) => setNewRegion(e.target.value as RegionCode)} disabled={busy}
                style={{ background: '#fff', color: 'var(--fam-ink)', border: '1px solid var(--fam-line)', borderRadius: 8, padding: '7px 9px', fontSize: 12.5 }}
              >
                {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
              </select>
              <input
                value={newLabel} onChange={(e) => setNewLabel(e.target.value)} disabled={busy}
                placeholder={`My ${newRegion} family`}
                style={{ background: '#fff', color: 'var(--fam-ink)', border: '1px solid var(--fam-line)', borderRadius: 8, padding: '7px 9px', fontSize: 12.5 }}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" onClick={add} disabled={busy} style={{ flex: 1, background: '#4F46E5', color: '#fff', border: 'none', borderRadius: 8, padding: '7px 9px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                  {busy ? 'Adding…' : 'Create account'}
                </button>
                <button type="button" onClick={() => setAdding(false)} disabled={busy} style={{ background: 'transparent', color: 'var(--fam-ink-2)', border: '1px solid var(--fam-line)', borderRadius: 8, padding: '7px 9px', fontSize: 12.5, cursor: 'pointer' }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          {error && <p style={{ margin: '4px 6px 2px', fontSize: 11.5, color: '#B42318' }}>{error}</p>}
        </div>
      )}
    </div>
  );
}
