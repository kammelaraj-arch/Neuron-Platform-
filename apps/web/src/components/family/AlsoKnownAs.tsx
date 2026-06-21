'use client';

// "Also known as" — manage the many names one person is known by, each tagged with the
// audience that uses it (family → Bujji, work → Raj Kammela, official → legal name). One
// golden person, many names. The preview shows what each audience would see, resolved by
// the real domain `resolveNameFor` engine.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { NameKind, AudienceScope } from '@anvaya/contracts';
import { NameKind as Kinds, AudienceScope as Audiences } from '@anvaya/contracts';
import { resolveNameFor } from '@anvaya/domain';
import { useOnboarding } from '@/context/onboarding';
import { LibraryField } from '@/components/family/LibraryField';
import type { RecordField } from '@/lib/record-fields';

const KIND_LABEL: Record<NameKind, string> = {
  legal: 'Legal', preferred: 'Preferred', professional: 'Professional', nickname: 'Nickname', maiden: 'Maiden', alias: 'Alias', religious: 'Religious',
};
const AUDIENCE_LABEL: Record<AudienceScope, string> = {
  everyone: 'Everyone', family: 'Family', friends: 'Friends', work: 'Work', official: 'Banks & government', circle: 'A specific circle',
};
const KIND_COLOR: Record<NameKind, string> = {
  legal: '#B25E00', preferred: '#0A6CE0', professional: '#1B7A3D', nickname: '#5B3FBF', maiden: '#5B6472', alias: '#5B6472', religious: '#5B6472',
};
// The audiences whose resolved name we preview.
const PREVIEW_AUDIENCES: AudienceScope[] = ['family', 'friends', 'work', 'official'];

// Name fields rendered through the control library (no raw inputs). The dropdowns show human
// labels; we map the selected label back to the enum key on change.
const NAME_FIELD: RecordField = { key: 'name', label: 'Name', type: 'text' };
const KIND_OPTIONS = Object.values(Kinds).map((k) => KIND_LABEL[k]);
const AUDIENCE_OPTIONS = Object.values(Audiences).filter((a) => a !== 'circle').map((a) => AUDIENCE_LABEL[a]);
const KIND_FIELD: RecordField = { key: 'nameKind', label: 'Type', type: 'select', options: KIND_OPTIONS };
const AUDIENCE_FIELD: RecordField = { key: 'nameAudience', label: 'Used by', type: 'select', options: AUDIENCE_OPTIONS };
const kindFromLabel = (l: string): NameKind => (Object.values(Kinds).find((k) => KIND_LABEL[k] === l) ?? 'nickname');
const audienceFromLabel = (l: string): AudienceScope => (Object.values(Audiences).find((a) => AUDIENCE_LABEL[a] === l) ?? 'family');

export function AlsoKnownAs() {
  const { region, names, addName, removeName } = useOnboarding();
  const [value, setValue] = useState('');
  const [kind, setKind] = useState<NameKind>('nickname');
  const [audienceScope, setAudienceScope] = useState<AudienceScope>('family');

  const add = () => {
    if (!value.trim()) return;
    addName({ kind, value, audienceScope });
    setValue(''); setKind('nickname'); setAudienceScope('family');
  };

  return (
    <section className="anv-card" style={{ padding: 20, marginTop: 16 }}>
      <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#1F2A3D' }}>Also known as</h3>
      <p style={{ margin: '0 0 14px', fontSize: 13, color: '#667085', lineHeight: 1.5 }}>
        You may be known by different names in different parts of life — a legal name on documents, a
        professional name at work, a nickname in the family. Add them here and tag who uses each. It’s
        one record for you; we just show the right name to the right person.
      </p>

      {/* Names list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {names.map((n) => (
          <div key={n.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', border: '1px solid #EAECF0', borderRadius: 12, background: '#fff' }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#101828' }}>{n.value}</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: KIND_COLOR[n.kind], background: `${KIND_COLOR[n.kind]}14`, padding: '2px 8px', borderRadius: 999 }}>{KIND_LABEL[n.kind]}</span>
            <span style={{ fontSize: 11.5, color: '#667085' }}>· used by {AUDIENCE_LABEL[n.audienceScope]}</span>
            {n.isPrimary && <span style={{ fontSize: 10.5, color: '#98A2B3', fontWeight: 600 }}>DEFAULT</span>}
            <span style={{ flex: 1 }} />
            {!n.isPrimary && (
              <button type="button" className="anv-btn" onClick={() => removeName(n.id)} aria-label="Remove name" title="Remove">
                <Icon name="delete" size={14} color="#B11F1F" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Add form — rendered through the control library */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 16 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', flex: 1, minWidth: 160 }}>
          Name
          <LibraryField field={NAME_FIELD} country={region} value={value} onChange={setValue} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', width: 150 }}>
          Type
          <LibraryField field={KIND_FIELD} country={region} value={KIND_LABEL[kind]} onChange={(v) => setKind(kindFromLabel(v))} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', width: 180 }}>
          Used by
          <LibraryField field={AUDIENCE_FIELD} country={region} value={AUDIENCE_LABEL[audienceScope]} onChange={(v) => setAudienceScope(audienceFromLabel(v))} />
        </label>
        <button type="button" className="anv-btn anv-btn-primary" onClick={add} disabled={!value.trim()} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> Add name
        </button>
      </div>

      {/* Live preview — what each audience sees, via resolveNameFor */}
      <div style={{ background: '#F8FAFC', border: '1px solid #EAECF0', borderRadius: 12, padding: '12px 14px' }}>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#667085', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>What each person sees</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          {PREVIEW_AUDIENCES.map((a) => {
            const resolved = resolveNameFor(names, { audience: a });
            return (
              <div key={a} style={{ fontSize: 13 }}>
                <span style={{ color: '#667085' }}>{AUDIENCE_LABEL[a]}: </span>
                <b style={{ color: '#101828' }}>{resolved?.value ?? '—'}</b>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
