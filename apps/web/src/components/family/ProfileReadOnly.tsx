'use client';

// Sleek, modern READ-ONLY profile — the default view. Calm cards with an icon chip header and
// per-card actions (add the whole section to the share basket · edit), a clean 2-column field grid
// with per-field share, sensitive values (date of birth) MASKED behind a PIN reveal, and a
// "View on map" link on addresses. Empty optional fields are hidden so the page stays uncluttered.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import { api, ApiError } from '@/lib/api';
import { useShareBasket } from '@/context/share-basket';

export interface ReadOnlyContact { id: string; kind: string; value: string }
export interface ReadOnlyLanguage { id: string; language: string; fluency: string }

export interface ReadOnlyPhoto { id: string; audience: string; url: string }

export interface ProfileReadOnlyData {
  values: Record<string, string>;
  contacts: ReadOnlyContact[];
  permanentAddr: string;
  residentialAddr: string;
  motherTongue: string;
  languages: ReadOnlyLanguage[];
  photos: ReadOnlyPhoto[];
}

type IconName = 'folder' | 'calendar' | 'place' | 'phone' | 'mail' | 'star' | 'security' | 'info';

// ISO (yyyy-mm-dd) → "1 August 1974"; pass through anything else.
function fmtDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return iso;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

function parseAddr(json: string): { text: string; lat?: number; lng?: number; query: string } | null {
  if (!json || !json.trim()) return null;
  let a: Record<string, unknown> = {};
  try { a = json.trim().startsWith('{') ? (JSON.parse(json) as Record<string, unknown>) : {}; } catch { return null; }
  const s = (k: string) => (typeof a[k] === 'string' ? (a[k] as string).trim() : '');
  const text = [
    [s('flat'), s('building')].filter(Boolean).join(', '),
    s('line1'), s('line2'),
    [s('city'), s('district')].filter(Boolean).join(', '),
    [s('state'), s('postcode')].filter(Boolean).join(' '),
  ].filter(Boolean).join(', ');
  if (!text) return null;
  const lat = typeof a.latitude === 'number' ? a.latitude : undefined;
  const lng = typeof a.longitude === 'number' ? a.longitude : undefined;
  return { text, ...(lat != null ? { lat } : {}), ...(lng != null ? { lng } : {}), query: text };
}
function mapUrl(p: { lat?: number; lng?: number; query: string }): string {
  if (p.lat != null && p.lng != null) return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.query)}`;
}

const SECTION_ICON: Record<string, { chip: string }> = {
  folder: { chip: 'linear-gradient(135deg,#6366F1,#7C3AED)' },
  info: { chip: 'linear-gradient(135deg,#0EA5E9,#6366F1)' },
  star: { chip: 'linear-gradient(135deg,#0EA5E9,#6366F1)' },
  phone: { chip: 'linear-gradient(135deg,#10B981,#0EA5E9)' },
  place: { chip: 'linear-gradient(135deg,#0A84FF,#6366F1)' },
  calendar: { chip: 'linear-gradient(135deg,#F59E0B,#EF4444)' },
  security: { chip: 'linear-gradient(135deg,#64748B,#334155)' },
  mail: { chip: 'linear-gradient(135deg,#10B981,#0EA5E9)' },
};

function ghostBtn(): React.CSSProperties {
  return { display: 'inline-flex', alignItems: 'center', gap: 5, background: 'transparent', border: '1px solid var(--fam-line,#E4E7EC)', borderRadius: 9, padding: '5px 9px', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#475467' };
}

function Card({ icon, title, onAddAll, children }: { icon: IconName; title: string; onAddAll?: () => void; children: React.ReactNode }) {
  return (
    <section className="anv-card" style={{ padding: 0, overflow: 'hidden', border: '1px solid var(--fam-line,#E4E7EC)', borderRadius: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '14px 18px', borderBottom: '1px solid var(--fam-line,#EEF1F5)' }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, display: 'grid', placeItems: 'center', background: SECTION_ICON[icon]?.chip ?? '#EEF2FF', flexShrink: 0 }}>
          <Icon name={icon} size={16} color="#fff" />
        </span>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 750, color: '#101828', flex: 1, letterSpacing: '-0.01em' }}>{title}</h3>
        {onAddAll ? (
          <button type="button" style={{ ...ghostBtn(), padding: '6px 8px' }} onClick={onAddAll} aria-label="Add this section to the share basket" title="Add this section to the share basket"><Icon name="cart" size={15} color="#4F46E5" /></button>
        ) : null}
      </div>
      <div style={{ padding: 18 }}>{children}</div>
    </section>
  );
}

function Field({ label, value, icon, sensitive, locked, onReveal, onShare }: {
  label: string; value: string; icon?: IconName; sensitive?: boolean; locked?: boolean; onReveal?: () => void; onShare?: () => void;
}) {
  const empty = !value || !value.trim();
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
      {icon ? <span style={{ marginTop: 2, color: '#98A2B3', flexShrink: 0 }}><Icon name={icon} size={15} color="#98A2B3" /></span> : null}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 700, color: '#98A2B3', textTransform: 'uppercase', letterSpacing: '.04em' }}>
          {sensitive ? <span title="Sensitive" style={{ width: 6, height: 6, borderRadius: '50%', background: '#F5A524', flexShrink: 0 }} /> : null}
          {label}
        </span>
        {locked ? (
          <button type="button" onClick={onReveal} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', background: '#FFF8EB', border: '1px solid #F5D9A8', borderRadius: 8, padding: '4px 10px', cursor: 'pointer', fontSize: 12.5, fontWeight: 600, color: '#9A6700' }}>
            <Icon name="lock" size={13} color="#9A6700" /> Enter PIN to view
          </button>
        ) : (
          <span style={{ fontSize: 15, fontWeight: empty ? 500 : 650, color: empty ? '#B0B7C3' : '#1F2A3D', wordBreak: 'break-word' }}>{empty ? 'Not set' : value}</span>
        )}
      </div>
      {!empty && !locked && onShare ? (
        <button type="button" onClick={onShare} aria-label="Add to share basket" title="Add to share basket" style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2, color: '#4F46E5', flexShrink: 0 }}>
          <Icon name="cart" size={16} color="#4F46E5" />
        </button>
      ) : null}
    </div>
  );
}

export function ProfileReadOnly({ data, onEdit, canEdit }: { data: ProfileReadOnlyData; onEdit: () => void; canEdit: boolean }) {
  const { values: v, contacts, permanentAddr, residentialAddr, motherTongue, languages, photos } = data;
  const basket = useShareBasket();
  const [revealed, setRevealed] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinErr, setPinErr] = useState('');
  const [pinConfigured, setPinConfigured] = useState<boolean | null>(null);

  const openReveal = async () => {
    setPin(''); setPinErr(''); setPinOpen(true);
    try { const s = await api.security.pinStatus(); setPinConfigured(s.configured); }
    catch { setPinConfigured(false); }
  };
  const submitPin = async () => {
    setPinBusy(true); setPinErr('');
    try {
      if (pinConfigured) {
        const r = await api.security.verifyPin(pin.trim());
        if (!r.ok) { setPinErr('Incorrect PIN — try again.'); setPinBusy(false); return; }
      }
      setRevealed(true); setPinOpen(false);
    } catch (e) { setPinErr(e instanceof ApiError ? e.message : 'Could not verify your PIN.'); }
    finally { setPinBusy(false); }
  };

  const share = (fieldName: string, label: string, value: string) => basket.add({ fieldName, label, value });
  const dobValue = fmtDate(v.dob ?? '');
  const dobLocked = !!(dobValue && !revealed); // sensitive: hidden until PIN
  const perm = parseAddr(permanentAddr);
  const res = parseAddr(residentialAddr);
  const hasSecondary = (v.gender || v.maritalName || v.preferredLanguage || '').trim().length > 0;

  const addAllPrimary = () => {
    ([['displayName', 'Display name'], ['legalFirstName', 'Legal first name(s)'], ['surname', 'Surname'], ['countryOfResidence', 'Country of residence']] as const)
      .forEach(([k, l]) => { if (v[k]?.trim()) share(k, l, v[k]!); });
    if (dobValue && revealed) share('dob', 'Date of birth', dobValue);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {canEdit && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', padding: '9px 16px' }} onClick={onEdit}>
            <Icon name="edit" size={14} color="#fff" /> Edit profile
          </button>
        </div>
      )}

      <Card icon="folder" title="Primary information" onAddAll={addAllPrimary}>
        <div className="anv-field-grid">
          <Field label="Display name" value={v.displayName ?? ''} onShare={() => share('displayName', 'Display name', v.displayName ?? '')} />
          <Field label="Legal first name(s)" value={v.legalFirstName ?? ''} onShare={() => share('legalFirstName', 'Legal first name(s)', v.legalFirstName ?? '')} />
          <Field label="Surname" value={v.surname ?? ''} onShare={() => share('surname', 'Surname', v.surname ?? '')} />
          <Field icon="calendar" label="Date of birth" value={dobValue} sensitive locked={dobLocked} onReveal={openReveal} onShare={() => share('dob', 'Date of birth', dobValue)} />
          <Field icon="place" label="Country of residence" value={v.countryOfResidence ?? ''} onShare={() => share('countryOfResidence', 'Country of residence', v.countryOfResidence ?? '')} />
        </div>
      </Card>

      {hasSecondary && (
        <Card icon="star" title="Secondary">
          <div className="anv-field-grid">
            {v.gender?.trim() ? <Field label="Gender" value={v.gender} onShare={() => share('gender', 'Gender', v.gender)} /> : null}
            {v.maritalName?.trim() ? <Field label="Marital / former name" value={v.maritalName} onShare={() => share('maritalName', 'Marital / former name', v.maritalName)} /> : null}
            {v.preferredLanguage?.trim() ? <Field label="Preferred language" value={v.preferredLanguage} onShare={() => share('preferredLanguage', 'Preferred language', v.preferredLanguage)} /> : null}
          </div>
        </Card>
      )}

      <Card icon="phone" title="Contact points">
        {contacts.filter((c) => c.value.trim()).length === 0 ? (
          <p style={{ fontSize: 13, color: '#B0B7C3', margin: 0 }}>No phone or email added yet.</p>
        ) : (
          <div className="anv-field-grid">
            {contacts.filter((c) => c.value.trim()).map((c) => (
              <Field key={c.id} icon={c.kind.toLowerCase().includes('email') ? 'mail' : 'phone'} label={c.kind} value={c.value} onShare={() => share(`contact_${c.id}`, c.kind, c.value)} />
            ))}
          </div>
        )}
      </Card>

      {(perm || res) && (
        <Card icon="place" title="Addresses">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {perm ? <AddressRow label="Permanent address" addr={perm} onShare={() => share('permanentAddress', 'Permanent address', perm.text)} /> : null}
            {res ? <AddressRow label="Current address" addr={res} onShare={() => share('residentialAddress', 'Current address', res.text)} /> : null}
          </div>
        </Card>
      )}

      {(motherTongue.trim() || languages.some((l) => l.language.trim())) && (
        <Card icon="star" title="Languages">
          <div className="anv-field-grid">
            {motherTongue.trim() ? <Field label="Mother tongue" value={motherTongue} onShare={() => share('motherTongue', 'Mother tongue', motherTongue)} /> : null}
            {languages.filter((l) => l.language.trim()).map((l) => (
              <Field key={l.id} label={l.fluency ? `Language · ${l.fluency}` : 'Language'} value={l.language} onShare={() => share(`lang_${l.id}`, 'Language', l.language)} />
            ))}
          </div>
        </Card>
      )}

      {photos.length > 0 && (
        <Card icon="folder" title="Photos">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            {photos.map((p) => (
              <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
                <img src={p.url} alt="" style={{ width: 88, height: 88, borderRadius: 12, objectFit: 'cover', border: '1px solid var(--fam-line,#E4E7EC)' }} />
                <span style={{ fontSize: 11, fontWeight: 600, color: '#667085' }}>{p.audience}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {pinOpen && (
        <div role="dialog" aria-label="Enter PIN" style={{ position: 'fixed', inset: 0, background: 'rgba(16,24,40,.45)', display: 'grid', placeItems: 'center', zIndex: 60, padding: 16 }} onClick={() => setPinOpen(false)}>
          <div className="anv-card" style={{ padding: 22, width: 360, maxWidth: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 6 }}>
              <span style={{ width: 30, height: 30, borderRadius: 9, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg,#F59E0B,#EF4444)' }}><Icon name="lock" size={16} color="#fff" /></span>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 750, color: '#101828' }}>Reveal sensitive details</h3>
            </div>
            {pinConfigured === false ? (
              <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#7A5700', background: '#FFF8EB', border: '1px solid #F5D9A8', borderRadius: 8, padding: '8px 10px', lineHeight: 1.45 }}>
                No PIN is set yet, so these fields aren’t protected. Set a PIN in Settings to require it here. Reveal anyway?
              </p>
            ) : (
              <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#667085', lineHeight: 1.45 }}>Enter your security PIN to view your date of birth and other sensitive fields.</p>
            )}
            {pinConfigured !== false && (
              <input data-util className="anv-input" type="password" inputMode="numeric" autoComplete="off" placeholder="PIN" value={pin}
                onChange={(e) => setPin(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submitPin(); }} style={{ width: '100%' }} autoFocus />
            )}
            {pinErr && <p style={{ margin: '8px 0 0', fontSize: 12, color: '#B42318', fontWeight: 600 }}>{pinErr}</p>}
            <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
              <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', flex: 1 }} disabled={pinBusy} onClick={() => void submitPin()}>
                <Icon name="eye" size={14} color="#fff" /> {pinBusy ? 'Checking…' : 'Reveal'}
              </button>
              <button type="button" className="anv-btn" onClick={() => setPinOpen(false)} disabled={pinBusy}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AddressRow({ label, addr, onShare }: { label: string; addr: { text: string; lat?: number; lng?: number; query: string }; onShare: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
      <span style={{ marginTop: 2, color: '#98A2B3', flexShrink: 0 }}><Icon name="place" size={15} color="#98A2B3" /></span>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#98A2B3', textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</span>
        <span style={{ fontSize: 14.5, fontWeight: 600, color: '#1F2A3D', lineHeight: 1.45 }}>{addr.text}</span>
        <a href={mapUrl(addr)} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 2, fontSize: 12.5, fontWeight: 600, color: '#0A6CE0', textDecoration: 'none' }}>
          <Icon name="place" size={13} color="#0A6CE0" /> View on map
        </a>
      </div>
      <button type="button" onClick={onShare} aria-label="Add to share basket" title="Add to share basket" style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 2, color: '#4F46E5', flexShrink: 0 }}>
        <Icon name="cart" size={16} color="#4F46E5" />
      </button>
    </div>
  );
}
