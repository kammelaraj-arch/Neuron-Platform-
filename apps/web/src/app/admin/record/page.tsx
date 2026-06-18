'use client';

// Sample Person form — a whole record assembled from the SAME metadata-driven controls
// as the Control Library, laid out as a real "Add / edit family member" form: grouped
// sections, responsive two-column grid, a save bar. Every field is a live MetadataField
// (chrome from FieldShell, body from the registry) resolved from the demo catalog
// metadata. Demonstration data only (see ../library/demo.ts).

import { useMemo, useState } from 'react';
import { ThemeProvider, Icon } from '@anvaya/ui-web';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import { buildDemoFields, type DemoField } from '../library/demo';
import { LOCALES, localeByCode } from '../../../lib/locales';

const JURISDICTIONS: { code: 'IN' | 'UK' | 'US'; label: string }[] = [
  { code: 'IN', label: '🇮🇳 India' },
  { code: 'UK', label: '🇬🇧 UK' },
  { code: 'US', label: '🇺🇸 USA' },
];

// Group the catalog fields into form sections (by field name). A real form definition
// would carry this in OneFabric presentation metadata (group/sequence/layoutSection).
const SECTIONS: { title: string; fields: string[] }[] = [
  { title: 'Identity', fields: ['full_name', 'title', 'date_of_birth', 'photo'] },
  { title: 'Contact', fields: ['email', 'mobile', 'address'] },
  { title: 'Identifiers', fields: ['postal_code', 'pan', 'national_id'] },
  { title: 'Family links', fields: ['relationship', 'linked_person'] },
  { title: 'Notes', fields: ['notes', 'bio'] },
  { title: 'Records & consent', fields: ['medical_note', 'id_document', 'data_consent'] },
];

// A few controls read better full-width (long inputs / composite controls).
const FULL_WIDTH = new Set(['address', 'medical_note', 'linked_person', 'photo', 'id_document', 'notes', 'bio']);

function Switcher<T extends string>({ items, value, onChange, accent }: { items: { code: T; label: string }[]; value: T; onChange: (c: T) => void; accent?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {items.map((it) => (
        <button key={it.code} type="button" onClick={() => onChange(it.code)}
          style={{ fontSize: 13, padding: '6px 12px', borderRadius: 8, border: '1px solid var(--glass-border)', background: it.code === value ? (accent ? 'var(--accent-2)' : 'var(--accent)') : 'var(--glass)', color: it.code === value ? '#fff' : 'var(--text-secondary)', cursor: 'pointer' }}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

export default function RecordPage() {
  const registry = useMemo(() => createDefaultRegistry(), []);
  const [locale, setLocale] = useState('en-IN');
  const [jur, setJur] = useState<'IN' | 'UK' | 'US'>('IN');
  // Records are READ-ONLY by default to prevent accidental edits — most family facts
  // rarely change. Unlock the whole form here, or a single field via its ✎ icon.
  const [editing, setEditing] = useState(false);
  const active = localeByCode(locale);
  const fields = useMemo(() => buildDemoFields(active.code, active.dir, jur), [active.code, active.dir, jur]);
  const byName = useMemo(() => {
    const m = new Map<string, DemoField>();
    fields.forEach((f) => m.set(f.contract.fieldName, f));
    return m;
  }, [fields]);

  return (
    <main>
      <h1 className="admin-h1">Person record — sample form</h1>
      <p className="admin-lead">
        A complete family-member form assembled from the <strong>same metadata-driven controls</strong>.
        Nothing is hand-coded per field: labels, validation, formats, sensitivity tiers, the info
        <em> (i)</em> icon and masking all come from the catalog metadata. Switch language or country
        to see labels, formats and the address/postcode rules re-resolve live.
      </p>
      <p className="admin-note">
        The record is <strong>read-only by default</strong> to prevent accidental changes — most family
        facts rarely change. Press <strong>Edit</strong> to unlock the whole form, or use the
        <em> ✎ </em> on a single field to change just that one.
      </p>

      <div style={{ display: 'flex', gap: 18, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <Switcher items={JURISDICTIONS} value={jur} onChange={setJur} accent />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
          Language
          <select value={locale} onChange={(e) => setLocale(e.target.value)}
            style={{ fontSize: 13, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: '#ffffff', color: '#1f2937', cursor: 'pointer' }}>
            {LOCALES.map((l) => <option key={l.code} value={l.code} style={{ background: '#ffffff', color: '#1f2937' }}>{l.label}</option>)}
          </select>
        </label>
      </div>

      <ThemeProvider>
        <div dir={active.dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {SECTIONS.map((section) => {
            const present = section.fields.map((n) => byName.get(n)).filter(Boolean) as DemoField[];
            if (!present.length) return null;
            return (
              <section key={section.title} className="anv-card" style={{ padding: 20 }}>
                <h2 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700, color: '#1F2A3D' }}>{section.title}</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
                  {present.map((field) => (
                    <div key={field.contract.fieldName} style={FULL_WIDTH.has(field.contract.fieldName) ? { gridColumn: '1 / -1' } : undefined}>
                      <MetadataField contract={field.contract} registry={registry} circleId="demo_family" mode={editing ? 'edit' : 'view'} whoCanSee="Family owners and admins" auditHref="#" />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          {/* Save bar — read-only by default; one form-level toggle unlocks editing. */}
          <div style={{ position: 'sticky', bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: '14px 16px', background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(8px)', borderTop: '1px solid #ECEEF2', borderRadius: '0 0 16px 16px' }}>
            {editing ? (
              <>
                <span style={{ marginRight: 'auto', fontSize: 12.5, color: '#9A6700', fontWeight: 600 }}>Editing — changes aren&apos;t saved until you press Save.</span>
                <button type="button" className="anv-btn" onClick={() => setEditing(false)}>Cancel</button>
                <button type="button" className="anv-btn anv-btn-primary" onClick={() => setEditing(false)}>Save member</button>
              </>
            ) : (
              <>
                <span style={{ marginRight: 'auto', fontSize: 12.5, color: '#5B6472' }}>🔒 Read-only — protected against accidental changes.</span>
                <button type="button" className="anv-btn anv-btn-primary" onClick={() => setEditing(true)}>
                  <Icon name="edit" size={14} color="#fff" /> Edit
                </button>
              </>
            )}
          </div>
        </div>
      </ThemeProvider>
    </main>
  );
}
