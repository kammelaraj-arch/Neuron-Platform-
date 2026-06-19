import { describe, it, expect } from 'vitest';
import type { EntityIdentifier, IngestedItem, PersonName } from '@anvaya/contracts';
import {
  buildIdentifierIndex,
  linkItem,
  itemsForEntity,
  nameIdentifiers,
  domainOf,
  normPhone,
} from './entity-link';

const T = Date.UTC(2026, 0, 1);

const personName = (value: string): PersonName => ({
  id: `nm_${value}`,
  personId: 'p_raj',
  kind: 'nickname',
  value,
  audienceScope: 'family',
  temporal: 'current',
  securityLevel: 'personal',
  isPrimary: false,
  isActive: true,
  status: 'active',
  createdAt: T,
  updatedAt: T,
});

// Raj is known by many names; HDFC Bank is an organisation with a sending domain.
const rajNames = [personName('Raj Kammela'), personName('Bujji'), personName('Sree Rama Krishna Kammela')];

const identifiers: EntityIdentifier[] = [
  { entity: { kind: 'person', id: 'p_raj' }, kind: 'email', value: 'Raj@Gmail.com' },
  { entity: { kind: 'person', id: 'p_raj' }, kind: 'phone', value: '+91 98765 43210' },
  ...nameIdentifiers('p_raj', rajNames),
  { entity: { kind: 'organisation', id: 'o_hdfc' }, kind: 'domain', value: 'hdfcbank.com' },
  { entity: { kind: 'organisation', id: 'o_hdfc' }, kind: 'name', value: 'HDFC Bank' },
];

const index = buildIdentifierIndex(identifiers);
const item = (over: Partial<IngestedItem> & Pick<IngestedItem, 'id' | 'kind'>): IngestedItem => ({ ...over });

describe('normalisation', () => {
  it('extracts domains and normalises phones', () => {
    expect(domainOf('Foo@HDFCBank.com')).toBe('hdfcbank.com');
    expect(normPhone('+91 98765 43210')).toBe('+919876543210');
  });
});

describe('nameIdentifiers', () => {
  it('builds name identifiers from current names only', () => {
    const ids = nameIdentifiers('p_raj', [...rajNames, { ...personName('Old'), temporal: 'historic' }]);
    expect(ids).toHaveLength(3);
    expect(ids.every((i) => i.kind === 'name' && i.entity.id === 'p_raj')).toBe(true);
  });
});

describe('linkItem', () => {
  it('links by exact email (case-insensitive), strongest confidence', () => {
    const links = linkItem(item({ id: 'e1', kind: 'email', fromAddress: 'raj@gmail.com' }), index);
    expect(links).toHaveLength(1);
    expect(links[0]!.entity).toEqual({ kind: 'person', id: 'p_raj' });
    expect(links[0]!.via).toBe('from_address');
    expect(links[0]!.confidence).toBeGreaterThan(0.9);
  });

  it('links a bank statement to BOTH the bank (domain) and the account holder (recipient)', () => {
    const links = linkItem(
      item({ id: 'e2', kind: 'email', fromAddress: 'statements@hdfcbank.com', toAddresses: ['raj@gmail.com'], subject: 'Your monthly statement' }),
      index,
    );
    const entities = links.map((l) => `${l.entity.kind}:${l.entity.id}`);
    expect(entities).toContain('organisation:o_hdfc'); // via from_domain
    expect(entities).toContain('person:p_raj'); // via to_address
  });

  it('resolves a nickname sender to the same golden person', () => {
    const links = linkItem(item({ id: 's1', kind: 'sms', fromName: 'Bujji' }), index);
    expect(links[0]!.entity.id).toBe('p_raj');
    expect(links[0]!.via).toBe('name_match');
  });

  it('resolves the legal name to the same person as the nickname', () => {
    const legal = linkItem(item({ id: 'd1', kind: 'document', fromName: 'Sree Rama Krishna Kammela' }), index);
    expect(legal[0]!.entity.id).toBe('p_raj');
  });

  it('matches an organisation mentioned in the text', () => {
    const links = linkItem(item({ id: 'e3', kind: 'email', text: 'Please find your HDFC Bank welcome kit.' }), index);
    expect(links.some((l) => l.entity.id === 'o_hdfc' && l.via === 'mention')).toBe(true);
  });

  it('links a phone call by number', () => {
    const links = linkItem(item({ id: 'c1', kind: 'call', fromAddress: '+91-98765-43210' }), index);
    expect(links[0]!.entity.id).toBe('p_raj');
  });

  it('returns nothing for an unknown sender', () => {
    expect(linkItem(item({ id: 'x', kind: 'email', fromAddress: 'stranger@nowhere.com' }), index)).toHaveLength(0);
  });
});

describe('itemsForEntity (360 view)', () => {
  it('returns all links for an entity', () => {
    const all = [
      ...linkItem(item({ id: 'e1', kind: 'email', fromAddress: 'raj@gmail.com' }), index),
      ...linkItem(item({ id: 'e2', kind: 'email', fromAddress: 'statements@hdfcbank.com', toAddresses: ['raj@gmail.com'] }), index),
    ];
    expect(itemsForEntity(all, { kind: 'person', id: 'p_raj' })).toHaveLength(2);
    expect(itemsForEntity(all, { kind: 'organisation', id: 'o_hdfc' })).toHaveLength(1);
  });
});
