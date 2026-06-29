'use client';

// Company control — search & select a verified organisation from the per-country company registry,
// exactly mirroring the address control: the host injects `contract.onCompanySearch` (UK → Companies
// House via the governed dedapi channel; other countries plug in their registry). The control NEVER
// hard-codes results and offers NO free-text entry — when the lookup isn't configured it says so.
// Only the data point differs from the address control; the interaction is the same search-and-select.

import { useEffect, useRef, useState } from 'react';
import type { CompanyHit } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';
import type { ControlBodyProps } from './media';

export function CompanyControl({ contract, value, onChange }: ControlBodyProps) {
  const current = typeof value === 'string' ? value : (contract.value as string) ?? '';
  const search = contract.onCompanySearch;
  const controlled = onChange !== undefined;

  const [q, setQ] = useState(current);
  const [hits, setHits] = useState<CompanyHit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [picked, setPicked] = useState(Boolean(current));
  const boxRef = useRef<HTMLDivElement>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { setQ(current); if (current) setPicked(true); }, [current]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const runSearch = (term: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    const t = term.trim();
    if (!search) { setMsg('Company verification isn’t configured yet.'); return; }
    if (t.length < 2) { setHits([]); setMsg(''); return; }
    debounce.current = setTimeout(async () => {
      setBusy(true); setMsg('');
      try {
        const results = await search(t);
        setHits(results); setOpen(true);
        if (results.length === 0) setMsg(`No verified company found for “${t}”.`);
      } catch { setMsg('Company search is unavailable right now.'); }
      finally { setBusy(false); }
    }, 300);
  };

  const onType = (v: string) => {
    setQ(v); setPicked(false);
    if (controlled) onChange(''); // not verified until a selection is made — no free-text value
    runSearch(v);
  };
  const pick = (h: CompanyHit) => {
    setQ(h.name); if (controlled) onChange(h.name);
    setPicked(true); setOpen(false); setHits([]); setMsg('');
  };

  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        <input
          className="anv-input"
          style={{ width: '100%', paddingRight: 30 }}
          placeholder="Search the company registry…"
          value={q}
          disabled={!controlled}
          onChange={(e) => onType(e.target.value)}
          onFocus={() => { if (hits.length) setOpen(true); }}
          autoComplete="off"
          aria-label={contract.label}
        />
        <span style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', color: colors.neutral500 }}>
          <Icon name={busy ? 'refresh' : 'search'} size={15} />
        </span>
      </div>
      {picked && current ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 6, fontSize: 11, fontWeight: 700, color: colors.green700 ?? '#067647' }}>
          <Icon name="shield-check" size={12} color={colors.green700 ?? '#067647'} /> verified company
        </span>
      ) : null}
      {open && hits.length > 0 ? (
        <div style={{ position: 'absolute', zIndex: 40, left: 0, right: 0, marginTop: 4, background: '#fff', border: `1px solid ${colors.neutral200}`, borderRadius: 10, boxShadow: '0 12px 30px rgba(16,24,40,.16)', maxHeight: 240, overflowY: 'auto' }}>
          {hits.map((h) => (
            <button key={h.ref} type="button" onMouseDown={(e) => { e.preventDefault(); pick(h); }}
              style={{ display: 'flex', flexDirection: 'column', gap: 1, width: '100%', textAlign: 'left', border: 'none', borderBottom: `1px solid ${colors.neutral100 ?? '#F2F4F7'}`, background: 'transparent', padding: '9px 12px', cursor: 'pointer' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: colors.neutral900 ?? '#101828' }}>{h.name}</span>
              {h.sublabel ? <span style={{ fontSize: 11, color: colors.neutral500 }}>{h.sublabel}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {msg ? <p style={{ margin: '5px 0 0', fontSize: 11.5, color: colors.amber700 ?? '#9A6700' }}>{msg}</p> : null}
    </div>
  );
}
