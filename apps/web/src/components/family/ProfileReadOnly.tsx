'use client';

// Clean, modern READ-ONLY profile — the default view. Shows a person's details as calm,
// categorised cards (label · value), not the busy edit form. Sensitive values (e.g. date of
// birth) carry a small amber dot. An "Edit profile" action switches to the full editable form.
// Empty optional fields are hidden so the page stays uncluttered.

import { Icon } from '@anvaya/ui-web';

export interface ReadOnlyContact { id: string; kind: string; value: string }
export interface ReadOnlyLanguage { id: string; language: string; fluency: string }

export interface ProfileReadOnlyData {
  values: Record<string, string>;
  contacts: ReadOnlyContact[];
  permanentAddr: string;
  residentialAddr: string;
  motherTongue: string;
  languages: ReadOnlyLanguage[];
}

// ISO (yyyy-mm-dd) → "10 May 1972"; pass through anything else.
function fmtDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return iso;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mon = months[Number(m[2]) - 1] ?? m[2];
  return `${Number(m[3])} ${mon} ${m[1]}`;
}

// Address JSON → a tidy one-line summary.
function fmtAddress(json: string): string {
  if (!json || !json.trim()) return '';
  let a: Record<string, unknown> = {};
  try { a = json.trim().startsWith('{') ? (JSON.parse(json) as Record<string, unknown>) : {}; } catch { return ''; }
  const s = (k: string) => (typeof a[k] === 'string' ? (a[k] as string).trim() : '');
  const parts = [
    [s('flat'), s('building')].filter(Boolean).join(', '),
    s('line1'), s('line2'),
    [s('city'), s('district')].filter(Boolean).join(', '),
    [s('state'), s('postcode')].filter(Boolean).join(' '),
  ].filter(Boolean);
  return parts.join(', ');
}

function Row({ label, value, sensitive }: { label: string; value: string; sensitive?: boolean }) {
  const empty = !value || !value.trim();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: '#8A94A6', letterSpacing: '.01em' }}>
        {sensitive ? <span title="Sensitive" style={{ width: 7, height: 7, borderRadius: '50%', background: '#F5A524', flexShrink: 0 }} /> : null}
        {label}
      </span>
      <span style={{ fontSize: 14.5, fontWeight: empty ? 500 : 600, color: empty ? '#B0B7C3' : '#1F2A3D', wordBreak: 'break-word' }}>
        {empty ? 'Not set' : value}
      </span>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="anv-card" style={{ padding: 20 }}>
      <h3 style={{ margin: '0 0 14px', fontSize: 13.5, fontWeight: 700, color: '#1F2A3D' }}>{title}</h3>
      {children}
    </section>
  );
}

const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px 28px' };

export function ProfileReadOnly({ data, onEdit, canEdit }: { data: ProfileReadOnlyData; onEdit: () => void; canEdit: boolean }) {
  const { values: v, contacts, permanentAddr, residentialAddr, motherTongue, languages } = data;
  const hasSecondary = (v.gender && v.gender.trim()) || (v.maritalName && v.maritalName.trim()) || (v.preferredLanguage && v.preferredLanguage.trim());
  const perm = fmtAddress(permanentAddr);
  const res = fmtAddress(residentialAddr);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {canEdit && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', padding: '9px 16px' }} onClick={onEdit}>
            <Icon name="edit" size={14} color="#fff" /> Edit profile
          </button>
        </div>
      )}

      <Card title="Primary information">
        <div style={grid}>
          <Row label="Display name" value={v.displayName ?? ''} />
          <Row label="Legal first name(s)" value={v.legalFirstName ?? ''} />
          <Row label="Surname" value={v.surname ?? ''} />
          <Row label="Date of birth" value={fmtDate(v.dob ?? '')} sensitive />
          <Row label="Country of residence" value={v.countryOfResidence ?? ''} />
        </div>
      </Card>

      {hasSecondary && (
        <Card title="Secondary">
          <div style={grid}>
            {v.gender?.trim() ? <Row label="Gender" value={v.gender} /> : null}
            {v.maritalName?.trim() ? <Row label="Marital / former name" value={v.maritalName} /> : null}
            {v.preferredLanguage?.trim() ? <Row label="Preferred language" value={v.preferredLanguage} /> : null}
          </div>
        </Card>
      )}

      <Card title="Contact points">
        {contacts.length === 0 ? (
          <p style={{ fontSize: 13, color: '#B0B7C3', margin: 0 }}>No phone or email added yet.</p>
        ) : (
          <div style={grid}>
            {contacts.filter((c) => c.value.trim()).map((c) => <Row key={c.id} label={c.kind} value={c.value} />)}
          </div>
        )}
      </Card>

      {(perm || res) && (
        <Card title="Addresses">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {perm ? <Row label="Permanent address" value={perm} /> : null}
            {res ? <Row label="Current address" value={res} sensitive={false} /> : null}
          </div>
        </Card>
      )}

      {(motherTongue.trim() || languages.some((l) => l.language.trim())) && (
        <Card title="Languages">
          <div style={grid}>
            {motherTongue.trim() ? <Row label="Mother tongue" value={motherTongue} /> : null}
            {languages.filter((l) => l.language.trim()).map((l) => (
              <Row key={l.id} label={l.fluency ? `Language · ${l.fluency}` : 'Language'} value={l.language} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
