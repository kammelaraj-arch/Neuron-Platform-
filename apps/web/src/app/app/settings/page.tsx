'use client';

// Members & settings — the family account's admin area. Manage who belongs to the circle
// and their role (owner/admin/member/viewer/guardian), invite people, and see account +
// security info. Roles drive what each person can see and do (server-enforced via RBAC).
// Member/role edits are live in-session; invite-to-sign-in and password change are wired
// to the API as those endpoints land (clearly marked).

import { useState } from 'react';
import { Icon } from '@anvaya/ui-web';
import type { CircleRole, RegionCode } from '@anvaya/contracts';
import { CircleRole as Roles } from '@anvaya/contracts';
import { membersOf } from '@anvaya/domain';
import { useOnboarding } from '@/context/onboarding';
import { api, apiEnabled } from '@/lib/api';
import { SecurityResetCard } from '@/components/family/SecurityResetCard';

const COUNTRIES: { code: RegionCode; label: string }[] = [
  { code: 'IN', label: '🇮🇳 India' }, { code: 'UK', label: '🇬🇧 United Kingdom' }, { code: 'US', label: '🇺🇸 United States' },
];

function CountryRow({ region }: { region: RegionCode }) {
  const [busy, setBusy] = useState(false);
  const change = async (next: RegionCode) => {
    if (next === region || busy) return;
    setBusy(true);
    try { await api.setRegion(next); window.location.reload(); }
    catch { setBusy(false); }
  };
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 13.5 }}>
      <span style={{ color: '#8A94A6' }}>Country &amp; region</span>
      {apiEnabled() ? (
        <select className="anv-select" style={{ width: 190 }} value={region} disabled={busy} onChange={(e) => change(e.target.value as RegionCode)}>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
        </select>
      ) : <b style={{ color: '#101828' }}>{region}</b>}
    </div>
  );
}

const ROLE_LABEL: Record<CircleRole, string> = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer', guardian: 'Guardian' };
const ROLE_DESC: Record<CircleRole, string> = {
  owner: 'Full control of the account.',
  admin: 'Manage members, data and connections.',
  member: 'View and add their own information.',
  viewer: 'Read-only access to shared records.',
  guardian: 'Acts for a minor or dependent.',
};
const ROLE_COLOR: Record<CircleRole, string> = { owner: '#067647', admin: '#3538CD', guardian: '#B54708', member: '#475467', viewer: '#8A94A6' };
const AV = ['linear-gradient(135deg,#6366F1,#0A84FF)', 'linear-gradient(135deg,#EC4899,#EF4444)', 'linear-gradient(135deg,#F59E0B,#EAB308)', 'linear-gradient(135deg,#10B981,#0EA5E9)', 'linear-gradient(135deg,#8B5CF6,#6366F1)'];

