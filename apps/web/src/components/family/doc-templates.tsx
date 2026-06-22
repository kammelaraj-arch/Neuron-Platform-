'use client';

// Document templates — render a record to MIMIC the real document's layout (numbered fields,
// photo placement, header/flag, characteristic styling), so a card reads like the real thing.
// A template is chosen by (type, region); types without a bespoke template fall back to the
// generic quick card. Values come from the record's captured fields.

import type { RecordItem } from '@/lib/api';

export interface DocTemplateProps {
  item: RecordItem;
  /** The document image/scan or portrait to feature (already resolved to a URL/data-URL). */
  heroImg: string;
}

const str = (v: unknown) => (v == null ? '' : String(v));
// Real licences print dates as DD.MM.YYYY — format our ISO (YYYY-MM-DD) to match; pass through otherwise.
const dmy = (v: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(v));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : str(v);
};

function Num({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 8, fontSize: 13.5, lineHeight: 1.35, color: '#1a1a2e' }}>
      <span style={{ color: '#3a3a5a', fontWeight: 700, minWidth: 22, flexShrink: 0 }}>{n}</span>
      <span style={{ fontWeight: 700, letterSpacing: '.01em', wordBreak: 'break-word' }}>{children}</span>
    </div>
  );
}

// UK driving licence — pink/blue gradient, "UK DRIVING LICENCE" header, photo left, numbered
// fields (1 surname, 2 first names, 3 DOB+place, 4a/4b/4c, 5 number, 8 address, 9 categories).
function UKDrivingLicence({ item, heroImg }: DocTemplateProps) {
  const d = item.data ?? {};
  const title = str(d.title);
  return (
    <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid #d8cfe0',
      background: 'linear-gradient(135deg,#dfeaf6 0%,#ecdfee 55%,#f6eef2 100%)', boxShadow: '0 6px 22px rgba(60,40,80,.14)' }}>
      {/* Header band */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px' }}>
        <span style={{ fontSize: 22, fontWeight: 900, color: '#1d3a8a', letterSpacing: '.02em', lineHeight: 1 }}>UK</span>
        <span style={{ fontSize: 15, fontWeight: 800, color: '#1d3a8a', letterSpacing: '.06em' }}>DRIVING LICENCE</span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 22 }}>🇬🇧</span>
      </div>
      <div style={{ display: 'flex', gap: 16, padding: '4px 16px 16px', flexWrap: 'wrap' }}>
        {/* Photo column */}
        <div style={{ flexShrink: 0 }}>
          {heroImg ? (
            <img src={heroImg} alt="" style={{ width: 104, height: 132, objectFit: 'cover', borderRadius: 6, border: '1px solid #cdbfdc' }} />
          ) : (
            <div style={{ width: 104, height: 132, borderRadius: 6, background: 'rgba(255,255,255,.5)', border: '1px solid #cdbfdc', display: 'grid', placeItems: 'center', color: '#9b8fb0', fontSize: 11, textAlign: 'center', padding: 6 }}>Photo</div>
          )}
        </div>
        {/* Numbered fields */}
        <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <Num n="1.">{str(d.surname) || '—'}</Num>
          <Num n="2.">{`${title ? title.toUpperCase() + ' ' : ''}${str(d.firstNames)}`.trim() || '—'}</Num>
          <div style={{ height: 4 }} />
          <Num n="3.">{[dmy(d.dateOfBirth), str(d.placeOfBirth)].filter(Boolean).join('  ')}</Num>
          <Num n="4a.">{dmy(d.dateOfIssue)}{d.issuingAuthority ? <span style={{ marginLeft: 18, fontWeight: 700 }}>4c. {str(d.issuingAuthority)}</span> : null}</Num>
          <Num n="4b.">{dmy(d.dateOfExpiry)}</Num>
          <Num n="5.">{str(d.licenceNo) || '—'}</Num>
          {d.address ? <Num n="8.">{str(d.address)}</Num> : null}
          {d.entitlements ? <Num n="9.">{str(d.entitlements)}</Num> : null}
        </div>
      </div>
    </div>
  );
}

// Registry: (type → region → template). Extend with more documents over time.
const TEMPLATES: Record<string, Partial<Record<string, (p: DocTemplateProps) => React.ReactNode>>> = {
  driving_licence: { UK: UKDrivingLicence },
};

/** A bespoke document template for (type, region), or null to use the generic card. */
export function documentTemplate(type: string, region: string): ((p: DocTemplateProps) => React.ReactNode) | null {
  return TEMPLATES[type]?.[region] ?? null;
}

/** Catalogue of the bespoke document templates (for the admin UI Templates manager). */
export const DOCUMENT_TEMPLATES: Array<{ type: string; region: string; name: string; description: string }> = [
  { type: 'driving_licence', region: 'UK', name: 'UK Driving Licence', description: 'Mimics the real DVLA photocard: UK header + flag, photo, numbered fields (1 surname, 2 names, 3 DOB, 4a/4b/4c, 5 number, 8 address, 9 categories).' },
];
