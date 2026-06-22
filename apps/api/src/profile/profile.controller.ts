import { Body, Controller, Get, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import type { Principal } from '../auth/auth.service';
import { KeyService } from '../crypto/key.service';
import { EncryptionService } from '../crypto/encryption.service';
import { revealIdentity } from '../auth/identity';
import { revealPersonNames, sealedPersonNameColumns, nameString, graphNameToken } from './person-names';
import { GraphRepo } from '../graph/graph-repo';
import { nameDobKey } from '@anvaya/domain';
import * as s from '../db/schema';

interface ProfilePatch {
  displayName?: string; legalFirstName?: string; surname?: string; maritalName?: string;
  attributes?: Record<string, unknown>;
}
type Sealed = { __sealed: EnvelopeEnvelope };
const isSealedAttrs = (a: unknown): a is Sealed =>
  typeof a === 'object' && a !== null && '__sealed' in (a as Record<string, unknown>);

@Controller()
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly router: RegionRouter, private readonly access: CircleAccess, private readonly keys: KeyService, private readonly crypto: EncryptionService) {}

  // Profile attributes (DOB, contacts, addresses, photo, also-known-as…) are sealed at rest
  // under the PERSON's own key, so a DB leak yields only ciphertext. Backward-compatible: legacy
  // plaintext attributes still read, and are sealed on the next save.
  private async revealAttrs(person: { id: string; region: string; attributes: unknown }): Promise<Record<string, unknown>> {
    if (isSealedAttrs(person.attributes)) {
      try { return await this.keys.openJson<Record<string, unknown>>(person.attributes.__sealed, person.region as RegionCode, `person:${person.id}:${person.region}`); }
      catch { return {}; }
    }
    return (person.attributes as Record<string, unknown>) ?? {};
  }
  private async sealAttrs(attrs: Record<string, unknown>, region: RegionCode, personId: string): Promise<Sealed> {
    return { __sealed: await this.keys.sealJson(attrs, region, { scope: 'person', id: personId }, `person:${personId}:${region}`) };
  }

  // The signed-in user's account summary: user + their person + circle.
  @Get('me')
  async me(@CurrentUser() p: Principal) {
    const db = this.router.db(p.region);
    // Identity is in the Common DB; the person row lives in the country cell.
    const user = (await this.router.common().select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    if (!user) throw new NotFoundException();
    const person = user.personId ? (await db.select().from(s.persons).where(eq(s.persons.id, user.personId)))[0] : undefined;
    const circleId = person?.circleId ?? null;
    // Decrypt the person's sealed profile attributes before returning (the wire shape stays
    // plaintext jsonb; only the at-rest column is ciphertext).
    const revealed = person ? { ...person, ...(await revealPersonNames(this.keys, person)), attributes: await this.revealAttrs(person) } : null;
    const ident = revealIdentity(this.crypto, user);
    return {
      user: { id: user.id, email: ident.email, displayName: ident.displayName, region: p.region, accountRef: user.accountRef ?? null },
      person: revealed,
      circleId,
    };
  }

  @Get('persons/:id')
  async getPerson(@CurrentUser() p: Principal, @Param('id') id: string) {
    const person = (await this.router.db(p.region).select().from(s.persons).where(eq(s.persons.id, id)))[0];
    if (!person) throw new NotFoundException();
    await this.access.assertMember(p, person.circleId);
    return { ...person, ...(await revealPersonNames(this.keys, person)), attributes: await this.revealAttrs(person) };
  }

  @Patch('persons/:id')
  async updatePerson(@CurrentUser() p: Principal, @Param('id') id: string, @Body() body: ProfilePatch) {
    const db = this.router.db(p.region);
    const person = (await db.select().from(s.persons).where(eq(s.persons.id, id)))[0];
    if (!person) throw new NotFoundException();
    await this.access.assertManager(p, person.circleId);
    const now = Date.now();
    // Merge onto the DECRYPTED existing attributes, then re-seal under the person's key so the
    // column stays ciphertext at rest (a DB leak yields nothing readable).
    const existingAttrs = await this.revealAttrs(person);
    const mergedAttrs = body.attributes !== undefined ? { ...existingAttrs, ...body.attributes } : existingAttrs;
    // Merge onto the DECRYPTED existing names and re-seal under the person's key (plaintext
    // columns scrubbed). Re-sealing on every save also migrates any legacy plaintext row.
    const existingNames = await revealPersonNames(this.keys, person);
    const mergedNames = {
      displayName: body.displayName !== undefined ? body.displayName : existingNames.displayName,
      legalFirstName: body.legalFirstName !== undefined ? body.legalFirstName : existingNames.legalFirstName,
      surname: body.surname !== undefined ? body.surname : existingNames.surname,
      maritalName: body.maritalName !== undefined ? body.maritalName : existingNames.maritalName,
    };
    await db.update(s.persons).set({
      ...(await sealedPersonNameColumns(this.keys, p.region, id, mergedNames)),
      ...(body.attributes !== undefined ? { attributes: await this.sealAttrs(mergedAttrs, p.region, id) } : {}),
      updatedBy: p.userId, updatedAt: now,
    }).where(eq(s.persons.id, id));
    const name = nameString(mergedNames);
    if (name) await new GraphRepo(this.router.graph(p.region)).upsertPerson({ id, circleId: person.circleId, nameToken: graphNameToken(this.crypto, p.region, name) });

    // Soft (non-blocking) duplicate signal: warn if ANOTHER profile in the same circle shares
    // this name + date of birth (a likely duplicate of the same person). National-ID matches are
    // hard-blocked elsewhere; this is advisory only.
    const key = nameDobKey(name, typeof mergedAttrs.dob === 'string' ? mergedAttrs.dob : undefined);
    let duplicateWarning: string | undefined;
    if (key) {
      const peers = await db.select().from(s.persons).where(eq(s.persons.circleId, person.circleId));
      for (const q of peers) {
        if (q.id === id) continue;
        const qAttrs = await this.revealAttrs(q);
        const qNames = await revealPersonNames(this.keys, q);
        const qKey = nameDobKey(
          nameString(qNames),
          typeof qAttrs.dob === 'string' ? qAttrs.dob : undefined,
        );
        if (qKey === key) { duplicateWarning = 'Another profile with the same name and date of birth already exists in this family — this may be a duplicate.'; break; }
      }
    }
    return { ok: true, ...(duplicateWarning ? { duplicateWarning } : {}) };
  }
}
