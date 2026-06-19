'use client';

// Onboarding step — Your family. Add members (name + relationship + role); the owner
// (you) is pre-listed. Memberships go into the account's circle; resolved with the real
// domain membersOf helper.

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { CircleRole } from '@anvaya/contracts';
import { CircleRole as Roles } from '@anvaya/contracts';
import { membersOf, isMinor } from '@anvaya/domain';
import { useOnboarding } from '@/context/onboarding';

const RELATIONSHIPS = [
  'spouse', 'partner', 'mother', 'father', 'son', 'daughter', 'brother', 'sister',
  'grandfather', 'grandmother', 'grandson', 'granddaughter', 'uncle', 'aunt', 'nephew', 'niece', 'cousin',
  'father_in_law', 'mother_in_law', 'son_in_law', 'daughter_in_law', 'guardian', 'ward', 'other',
];
const ROLE_LIST = Object.values(Roles);
const ROLE_COLOR: Record<CircleRole, string> = { owner: '#1B7A3D', admin: '#0A6CE0', guardian: '#9A6700', member: '#5B6472', viewer: '#5B6472' };

export function FamilyStep() {
  const { account, region, people, memberships, addMember, removeMember } = useOnboarding();
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('spouse');
  const [role, setRole] = useState<CircleRole>('member');
  const [dob, setDob] = useState('');

  const circleId = account?.circle.circleId ?? '';
  const rows = membersOf(memberships, circleId);

  const add = () => {
    if (!name.trim()) return;
    addMember(name.trim(), relationship, role, dob || undefined);
    setName(''); setRelationship('spouse'); setRole('member'); setDob('');
  };

  // The configurable guardianship rule, computed live: a member born before the
  // jurisdiction's age of majority is a minor → parent/guardian holds full access.
  const accessNote = (dateOfBirth?: string): { text: string; color: string } | null => {
    if (!dateOfBirth) return null;
    const ms = Date.parse(dateOfBirth);
    if (Number.isNaN(ms)) return null;
    return isMinor(ms, Date.now(), region)
      ? { text: 'Minor · guardian full access', color: '#9A6700' }
      : { text: 'Adult · consent only', color: '#5B6472' };
  };

  return (
    <div>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800, color: '#101828' }}>Your family</h2>
      <p style={{ margin: '0 0 16px', fontSize: 14, color: '#475467' }}>
        Add the people in your family circle. You can set how they’re related and their role; you’re
        the owner. You can refine this any time.
      </p>

      <div className="anv-card" style={{ padding: 6, marginBottom: 14 }}>
        <table className="anv-grid" style={{ width: '100%' }}>
          <thead><tr>
            <th style={{ textAlign: 'left', padding: '10px 12px' }}>Member</th>
            <th style={{ textAlign: 'left', padding: '10px 12px' }}>Relationship</th>
            <th style={{ textAlign: 'left', padding: '10px 12px' }}>Role</th>
            <th style={{ textAlign: 'left', padding: '10px 12px' }}>Access</th>
            <th style={{ padding: '10px 12px' }} />
          </tr></thead>
          <tbody>
            {rows.map((m) => {
              const meta = people[m.personId];
              const note = accessNote(meta?.dateOfBirth);
              return (
                <tr key={m.personId}>
                  <td style={{ padding: '10px 12px', fontWeight: 600 }}>{meta?.name ?? m.personId}</td>
                  <td style={{ padding: '10px 12px', color: '#475467', textTransform: 'capitalize' }}>{(meta?.relationship ?? '').replace(/_/g, ' ')}</td>
                  <td style={{ padding: '10px 12px' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: ROLE_COLOR[m.role], textTransform: 'capitalize' }}>{m.role}</span>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    {note ? <span style={{ fontSize: 11.5, fontWeight: 600, color: note.color }}>{note.text}</span> : <span style={{ fontSize: 11.5, color: '#98A2B3' }}>—</span>}
                  </td>
                  <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                    {m.role !== 'owner' ? (
                      <button type="button" className="anv-btn" onClick={() => removeMember(m.personId)} aria-label="Remove" title="Remove">
                        <Icon name="delete" size={14} color="#B11F1F" />
                      </button>
                    ) : <span style={{ fontSize: 11, color: '#98A2B3' }}>you</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="anv-card" style={{ padding: 14, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467', flex: 1, minWidth: 180 }}>
          Name
          <input className="anv-input" placeholder="e.g. Ravi Mehta" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467' }}>
          Relationship
          <select className="anv-select" style={{ width: 160, textTransform: 'capitalize' }} value={relationship} onChange={(e) => setRelationship(e.target.value)}>
            {RELATIONSHIPS.map((r) => <option key={r} value={r} style={{ textTransform: 'capitalize' }}>{r.replace(/_/g, ' ')}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467' }}>
          Date of birth
          <input type="date" className="anv-input" style={{ width: 150 }} value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#475467' }}>
          Role
          <select className="anv-select" style={{ width: 120 }} value={role} onChange={(e) => setRole(e.target.value as CircleRole)}>
            {ROLE_LIST.filter((r) => r !== 'owner').map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <button type="button" className="anv-btn anv-btn-primary" onClick={add} disabled={!name.trim()} style={{ border: 'none' }}>
          <Icon name="add" size={15} color="#fff" /> Add member
        </button>
      </div>
    </div>
  );
}
