import { Body, Controller, Get, Post, Patch, Delete, Param, Query, Res, UseGuards, BadRequestException, NotFoundException, ForbiddenException, ConflictException } from '@nestjs/common';
import type { Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { CircleAccess } from '../access/circle-access';
import { EncryptionService } from '../crypto/encryption.service';
import { KeyService, type Owner } from '../crypto/key.service';
import { GraphRepo } from '../graph/graph-repo';
import { regimesFor } from '../db/regime';
import type { Principal } from '../auth/auth.service';
import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import { extractIdentities } from '@anvaya/domain';
import * as s from '../db/schema';

// A record's `data` column holds either plaintext (legacy) or a sealed envelope:
//   { __sealed: EnvelopeEnvelope }   ← encrypted at rest
type SealedData = { __sealed: EnvelopeEnvelope };
const isSealed = (d: unknown): d is SealedData =>
  typeof d === 'object' && d !== null && '__sealed' in (d as Record<string, unknown>);

// Information Library records — the family's life information filed by category/type, with
// version history (renewing a document keeps the old version) and document scans/photos
// attached. Region-routed + circle-scoped: a caller only ever reads/writes their own
// circle's records (their home-region cell), enforced server-side.
interface CreateRecordBody {
  category: string;
  type: string;
  title: string;
  data?: Record<string, unknown>;
  personId?: string;
  /** OneFabric catalog entity this record instantiates (e.g. e_passport_uk). */
  entityId?: string;
  /** Jurisdiction the record pertains to (defaults to the caller's residency region). */
  country?: string;
  /** Security zone (standard | sensitive | restricted); defaults from the type. */
  zone?: string;
  /** When set, this is a NEW VERSION replacing that record (the old one becomes historic). */
  supersedesId?: string;
  /** Private to a person (sealed under their own key, hidden from other family members) rather
   *  than shared with the family circle. The Digital Locker uses this. */
  private?: boolean;
}
interface AddFileBody { name: string; mime: string; size: number; dataBase64: string }

const rid = () => Math.random().toString(36).slice(2, 10);
const MAX_FILE = 8 * 1024 * 1024; // 8 MB per attachment
// Block executables / archives / scripts at the API (defence in depth).
const BLOCKED_MIME = /(application\/(x-msdownload|x-msdos-program|x-sh|x-executable|zip|x-zip|x-rar|x-7z|x-tar|java-archive|x-bsh)|text\/x-sh)/i;

@Controller('records')
@UseGuards(AuthGuard)
export class RecordsController {
  constructor(
    private readonly router: RegionRouter,
    private readonly access: CircleAccess,
    private readonly crypto: EncryptionService,
    private readonly keys: KeyService,
  ) {}

  /** Decrypt a record's data for the response (routes by key scope; handles legacy plaintext). */
  private async revealData(rec: { id: string; region: string; data: unknown }): Promise<Record<string, unknown>> {
    if (isSealed(rec.data)) {
      try {
        return await this.keys.openJson<Record<string, unknown>>(rec.data.__sealed, rec.region as RegionCode, `record:${rec.id}:${rec.region}`);
      } catch {
        return {};
      }
    }
    return (rec.data as Record<string, unknown>) ?? {};
  }

  /** The encryption/access owner of a record: a person (private) or the family circle (shared). */
  private ownerOf(rec: { circleId: string; ownerScope?: string | null; ownerPersonId?: string | null }): Owner {
    return rec.ownerScope === 'person' && rec.ownerPersonId
      ? { scope: 'person', id: rec.ownerPersonId }
      : { scope: 'circle', id: rec.circleId };
  }

  private async callerCircle(p: Principal): Promise<string> {
    // The active account (from the session) decides which circle this request operates on.
    return this.access.callerCircle(p);
  }

  /** The home region of a person, found by scanning cells (a cross-region member resides in their
   *  own country cell). Returns undefined if the person isn't found in any cell. */
  private async personRegion(personId: string): Promise<RegionCode | undefined> {
    for (const region of this.router.regions()) {
      const row = (await this.router.db(region).select({ id: s.persons.id }).from(s.persons).where(eq(s.persons.id, personId)))[0];
      if (row) return region;
    }
    return undefined;
  }

  /** Locate a record across cells — a document filed against a cross-region member lives in that
   *  member's region cell, not necessarily the caller's. Returns the row + the region it's in. */
  private async findRecordCell(recordId: string): Promise<{ rec: typeof s.records.$inferSelect; region: RegionCode } | undefined> {
    for (const region of this.router.regions()) {
      const rec = (await this.router.db(region).select().from(s.records).where(eq(s.records.id, recordId)))[0];
      if (rec) return { rec, region };
    }
    return undefined;
  }

  @Get()
  async list(@CurrentUser() p: Principal, @Query('category') category?: string, @Query('type') type?: string, @Query('history') history?: string) {
    const circleId = await this.callerCircle(p);
    const callerPerson = await this.access.callerPersonId(p);
    // The family's records span cells: the circle's own records in its region + each member's
    // documents in their residency cell. Gather across every cell, keyed by this circle.
    const result = [] as Array<{ data: Record<string, unknown>; files: { id: string; name: string; mime: string; size: number }[] } & Record<string, unknown>>;
    for (const region of this.router.regions()) {
      const db = this.router.db(region);
      const where = [eq(s.records.circleId, circleId)];
      if (category) where.push(eq(s.records.category, category));
      if (type) where.push(eq(s.records.type, type));
      // Default to current versions only; ?history=1 includes superseded versions.
      if (history !== '1') where.push(eq(s.records.status, 'current'));
      const rows = await db.select().from(s.records).where(and(...where));
      for (const r of rows) {
        // Person-private records are only revealed to their owner (not other family members).
        if (r.ownerScope === 'person' && r.ownerPersonId && r.ownerPersonId !== callerPerson) continue;
        const files = await db.select({ id: s.recordFiles.id, name: s.recordFiles.name, mime: s.recordFiles.mime, size: s.recordFiles.size }).from(s.recordFiles).where(eq(s.recordFiles.recordId, r.id));
        result.push({ ...r, data: await this.revealData(r), files });
      }
    }
    return result.sort((a, b) => (b.createdAt as number) - (a.createdAt as number));
  }

  /** Per-category/type counts of CURRENT records — powers the library tree badges. */
  @Get('counts')
  async counts(@CurrentUser() p: Principal) {
    const circleId = await this.callerCircle(p);
    const counts: Record<string, number> = {};
    // Count across every cell so members' documents (stored in their own region) are included.
    for (const region of this.router.regions()) {
      const rows = await this.router.db(region).select().from(s.records).where(and(eq(s.records.circleId, circleId), eq(s.records.status, 'current')));
      for (const r of rows) counts[`${r.category}.${r.type}`] = (counts[`${r.category}.${r.type}`] ?? 0) + 1;
    }
    return counts;
  }

  @Post()
  async create(@CurrentUser() p: Principal, @Body() body: CreateRecordBody) {
    if (!body.category || !body.type || !body.title?.trim()) {
      throw new BadRequestException('category, type and title are required');
    }
    const circleId = await this.callerCircle(p);
    await this.access.assertMember(p, circleId);
    // RESIDENCY / COUNTRY PROFILES: a document filed against a family member is stored in the cell
    // of the COUNTRY PROFILE it belongs to — a person can have an India profile and a UK profile,
    // and each country's documents live in that country's cell (the chosen `country`). If no hosted
    // country is given, fall back to the member's residency cell. Shared / your own records stay in
    // the circle's region.
    const hostedRegions = this.router.regions();
    const wantedCountry = body.country as RegionCode | undefined;
    const recRegion = body.personId
      ? (wantedCountry && hostedRegions.includes(wantedCountry) ? wantedCountry : (await this.personRegion(body.personId)) ?? p.region)
      : p.region;
    const db = this.router.db(recRegion);
    const now = Date.now();
    let version = 1;
    // New version of an existing record: retire the old one (kept as history).
    if (body.supersedesId) {
      const old = (await db.select().from(s.records).where(eq(s.records.id, body.supersedesId)))[0];
      if (!old) throw new NotFoundException('Record to supersede not found');
      if (old.circleId !== circleId) throw new ForbiddenException('Not your record');
      version = (old.version ?? 1) + 1;
      await db.update(s.records).set({ status: 'historic', validTo: now, updatedAt: now }).where(eq(s.records.id, old.id));
    }
    const country = body.country ?? recRegion;
    // De-duplicate on STRONG identifiers (national IDs / passport / licence): within a country,
    // a given identifier can belong to only one profile. We match on a region-scoped BLIND
    // INDEX (HMAC) — never the plaintext — so two profiles in the same country can't claim the
    // same national ID. Same person/circle re-saving (e.g. renewing a document) is allowed.
    const subject = body.personId || `circle:${circleId}`;
    const identities = extractIdentities(body.type, body.data);
    const claims = identities.map((idn) => ({ ...idn, idKey: this.crypto.blindIndex(country as RegionCode, `${idn.kind}:${idn.value}`) }));
    for (const c of claims) {
      const existing = (await db.select().from(s.identityClaims).where(eq(s.identityClaims.idKey, c.idKey)))[0];
      if (existing) {
        const existingSubject = existing.personId || `circle:${existing.circleId}`;
        if (existingSubject !== subject) {
          throw new ConflictException(`This ${c.label} is already registered to another profile in ${country}.`);
        }
      }
    }
    const id = `rec_${rid()}`;
    const zone = body.zone ?? 'standard';
    // The catalogued entity this record instantiates (separate per country where the
    // document differs); fall back to a plain per-type id if the client didn't supply one.
    const entityId = body.entityId ?? `e_${body.type}`;
    // Owner of the record: the person (private) or the family circle (shared). The data is sealed
    // under that owner's key (region KEK → owner key → record DEK).
    const owner: Owner = body.private ? { scope: 'person', id: body.personId ?? await this.access.callerPersonId(p) } : { scope: 'circle', id: circleId };
    const sealed: SealedData = { __sealed: await this.keys.sealJson(body.data ?? {}, recRegion, owner, `record:${id}:${recRegion}`) };
    await db.insert(s.records).values({
      id, circleId, region: recRegion, personId: body.personId ?? null,
      ownerScope: owner.scope, ownerPersonId: owner.scope === 'person' ? owner.id : null,
      category: body.category, type: body.type, entityId, country, zone, compliance: regimesFor(country),
      title: body.title.trim(),
      data: sealed, status: 'current', version, supersedesId: body.supersedesId ?? null,
      validFrom: now, validTo: null, createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    // Claim this profile's strong identifiers so a future duplicate is blocked (idempotent).
    for (const c of claims) {
      await db.insert(s.identityClaims)
        .values({ idKey: c.idKey, personId: body.personId ?? '', circleId, region: country, kind: c.kind, label: c.label, createdBy: p.userId, createdAt: now })
        .onConflictDoNothing();
    }
    // Mirror into the country knowledge graph (best-effort): a Document node + HOLDS edge.
    // Non-sensitive metadata only — the sealed field data never leaves Postgres.
    try {
      await new GraphRepo(this.router.graph(recRegion)).upsertRecord({
        id, circleId, personId: body.personId ?? null, entity: entityId, type: body.type,
      });
    } catch (err) {
      console.warn(`graph mirror skipped for ${id}:`, err instanceof Error ? err.message : err);
    }
    return { id, circleId, category: body.category, type: body.type, entityId, country, zone, title: body.title.trim(), data: body.data ?? {}, status: 'current', version, supersedesId: body.supersedesId ?? null, files: [], createdAt: now, updatedAt: now };
  }

  /** Edit a record IN PLACE (fix details) — re-seals the data, re-checks national-ID duplicates,
   *  keeps the same version. Use Renew (supersede) for a genuinely new edition. */
  @Patch(':id')
  async update(@CurrentUser() p: Principal, @Param('id') id: string, @Body() body: { title?: string; data?: Record<string, unknown> }) {
    const found = await this.findRecordCell(id);
    if (!found) throw new NotFoundException('Record not found');
    const { rec, region } = found;
    const db = this.router.db(region);
    await this.access.assertMember(p, rec.circleId);
    if (rec.status === 'historic') throw new BadRequestException('This is a historic version — edit the current one');
    const now = Date.now();
    const country = (rec.country as string) || region;
    const data = body.data ?? {};
    // Re-run the national-ID duplicate gate (allow this record's own profile/circle to keep its IDs).
    const subject = rec.personId || `circle:${rec.circleId}`;
    const claims = extractIdentities(rec.type, data).map((idn) => ({ ...idn, idKey: this.crypto.blindIndex(country as RegionCode, `${idn.kind}:${idn.value}`) }));
    for (const c of claims) {
      const existing = (await db.select().from(s.identityClaims).where(eq(s.identityClaims.idKey, c.idKey)))[0];
      if (existing && (existing.personId || `circle:${existing.circleId}`) !== subject) {
        throw new ConflictException(`This ${c.label} is already registered to another profile in ${country}.`);
      }
    }
    const sealed: SealedData = { __sealed: await this.keys.sealJson(data, region, this.ownerOf(rec), `record:${id}:${region}`) };
    await db.update(s.records).set({
      ...(body.title?.trim() ? { title: body.title.trim() } : {}),
      data: sealed, updatedBy: p.userId, updatedAt: now,
    }).where(eq(s.records.id, id));
    for (const c of claims) {
      await db.insert(s.identityClaims)
        .values({ idKey: c.idKey, personId: rec.personId ?? '', circleId: rec.circleId, region: country, kind: c.kind, label: c.label, createdBy: p.userId, createdAt: now })
        .onConflictDoNothing();
    }
    return { id, title: body.title?.trim() ?? rec.title, data, status: rec.status, version: rec.version ?? 1, updatedAt: now };
  }

  private async assertRecord(p: Principal, recordId: string, circleId: string): Promise<{ rec: typeof s.records.$inferSelect; region: RegionCode }> {
    const found = await this.findRecordCell(recordId);
    if (!found) throw new NotFoundException('Record not found');
    if (found.rec.circleId !== circleId) throw new ForbiddenException('Not your record');
    return found;
  }

  @Post(':id/files')
  async addFile(@CurrentUser() p: Principal, @Param('id') recordId: string, @Body() body: AddFileBody) {
    if (!body?.dataBase64 || !body.name || !body.mime) throw new BadRequestException('name, mime and dataBase64 are required');
    if (BLOCKED_MIME.test(body.mime)) throw new BadRequestException('That file type is not allowed');
    if ((body.size ?? 0) > MAX_FILE) throw new BadRequestException('File too large (max 8 MB)');
    const circleId = await this.callerCircle(p);
    await this.access.assertMember(p, circleId);
    const { region } = await this.assertRecord(p, recordId, circleId);
    const now = Date.now();
    const id = `file_${rid()}`;
    // Seal the file bytes at rest in the RECORD's region (member docs live in the member's cell);
    // the column then holds the envelope JSON, not the scan.
    const sealed = JSON.stringify(this.crypto.sealText(body.dataBase64, region, `file:${id}:${region}`));
    await this.router.db(region).insert(s.recordFiles).values({
      id, recordId, circleId, region, name: body.name, mime: body.mime, size: body.size ?? 0,
      dataBase64: sealed, status: 'active', createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
    });
    return { id, recordId, name: body.name, mime: body.mime, size: body.size ?? 0, createdAt: now };
  }

  @Get(':id/files')
  async listFiles(@CurrentUser() p: Principal, @Param('id') recordId: string) {
    const circleId = await this.callerCircle(p);
    const { region } = await this.assertRecord(p, recordId, circleId);
    return this.router.db(region).select({ id: s.recordFiles.id, name: s.recordFiles.name, mime: s.recordFiles.mime, size: s.recordFiles.size, createdAt: s.recordFiles.createdAt }).from(s.recordFiles).where(eq(s.recordFiles.recordId, recordId));
  }

  @Get('file/:fileId')
  async serveFile(@CurrentUser() p: Principal, @Param('fileId') fileId: string, @Res() res: Response) {
    const circleId = await this.callerCircle(p);
    // The file lives in its record's region cell — scan cells to find it.
    let f: typeof s.recordFiles.$inferSelect | undefined;
    let fileRegion: RegionCode = p.region;
    for (const region of this.router.regions()) {
      const row = (await this.router.db(region).select().from(s.recordFiles).where(eq(s.recordFiles.id, fileId)))[0];
      if (row) { f = row; fileRegion = region; break; }
    }
    if (!f) throw new NotFoundException('File not found');
    if (f.circleId !== circleId) throw new ForbiddenException('Not your file');
    // A person-private record's files are only served to that person, not other family members.
    const rec = (await this.router.db(fileRegion).select().from(s.records).where(eq(s.records.id, f.recordId)))[0];
    if (rec?.ownerScope === 'person' && rec.ownerPersonId && rec.ownerPersonId !== (await this.access.callerPersonId(p))) {
      throw new ForbiddenException('This document is private to another family member');
    }
    // Stored value is the sealed envelope JSON (or legacy raw base64); recover the bytes.
    let base64 = f.dataBase64;
    try {
      const env = JSON.parse(f.dataBase64) as EnvelopeEnvelope;
      if (env && (env as { key?: unknown }).key) base64 = this.crypto.openText(env, `file:${f.id}:${f.region}`);
    } catch {
      /* legacy plaintext base64 — serve as-is */
    }
    const buf = Buffer.from(base64, 'base64');
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(f.name)}"`);
    res.send(buf);
  }

  /** Delete a record (use when the information was entered wrongly). Removes its attachments
   *  and releases any national-ID de-duplication claim it held, so the corrected value can be
   *  re-entered. Circle-scoped: you can only delete your own circle's records. */
  @Delete(':id')
  async remove(@CurrentUser() p: Principal, @Param('id') recordId: string) {
    const circleId = await this.callerCircle(p);
    await this.access.assertMember(p, circleId);
    const { rec, region } = await this.assertRecord(p, recordId, circleId);
    const db = this.router.db(region);
    // Release identity claims this record established (recomputed from its decrypted values),
    // so deleting a wrong entry frees the national ID to be entered correctly again.
    try {
      const data = await this.revealData(rec);
      for (const idn of extractIdentities(rec.type, data)) {
        const idKey = this.crypto.blindIndex((rec.country ?? rec.region) as RegionCode, `${idn.kind}:${idn.value}`);
        await db.delete(s.identityClaims).where(eq(s.identityClaims.idKey, idKey));
      }
    } catch { /* best-effort claim release */ }
    await db.delete(s.recordFiles).where(eq(s.recordFiles.recordId, recordId));
    await db.delete(s.records).where(eq(s.records.id, recordId));
    return { ok: true };
  }
}