export default function SettingsPage() {
  const { account, fullName, email, region, people, memberships, addMember, removeMember, setMemberRole, signOut } = useOnboarding();
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<CircleRole>('member');

  if (!account) {
    return <div><h1 className="fam-h1">Members &amp; settings</h1><p className="fam-lead">Sign in to manage your account.</p></div>;
  }

  const rows = membersOf(memberships, account.circle.circleId);
  const invite = () => {
    if (!invName.trim()) return;
    addMember(invName.trim(), 'member', invRole);
    setInvName(''); setInvRole('member');
  };

  return (
    <div>
      <h1 className="fam-h1">Members &amp; settings</h1>
      <p className="fam-lead">Manage who belongs to your family account, what they can do, and your account details.</p>

      <div className="set-grid">
        {/* Members & access */}
        <section className="dash-card" style={{ gridColumn: '1 / -1' }}>
          <div className="dash-card-head">
            <span className="pip" style={{ background: 'linear-gradient(135deg,#4F46E5,#0A84FF)' }}><Icon name="security" size={16} color="#fff" /></span>
            <h2>Members &amp; access</h2>
            <span className="badge" style={{ background: '#EEF4FF', color: '#3538CD' }}>{rows.length}</span>
          </div>
          <div style={{ padding: '0 16px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {rows.map((m, i) => {
              const meta = people[m.personId];
              const isOwner = m.role === 'owner';
              return (
                <div key={m.personId} className="set-member">
                  <span className="set-av" style={{ background: AV[i % AV.length] }}>{(meta?.name ?? '?').slice(0, 1).toUpperCase()}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 14 }}>{meta?.name ?? m.personId}{isOwner && ' (you)'}</b>
                    <span style={{ fontSize: 12, color: '#8A94A6' }}>{ROLE_DESC[m.role]}</span>
                  </span>
                  {isOwner ? (
                    <span className="set-role" style={{ color: ROLE_COLOR.owner, background: '#ECFDF3' }}>Owner</span>
                  ) : (
                    <>
                      <select className="anv-select" style={{ width: 130 }} value={m.role} onChange={(e) => setMemberRole(m.personId, e.target.value as CircleRole)}>
                        {Object.values(Roles).filter((r) => r !== 'owner').map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                      </select>
                      <button type="button" className="anv-btn" onClick={() => removeMember(m.personId)} aria-label="Remove" title="Remove">
                        <Icon name="delete" size={14} color="#B11F1F" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <div className="set-invite">
            <input className="anv-input" placeholder="Name to add" value={invName} onChange={(e) => setInvName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') invite(); }} style={{ flex: 1, minWidth: 160 }} />
            <select className="anv-select" style={{ width: 130 }} value={invRole} onChange={(e) => setInvRole(e.target.value as CircleRole)}>
              {Object.values(Roles).filter((r) => r !== 'owner').map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
            <button type="button" className="anv-btn anv-btn-primary" onClick={invite} disabled={!invName.trim()} style={{ border: 'none' }}>
              <Icon name="add" size={15} color="#fff" /> Add member
            </button>
          </div>
          <p style={{ padding: '0 16px 14px', margin: 0, fontSize: 11.5, color: '#8A94A6' }}>
            Adding a member creates their record and role now. <b>Email invitations</b> (so a member sets their own password and signs in) arrive with the invite/email service.
          </p>
        </section>

        {/* Account */}
        <section className="dash-card">
          <div className="dash-card-head">
            <span className="pip" style={{ background: 'linear-gradient(135deg,#0EA5E9,#22C55E)' }}><Icon name="info" size={16} color="#fff" /></span>
            <h2>Account</h2>
          </div>
          <div style={{ padding: '0 18px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Row label="Name" value={fullName || '—'} />
            <Row label="Email" value={email || '—'} />
            <CountryRow region={region} />
            <Row label="Storage" value={apiEnabled() ? 'Live — saved to your region database' : 'This session only'} />
          </div>
        </section>

        {/* Security */}
        <section className="dash-card">
          <div className="dash-card-head">
            <span className="pip" style={{ background: 'linear-gradient(135deg,#7C3AED,#6366F1)' }}><Icon name="lock" size={16} color="#fff" /></span>
            <h2>Security</h2>
          </div>
          <div style={{ padding: '0 18px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <SecurityResetCard kind="pin" />
            <SecurityResetCard kind="password" />
            <p style={{ margin: 0, fontSize: 12, color: '#8A94A6', lineHeight: 1.5 }}>Authenticator (OTP) and trusted devices arrive with the full step-up security build.</p>
            <button type="button" className="anv-btn" onClick={signOut} style={{ alignSelf: 'flex-start', color: '#B42318' }}>
              <Icon name="lock" size={14} color="#B42318" /> Sign out
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13.5 }}>
      <span style={{ color: '#8A94A6' }}>{label}</span>
      <b style={{ color: '#101828', textAlign: 'right' }}>{value}</b>
    </div>
  );
}
