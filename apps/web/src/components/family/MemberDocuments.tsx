'use client';

// A family member's documents — passports, driving licences and everything else in the
// Information Library, filed AGAINST this person. Pick a document type (Passport and Driving
// licence are surfaced up-front; the full library is in the picker) and the member-scoped
// RecordTypePanel lists their documents of that type and lets you add/scan/renew one — the
// SAME capture (camera + OCR + MRZ + upload) as elsewhere, but attached to this member.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { INFO_LIBRARY } from '@/lib/info-library';
import { LibraryField } from './LibraryField';
import { RecordTypePanel } from './RecordTypePanel';
import type { RecordField } from '@/lib/record-fields';

interface TypeRef { category: string; type: string; label: string }
const ALL_TYPES: TypeRef[] = INFO_LIBRARY.flatMap((c) => c.types.map((t) => ({ category: c.id, type: t.id, label: t.label })));
const byType = (t: string): TypeRef | undefined => ALL_TYPES.find((x) => x.type === t);
// The two documents families add most for a relative — offered as one-tap chips.
const QUICK: TypeRef[] = ['passport', 'driving_licence'].map(byType).filter((x): x is TypeRef => !!x);
const OTHER_FIELD: RecordField = { key: 'docType', label: 'Other document type', type: 'select', options: ['Choose a document type…', ...ALL_TYPES.map((t) => t.label)] };

export function MemberDocuments({ personId, personName, country }: { personId: string; personName: string; country: RegionCode }) {
  const [sel, setSel] = useState<TypeRef>(QUICK[0] ?? ALL_TYPES[0]!);

  return (
    <section className="anv-card" style={{ padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--fam-accent,#4F46E5)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="folder" size={16} color="#fff" /></span>
        <div>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 740, color: '#101828' }}>Documents</h3>
          <div style={{ fontSize: 12, color: '#667085' }}>Passports, driving licences and other documents for {personName || 'this member'}.</div>
        </div>
      </div>

      {/* Trust signal — accurate to the implementation: field data + uploaded scans are sealed at
          rest (envelope encryption under the family's key); ID/passport numbers are stored only as
          a one-way index, never in the clear. */}
      <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start', margin: '12px 0 0', padding: '10px 12px', borderRadius: 10, background: '#ECFDF3', border: '1px solid #A6F4C5' }}>
        <Icon name="shield-check" size={15} color="#067647" />
        <div style={{ fontSize: 11.5, color: '#067647', lineHeight: 1.45 }}>
          <b>Encrypted &amp; private.</b> Document details and uploaded scans are sealed at rest with per-record encryption under your family’s key. Passport and ID numbers are stored only as a one-way index — never in the clear — and a document can be locked to a single person with a PIN (Digital Locker).
        </div>
      </div>

      {/* Type chooser — quick chips + the full library picker, all driving one member-scoped panel. */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '14px 0 4px' }}>
        {QUICK.map((t) => {
          const on = sel.type === t.type;
          return (
            <button key={t.type} type="button" onClick={() => setSel(t)}
              className="anv-btn" style={on ? { borderColor: 'var(--fam-accent,#4F46E5)', color: '#3730A3', background: 'rgba(99,102,241,.06)', fontWeight: 700 } : undefined}>
              <Icon name="fact_check" size={14} color={on ? '#4F46E5' : undefined} /> {t.label}
            </button>
          );
        })}
        <div style={{ minWidth: 230 }}>
          <LibraryField field={OTHER_FIELD} country={country}
            value={QUICK.some((q) => q.type === sel.type) ? 'Choose a document type…' : sel.label}
            onChange={(v) => { const t = ALL_TYPES.find((x) => x.label === v); if (t) setSel(t); }} />
        </div>
      </div>

      {/* The member-scoped panel: lists THIS member's documents of the chosen type + add/scan/renew. */}
      <div style={{ marginTop: 8 }}>
        <RecordTypePanel key={sel.type} category={sel.category} type={sel.type} label={sel.label}
          personId={personId} personLabel={personName} country={country} />
      </div>
    </section>
  );
}
