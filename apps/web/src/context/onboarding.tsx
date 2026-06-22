'use client';

// Onboarding state — carries the new family's account + entered data across the wizard
// steps with no backend (M1 demo convention). createAccount (from @anvaya/domain) builds
// the canonical objects on register; the wizard fills family members + connections; the
// Home summary reads it all back. In production this is persisted server-side per step.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CreatedAccount } from '@anvaya/domain';
import { createAccount } from '@anvaya/domain';
import type { Membership, Connection, CircleRole, RegionCode, PersonName, NameKind, AudienceScope } from '@anvaya/contracts';
import { api as backend, apiEnabled, type MeResponse } from '@/lib/api';

export interface PersonMeta { name: string; relationship: string; dateOfBirth?: string }

export interface OnboardingData {
  account: CreatedAccount | null;
  /** Display name (the only name captured at registration; legal names enriched later). */
  fullName: string;
  email: string;
  mobile: string;
  preferredLanguage: string;
  region: RegionCode;
  /** personId → name + relationship (owner + added family). */
  people: Record<string, PersonMeta>;
  memberships: Membership[];
  connections: Connection[];
  /** The owner's many names (legal / preferred / nicknames per audience). */
  names: PersonName[];
  step: number; // 0=About you, 1=Your family, 2=Connect accounts
}

export interface OnboardingApi extends OnboardingData {
  register: (input: { displayName: string; email: string; password: string; mobile?: string; preferredLanguage?: string; region: RegionCode }) => void;
  addMember: (name: string, relationship: string, role: CircleRole, dateOfBirth?: string) => void;
  removeMember: (personId: string) => void;
  setMemberRole: (personId: string, role: CircleRole) => void;
  addConnection: (c: Connection) => void;
  addName: (input: { kind: NameKind; value: string; audienceScope: AudienceScope }) => void;
  removeName: (id: string) => void;
  /** Replace the whole names list (e.g. loading persisted names from the backend). */
  setNames: (names: PersonName[]) => void;
  /** Load the signed-in account from the backend (after login / on startup). */
  hydrate: () => Promise<void>;
  signOut: () => void;
  setStep: (n: number) => void;
  next: () => void;
  back: () => void;
}

const rid = () => Math.random().toString(36).slice(2, 9);
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'x';

const Ctx = createContext<OnboardingApi | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<OnboardingData>({
    account: null, fullName: '', email: '', mobile: '', preferredLanguage: 'en-IN', region: 'IN', people: {}, memberships: [], connections: [], names: [], step: 0,
  });

  // Load the signed-in account from the backend. Idempotent: no-ops if the API isn't
  // configured or we already have an account; safe to call on startup and after login.
  const hydrate = useCallback(async () => {
    if (!apiEnabled()) return;
    let me: MeResponse;
    try {
      me = await backend.me();
    } catch {
      return; // not signed in
    }
    const now = Date.now();
    const personId = me.personId ?? `p_${rid()}`;
    const account: CreatedAccount = createAccount({
      organisationId: `org_${rid()}`,
      circleId: me.circleId ?? `c_${rid()}`,
      ownerPersonId: personId,
      userId: me.id,
      orgName: `${me.displayName ?? 'My'}'s family`,
      ownerDisplayName: me.displayName ?? me.email,
      username: me.email,
      region: me.region,
      now,
    });
    setData((d) => ({
      ...d,
      account,
      fullName: me.displayName ?? me.email,
      email: me.email,
      region: me.region,
      people: { ...d.people, [personId]: { name: me.displayName ?? me.email, relationship: 'self' } },
      memberships: d.memberships.length ? d.memberships : [account.membership],
    }));
  }, []);

  const api = useMemo<OnboardingApi>(() => ({
    ...data,
    hydrate,
    register: ({ displayName, email, password, mobile, preferredLanguage, region }) => {
      // password is captured for sign-in; it is sent to the API (POST /auth/signup,
      // hashed server-side) when the backend is wired — never persisted in client state.
      void password;
      const now = Date.now();
      const ownerPersonId = `p_${slug(displayName)}_${rid()}`;
      const account = createAccount({
        organisationId: `org_${rid()}`, circleId: `c_${rid()}`, ownerPersonId, userId: `u_${rid()}`,
        orgName: `${displayName}'s family`, ownerDisplayName: displayName, username: email, region, now,
      });
      const preferred: PersonName = {
        id: `nm_${rid()}`, personId: ownerPersonId, kind: 'preferred', value: displayName, audienceScope: 'everyone',
        temporal: 'current', securityLevel: 'personal', isPrimary: true,
        isActive: true, status: 'active', createdAt: now, updatedAt: now,
      };
      setData((d) => ({
        ...d, account, fullName: displayName, email, mobile: mobile ?? '', preferredLanguage: preferredLanguage ?? 'en-IN', region,
        people: { [ownerPersonId]: { name: displayName, relationship: 'self' } },
        memberships: [account.membership],
        names: [preferred],
        step: 0,
      }));
    },
    addMember: (name, relationship, role, dateOfBirth) => setData((d) => {
      if (!d.account) return d;
      const pid = `p_${slug(name)}_${rid()}`;
      return {
        ...d,
        people: { ...d.people, [pid]: { name, relationship, ...(dateOfBirth ? { dateOfBirth } : {}) } },
        memberships: [...d.memberships, { personId: pid, circleId: d.account.circle.circleId, role, scope: ['identity'], since: Date.now() }],
      };
    }),
    removeMember: (personId) => setData((d) => ({
      ...d,
      memberships: d.memberships.filter((m) => m.personId !== personId),
    })),
    setMemberRole: (personId, role) => setData((d) => ({
      ...d,
      memberships: d.memberships.map((m) => (m.personId === personId && m.role !== 'owner' ? { ...m, role } : m)),
    })),
    addConnection: (c) => setData((d) => ({ ...d, connections: [c, ...d.connections] })),
    addName: ({ kind, value, audienceScope }) => setData((d) => {
      const ownerId = d.account ? Object.keys(d.people)[0] : 'p_self';
      const now = Date.now();
      const n: PersonName = {
        id: `nm_${rid()}`, personId: ownerId, kind, value: value.trim(), audienceScope,
        temporal: 'current', securityLevel: kind === 'legal' ? 'sensitive' : 'personal', isPrimary: false,
        isActive: true, status: 'active', createdAt: now, updatedAt: now,
      };
      return { ...d, names: [...d.names, n] };
    }),
    removeName: (id) => setData((d) => ({ ...d, names: d.names.filter((n) => n.id !== id || n.isPrimary) })),
    setNames: (names) => setData((d) => ({ ...d, names })),
    signOut: () => setData({ account: null, fullName: '', email: '', mobile: '', preferredLanguage: 'en-IN', region: 'IN', people: {}, memberships: [], connections: [], names: [], step: 0 }),
    setStep: (n) => setData((d) => ({ ...d, step: n })),
    next: () => setData((d) => ({ ...d, step: Math.min(2, d.step + 1) })),
    back: () => setData((d) => ({ ...d, step: Math.max(0, d.step - 1) })),
  }), [data, hydrate]);

  // On first load, resume an existing session (valid cookie) so the app shows the account
  // rather than "create account". After login the page calls hydrate() explicitly.
  useEffect(() => {
    if (!data.account) void hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrate]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useOnboarding(): OnboardingApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useOnboarding must be used within OnboardingProvider');
  return v;
}
