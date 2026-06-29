'use client';

// Reusable COMPANY control for the Information Library — the company/organisation equivalent of the
// address lookup. Instead of a free-text box, the user searches the GOVERNED company registry via
// dedapi.org.anvaya.one (Companies House for the UK) and SELECTS a verified organisation. Used across
// the library for every company field (bank, lender, insurer, landlord/agent, employer, provider…).
//
// On select it stores the official company name as the field value and shows a "verified" chip. When
// the governed registry isn't configured for the country (e.g. no Companies House key yet), it says so
// explicitly — never silently turning into a free-text field.

import { useEffect, useRef, useState } from 'react';
import type { RegionCode } from '@anvaya/contracts';
import { Icon } from '@anvaya/ui-web';
import { api, apiEnabled, type OrgHit } from '@/lib/api';
import type { RecordField } from '@/lib/record-fields';

export function CompanyField({ field, country, value, onChange }: {
  field: RecordField; country: RegionCode; value: string; onChange: (v: string) => void;
}) {
  const [q, setQ] = useState(value);
  const [hits, setHits] = useState<OrgHit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [picked, setPicked] = useState<boolean>(Boolean(value));
  const boxRef = useRef<HTMLDivElement>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the box in sync if the value is set externally (e.g. OCR auto-fill).
  useEffect(() => { setQ(value); if (value) setPicked(true); }, [value]);

  // Close the dropdown on outside click.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const search = (term: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    const t = term.trim();
    if (t.length < 2 || !apiEnabled()) { setHits([]); setMsg(''); return; }
    debounce.current = setTimeout(async () => {
      setBusy(true); setMsg('');
      try {
        const res = await api.federation.orgSearch(t, country);
        setHits(res.results);
        setOpen(true);
        if (res.results.length === 0) setMsg(`No verified ${country} company found for “${t}”. Check the spelling, or it may not be registered.`);
      } catch { setMsg('Company search is unavailable right now — try again shortly.'); }
      finally { setBusy(false); }
    }, 300);
  };

  const onType = (v: string) => {
    setQ(v); setPicked(false); onChange(''); // not verified until a selection is made
    search(v);
  };
  const pick = (h: OrgHit) => {
    setQ(h.name); onChange(h.name); setPicked(true); setOpen(false); setHits([]); setMsg('');
  };

  const label = field.label;
  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#344054', marginBottom: 5 }}>
        <Icon name="shield-check" size={13} color="#067647" />
        {label}
        {picked && value && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10.5, fontWeight: 800, color: '#067647', background: '#E7F6EC', borderRadius: 999, padding: '1px 7px' }}><Icon name="check" size={10} color="#067647" /> verified</span>}
        {field.info && <span title={field.info} style={{ cursor: 'help', color: '#98A2B3' }}><Icon name="info" size={13} /></span>}
      </label>
      <div style={{ position: 'relative' }}>
        <input
          className="anv-input"
          style={{ width: '100%', paddingRight: 30 }}
          placeholder={`Search ${country} companies — e.g. ${field.label.toLowerCase().includes('bank') ? 'Barclays Bank' : 'the organisation name'}`}
          value={q}
          onChange={(e) => onType(e.target.value)}
          onFocus={() => { if (hits.length) setOpen(true); }}
          autoComplete="off"
        />
        <span style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', color: '#98A2B3' }}>
          <Icon name={busy ? 'refresh' : 'search'} size={15} />
        </span>
      </div>
      {open && hits.length > 0 && (
        <div style={{ position: 'absolute', zIndex: 40, left: 0, right: 0, marginTop: 4, background: '#fff', border: '1px solid var(--fam-line,#E4E7EC)', borderRadius: 10, boxShadow: '0 12px 30px rgba(16,24,40,.16)', maxHeight: 240, overflowY: 'auto' }}>
          {hits.map((h) => (
            <button key={h.ref} type="button" onMouseDown={(e) => { e.preventDefault(); pick(h); }}
              style={{ display: 'flex', flexDirection: 'column', gap: 1, width: '100%', textAlign: 'left', border: 'none', borderBottom: '1px solid #F2F4F7', background: 'transparent', padding: '9px 12px', cursor: 'pointer' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#101828' }}>{h.name}</span>
              {h.sector && <span style={{ fontSize: 11, color: '#667085' }}>{h.sector}</span>}
            </button>
          ))}
        </div>
      )}
      {msg && <p style={{ margin: '5px 0 0', fontSize: 11.5, color: '#9A6700' }}>{msg}</p>}
    </div>
  );
}
