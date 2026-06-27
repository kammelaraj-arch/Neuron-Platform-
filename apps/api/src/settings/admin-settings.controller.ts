// Platform Admin → Configuration management. Per-fabric DATA SOURCES + their typed connection
// configuration (DB connection strings, API base URLs/keys, OAuth apps, storage, …). Nothing
// is read from env: every value is entered here and stored ENCRYPTED in the fabric's own DB.
// Secret values are NEVER returned to the client. Restricted to the PLATFORM ADMIN (the first
// registered user). Served by the gateway, which can reach every fabric's database.

import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { asc, eq, inArray } from 'drizzle-orm';
import { generateTotpSecret, totpAuthUri, verifyTotp } from '@anvaya/domain';
import { isLocked, recordFailure, clearAttempts } from '../security/lockout';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { EncryptionService } from '../crypto/encryption.service';
import { revealIdentity } from '../auth/identity';
import { SettingsService, FABRICS, isFabric, type Fabric } from './settings.service';
import { CONNECTION_TYPES, connectionType, isConnectionKind } from './connection-types';
import { chatComplete } from '../ai/llm.providers';
import * as s from '../db/schema';

@Controller('admin')
@UseGuards(AuthGuard)
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService, private readonly router: RegionRouter, private readonly crypto: EncryptionService) {}

  // Emails explicitly granted the platform-admin role (comma-separated PLATFORM_ADMIN_EMAILS).
  private adminEmails(): string[] {
    const env = (process.env.PLATFORM_ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    // Designated platform operator — always allowed (in addition to any PLATFORM_ADMIN_EMAILS).
    return [...new Set([...env, 'sree@sree.com'])];
  }

  // Platform admin = a user whose email is in PLATFORM_ADMIN_EMAILS, OR (fallback) the first
  // registered user (earliest by created_at in the Common DB). The explicit allowlist makes the
  // operator role reliable even with multiple/test accounts.
  private async isAdmin(p: Principal): Promise<boolean> {
    const common = this.router.common();
    const allow = this.adminEmails();
    if (allow.length) {
      const u = (await common.select().from(s.users).where(eq(s.users.id, p.userId)))[0];
      if (u && allow.includes(revealIdentity(this.crypto, u).email.toLowerCase())) return true;
    }
    const first = (await common.select().from(s.users).orderBy(asc(s.users.createdAt)).limit(1))[0];
    return !!first && first.id === p.userId;
  }

  private async assertAdmin(p: Principal): Promise<void> {
    if (!(await this.isAdmin(p))) throw new ForbiddenException('Platform admin only');
  }

  /** Whether the caller is the platform admin, plus the admin's email (so the UI can guide a
   *  non-admin to sign in with the right account). Auth-gated only — never throws on non-admin. */
  @Get('whoami')
  async whoami(@CurrentUser() p: Principal) {
    const isPlatformAdmin = await this.isAdmin(p);
    const first = (await this.router.common().select().from(s.users).orderBy(asc(s.users.createdAt)).limit(1))[0];
    const allow = this.adminEmails();
    const adminEmail = allow[0] ?? (first ? revealIdentity(this.crypto, first).email : null) ?? null;
    return { isPlatformAdmin, adminEmail };
  }

  // --- Platform accounts: every registered user across the Common DB, with hold/reactivate/delete.
  // Restricted to the platform admin. Identity is revealed (sealed at rest) for the operator view.
  @Get('accounts')
  async accounts(@CurrentUser() p: Principal) {
    await this.assertAdmin(p);
    const common = this.router.common();
    const users = await common.select().from(s.users).orderBy(asc(s.users.createdAt));
    const acctRows = await common.select().from(s.userAccounts);
    const countBy = new Map<string, number>();
    for (const a of acctRows) countBy.set(a.userId, (countBy.get(a.userId) ?? 0) + 1);
    return users.map((u) => {
      const ident = revealIdentity(this.crypto, u);
      return {
        id: u.id, email: ident.email, displayName: ident.displayName, region: u.region,
        accountRef: u.accountRef ?? null, status: u.status ?? 'active', accounts: countBy.get(u.id) ?? 0,
        createdAt: u.createdAt, lastLogin: u.lastLogin ?? null, isSelf: u.id === p.userId,
      };
    });
  }

  /** Hold (suspend) or reactivate an account. A suspended account can't sign in. Can't act on self. */
  @Patch('accounts/:id/status')
  async setAccountStatus(@CurrentUser() p: Principal, @Param('id') id: string, @Body() b: { status?: string }) {
    await this.assertAdmin(p);
    if (id === p.userId) throw new BadRequestException('You can’t change your own account status.');
    const status = b?.status === 'active' ? 'active' : 'suspended';
    await this.router.common().update(s.users).set({ status, updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.users.id, id));
    return { ok: true, status };
  }

  /** Reset an account's password (admin support action). The new password is hashed (bcrypt) — never
   *  stored in the clear. Admin-only; audited. */
  @Patch('accounts/:id/password')
  async setAccountPassword(@CurrentUser() p: Principal, @Param('id') id: string, @Body() b: { password?: string }) {
    await this.assertAdmin(p);
    const pw = (b?.password ?? '').trim();
    if (pw.length < 8) throw new BadRequestException('Password must be at least 8 characters.');
    const passwordHash = await bcrypt.hash(pw, 10);
    await this.router.common().update(s.users).set({ passwordHash, mustChangePassword: false, updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.users.id, id));
    return { ok: true };
  }

  /** FULL delete (testing): purge the account AND all its family data across every region cell —
   *  records, files, identity claims, relationship edges, requests, memberships, crypto keys,
   *  persons, the circle(s) and organisation(s) — then the login + account links in Common. A real
   *  human's data may live in another cell (cross-region member), so we sweep all cells by circle.
   *  Irreversible. Can't delete self. (Audit log is left intact — it's an append-only record.) */
  @Delete('accounts/:id')
  async deleteAccount(@CurrentUser() p: Principal, @Param('id') id: string) {
    await this.assertAdmin(p);
    if (id === p.userId) throw new BadRequestException('You can’t delete your own account.');
    const common = this.router.common();
    const accts = await common.select().from(s.userAccounts).where(eq(s.userAccounts.userId, id));
    const circleIds = [...new Set(accts.map((a) => a.circleId))];
    const orgIds = [...new Set(accts.map((a) => a.organisationId))];
    for (const region of this.router.regions()) {
      const db = this.router.db(region);
      for (const circleId of circleIds) {
        const persons = await db.select({ id: s.persons.id }).from(s.persons).where(eq(s.persons.circleId, circleId));
        const ownerIds = [circleId, ...persons.map((x) => x.id)];
        await db.delete(s.recordFiles).where(eq(s.recordFiles.circleId, circleId));
        await db.delete(s.records).where(eq(s.records.circleId, circleId));
        await db.delete(s.identityClaims).where(eq(s.identityClaims.circleId, circleId));
        await db.delete(s.relationshipEdges).where(eq(s.relationshipEdges.circleId, circleId));
        await db.delete(s.connectionRequests).where(eq(s.connectionRequests.circleId, circleId));
        await db.delete(s.memberships).where(eq(s.memberships.circleId, circleId));
        await db.delete(s.cryptoKeys).where(inArray(s.cryptoKeys.ownerId, ownerIds));
        await db.delete(s.persons).where(eq(s.persons.circleId, circleId));
        await db.delete(s.circles).where(eq(s.circles.circleId, circleId));
      }
      if (orgIds.length) await db.delete(s.organisations).where(inArray(s.organisations.id, orgIds));
    }
    await common.delete(s.userAccounts).where(eq(s.userAccounts.userId, id));
    await common.delete(s.users).where(eq(s.users.id, id));
    return { ok: true, purged: circleIds.length };
  }

  /** FACTORY RESET (testing): delete ALL accounts, profiles and family data across every cell — a
   *  clean slate. Catalog/config (data sources, validation patterns, view templates, settings such
   *  as the Google key) and the audit log are KEPT so the platform still works. Platform-admin only;
   *  irreversible. After this, everyone is signed out and the platform has no accounts. */
  @Post('reset')
  async resetAll(@CurrentUser() p: Principal) {
    await this.assertAdmin(p);
    for (const region of this.router.regions()) {
      const db = this.router.db(region);
      // children → parents (best-effort; tables without rows / not in a cell are simply no-ops).
      const tables = [s.recordFiles, s.records, s.identityClaims, s.relationshipEdges, s.connectionRequests, s.memberships, s.cryptoKeys, s.addressBook, s.partyIdentifiers, s.contacts, s.companies, s.connections, s.persons, s.circles, s.organisations];
      for (const t of tables) { try { await db.delete(t); } catch { /* table absent in this cell */ } }
    }
    const common = this.router.common();
    await common.delete(s.userAccounts);
    await common.delete(s.users);
    return { ok: true };
  }

  private fabric(q: string | undefined): Fabric {
    if (!q || !isFabric(q)) throw new BadRequestException('Unknown fabric');
    return q;
  }

  // --- Platform security PIN (gates destructive actions) ---
  /** Whether a security PIN is set (no value). Auth-gated only, so the delete dialog can check. */
  @Get('security/pin')
  async pinStatus() {
    return { configured: await this.settings.securityPinConfigured() };
  }
  /** Set/replace the security PIN (4–8 digits). Platform admin only. */
  @Put('security/pin')
  async setPin(@CurrentUser() p: Principal, @Body() body: { pin?: string }) {
    await this.assertAdmin(p);
    const pin = (body?.pin ?? '').trim();
    if (!/^\d{4,8}$/.test(pin)) throw new BadRequestException('PIN must be 4–8 digits');
    await this.settings.setSecurityPinHash(await bcrypt.hash(pin, 10), p.userId);
    return { ok: true };
  }
  /** Remove the security PIN. Platform admin only. */
  @Delete('security/pin')
  async clearPin(@CurrentUser() p: Principal) {
    await this.assertAdmin(p);
    await this.settings.clearSecurityPin();
    return { ok: true };
  }
  /** Verify an entered PIN (any signed-in user, so the delete dialog can gate on it). */
  @Post('security/pin/verify')
  async verifyPin(@CurrentUser() p: Principal, @Body() body: { pin?: string }) {
    // Lock out PIN guessing after repeated failures (a 4-digit PIN is only 10k combos).
    const key = `pin:${p.userId}`;
    if (isLocked(key)) throw new ForbiddenException('Too many incorrect PIN attempts — try again later.');
    const hash = await this.settings.readSecurityPinHash();
    if (!hash) return { ok: true }; // no PIN configured → nothing to verify against
    const ok = await bcrypt.compare((body?.pin ?? '').trim(), hash);
    if (ok) clearAttempts(key); else recordFailure(key);
    return { ok };
  }

  // --- Per-user authenticator (TOTP) second factor — PIN + OTP ---
  // Any signed-in user can enrol their OWN authenticator app. The PIN is something you know; the
  // OTP is something you have (a time-based code from your phone) — together a strong step-up for
  // unlocking the Digital Locker / destructive actions. SMS/email OTP is deliberately NOT used:
  // an authenticator code never traverses an interceptable channel after the one-time enrolment.

  /** Whether the caller has an authenticator enrolled and activated. */
  @Get('security/otp')
  async otpStatus(@CurrentUser() p: Principal) {
    return this.settings.totpStatus(p.userId);
  }

  /** Begin enrolment: mint a fresh secret (stored inactive) and return the otpauth URI + secret
   *  so the UI can render a QR code / manual key. Activated only after a code is verified. */
  @Post('security/otp/enroll')
  async otpEnroll(@CurrentUser() p: Principal) {
    const secret = generateTotpSecret();
    await this.settings.setTotp(p.userId, secret, false, p.userId);
    const u = (await this.router.common().select().from(s.users).where(eq(s.users.id, p.userId)))[0];
    const account = u?.email ?? p.userId;
    return { secret, otpauthUri: totpAuthUri(secret, account, 'Anvaya') };
  }

  /** Confirm enrolment: verify a code against the pending secret, then activate it. */
  @Post('security/otp/activate')
  async otpActivate(@CurrentUser() p: Principal, @Body() body: { code?: string }) {
    const rec = await this.settings.readTotp(p.userId);
    if (!rec) throw new BadRequestException('No enrolment in progress — start enrolment first.');
    if (!verifyTotp(rec.secret, (body?.code ?? '').trim())) throw new BadRequestException('That code is not valid — check your authenticator and try again.');
    await this.settings.setTotp(p.userId, rec.secret, true, p.userId);
    return { ok: true };
  }

  /** Verify an OTP step-up (rate-limited, like the PIN). Returns ok:true when no OTP is enrolled
   *  so callers can treat OTP as optional-but-enforced-when-present. */
  @Post('security/otp/verify')
  async otpVerify(@CurrentUser() p: Principal, @Body() body: { code?: string }) {
    const key = `otp:${p.userId}`;
    if (isLocked(key)) throw new ForbiddenException('Too many incorrect codes — try again later.');
    const rec = await this.settings.readTotp(p.userId);
    if (!rec || !rec.active) return { ok: true, enrolled: false };
    const ok = verifyTotp(rec.secret, (body?.code ?? '').trim());
    if (ok) clearAttempts(key); else recordFailure(key);
    return { ok, enrolled: true };
  }

  /** Disable the authenticator. Requires a current valid code (proves it's really you). */
  @Delete('security/otp')
  async otpDisable(@CurrentUser() p: Principal, @Body() body: { code?: string }) {
    const rec = await this.settings.readTotp(p.userId);
    if (rec?.active && !verifyTotp(rec.secret, (body?.code ?? '').trim())) {
      throw new BadRequestException('Enter a current authenticator code to turn off OTP.');
    }
    await this.settings.clearTotp(p.userId);
    return { ok: true };
  }

  /** The fabrics that can be configured + the connection-type catalogue (for the wizard). */
  @Get('config/meta')
  async meta(@CurrentUser() p: Principal) {
    await this.assertAdmin(p);
    return { fabrics: FABRICS, connectionTypes: CONNECTION_TYPES };
  }

  /** All data sources for a fabric, each with its config entries (no secret values). */
  @Get('datasources')
  async list(@CurrentUser() p: Principal, @Query('fabric') fabricQ?: string) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    // Built-in provisioned sources (the fabric's own DB + graph) shown read-only, then the
    // admin-added sources with their stored config.
    const system = this.settings.systemSources(fabric).map((src) => ({ ...src, updatedAt: 0, type: connectionType(src.kind) ?? null }));
    const sources = await this.settings.listSources(fabric);
    const withConfig = await Promise.all(sources.map(async (src) => ({
      ...src,
      type: connectionType(src.kind) ?? null,
      config: await this.settings.listConfig(fabric, src.id),
    })));
    return { fabric, sources: [...system, ...withConfig] };
  }

  /** Add a data source (Level 0): pick a connection type + name. */
  @Post('datasources')
  async add(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Body() body: { kind?: string; name?: string }) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    if (!body?.kind || !isConnectionKind(body.kind)) throw new BadRequestException('Unknown connection type');
    const name = (body.name ?? '').trim() || (connectionType(body.kind)?.label ?? body.kind);
    const id = await this.settings.addSource(fabric, body.kind, name, p.userId);
    return { ok: true, id };
  }

  /** Set one config value (Level 1) on a data source. */
  @Put('datasources/:id/config/:key')
  async setConfig(
    @CurrentUser() p: Principal,
    @Query('fabric') fabricQ: string | undefined,
    @Param('id') id: string,
    @Param('key') key: string,
    @Body() body: { value?: string },
  ) {
    await this.assertAdmin(p);
    if (id.startsWith('sys_')) throw new BadRequestException('Provisioned data source is read-only');
    const fabric = this.fabric(fabricQ);
    const src = (await this.settings.listSources(fabric)).find((x) => x.id === id);
    if (!src) throw new BadRequestException('Unknown data source');
    const value = (body?.value ?? '').trim();
    if (value) await this.settings.setConfig(fabric, id, src.kind, key, value, p.userId);
    else await this.settings.clearConfig(fabric, id, key);
    return { ok: true };
  }

  @Patch('datasources/:id/status')
  async status(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('id') id: string, @Body() body: { status?: string }) {
    await this.assertAdmin(p);
    if (id.startsWith('sys_')) throw new BadRequestException('Provisioned data source is read-only');
    const fabric = this.fabric(fabricQ);
    const status = body?.status === 'disabled' ? 'disabled' : 'active';
    await this.settings.setSourceStatus(fabric, id, status, p.userId);
    return { ok: true };
  }

  @Delete('datasources/:id')
  async remove(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('id') id: string) {
    await this.assertAdmin(p);
    if (id.startsWith('sys_')) throw new BadRequestException('Provisioned data source is read-only');
    const fabric = this.fabric(fabricQ);
    await this.settings.removeSource(fabric, id);
    return { ok: true };
  }

  // --- Validation patterns (regex catalogue) per fabric ---
  @Get('patterns')
  async listPatterns(@CurrentUser() p: Principal, @Query('fabric') fabricQ?: string) {
    await this.assertAdmin(p);
    return { fabric: this.fabric(fabricQ), patterns: await this.settings.listPatterns(this.fabric(fabricQ)) };
  }

  @Put('patterns/:id')
  async setPattern(
    @CurrentUser() p: Principal,
    @Query('fabric') fabricQ: string | undefined,
    @Param('id') id: string,
    @Body() body: { name?: string; pattern?: string; example?: string; message?: string },
  ) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    if (!/^[a-z0-9_]+$/i.test(id)) throw new BadRequestException('Pattern id must be alphanumeric/underscore');
    if (!body?.pattern) throw new BadRequestException('Pattern (regex) is required');
    try { new RegExp(body.pattern); } catch { throw new BadRequestException('Invalid regular expression'); }
    await this.settings.setPattern(fabric, {
      id, name: (body.name ?? id).trim(), pattern: body.pattern,
      example: (body.example ?? '').trim(), message: (body.message ?? 'Invalid value').trim(),
    }, p.userId);
    return { ok: true };
  }

  @Delete('patterns/:id')
  async deletePattern(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('id') id: string) {
    await this.assertAdmin(p);
    await this.settings.deletePattern(this.fabric(fabricQ), id);
    return { ok: true };
  }

  // --- Authored entity model (entities + fields) per fabric ---
  @Get('entities')
  async listEntities(@CurrentUser() p: Principal, @Query('fabric') fabricQ?: string) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    return { fabric, entities: await this.settings.listEntities(fabric) };
  }

  @Put('entities/:id')
  async setEntity(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('id') id: string, @Body() body: { name?: string; label?: string; description?: string; status?: string }) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    if (!/^[a-z0-9_]+$/i.test(id)) throw new BadRequestException('Entity id must be alphanumeric/underscore');
    await this.settings.setEntity(fabric, { id, name: (body.name ?? id).trim(), label: (body.label ?? id).trim(), description: body.description, status: body.status }, p.userId);
    return { ok: true };
  }

  @Delete('entities/:id')
  async deleteEntity(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('id') id: string) {
    await this.assertAdmin(p);
    await this.settings.deleteEntity(this.fabric(fabricQ), id);
    return { ok: true };
  }

  @Get('entities/:id/fields')
  async listFields(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('id') id: string) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    return { fabric, entityId: id, fields: await this.settings.listFields(fabric, id) };
  }

  @Put('entities/:id/fields/:fieldId')
  async setField(
    @CurrentUser() p: Principal,
    @Query('fabric') fabricQ: string | undefined,
    @Param('id') entityId: string,
    @Param('fieldId') fieldId: string,
    @Body() body: { name?: string; label?: string; dataType?: string; controlType?: string; validationPatternId?: string; category?: string; required?: boolean; readOnly?: boolean; isPrimaryKey?: boolean; isForeignKey?: boolean; isUnique?: boolean; fkEntityId?: string; securityLevel?: string; info?: string; defaultValue?: string; options?: string[]; controlOptions?: Record<string, unknown>; sequence?: number },
  ) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    if (!body?.name || !/^[a-zA-Z0-9_]+$/.test(body.name)) throw new BadRequestException('Field name must be alphanumeric/underscore');
    const id = `${entityId}__${body.name}`;
    void fieldId;
    await this.settings.setField(fabric, {
      id, entityId, name: body.name, label: (body.label ?? body.name).trim(),
      dataType: body.dataType ?? 'string', controlType: body.controlType ?? 'text',
      ...(body.validationPatternId ? { validationPatternId: body.validationPatternId } : {}),
      category: body.category ?? 'primary', required: body.required ?? (body.category === 'primary'),
      readOnly: body.readOnly ?? false, isPrimaryKey: body.isPrimaryKey ?? false, isForeignKey: body.isForeignKey ?? false,
      isUnique: body.isUnique ?? false, ...(body.fkEntityId ? { fkEntityId: body.fkEntityId } : {}),
      securityLevel: body.securityLevel ?? 'personal',
      info: body.info ?? '', defaultValue: body.defaultValue ?? '', options: body.options ?? [], controlOptions: body.controlOptions ?? {}, sequence: body.sequence ?? 0,
    }, p.userId);
    return { ok: true, id };
  }

  @Delete('entities/:id/fields/:fieldId')
  async deleteField(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('fieldId') fieldId: string) {
    await this.assertAdmin(p);
    await this.settings.deleteField(this.fabric(fabricQ), fieldId);
    return { ok: true };
  }

  // --- View templates (admin-built quick-card layouts) ---
  @Get('templates')
  async listTemplates(@CurrentUser() p: Principal, @Query('fabric') fabricQ?: string, @Query('entity') entity?: string) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    return { fabric, templates: await this.settings.listTemplates(fabric, entity) };
  }

  @Put('templates/:id')
  async setTemplate(
    @CurrentUser() p: Principal,
    @Query('fabric') fabricQ: string | undefined,
    @Param('id') id: string,
    @Body() body: { entityId?: string; name?: string; layout?: unknown; isQuickCard?: boolean },
  ) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    if (!body?.entityId) throw new BadRequestException('entityId is required');
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new BadRequestException('Template id must be alphanumeric');
    await this.settings.setTemplate(fabric, {
      id, entityId: body.entityId, name: (body.name ?? 'Template').trim(),
      layout: body.layout ?? {}, isQuickCard: body.isQuickCard ?? false,
    }, p.userId);
    return { ok: true };
  }

  @Delete('templates/:id')
  async deleteTemplate(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Param('id') id: string) {
    await this.assertAdmin(p);
    await this.settings.deleteTemplate(this.fabric(fabricQ), id);
    return { ok: true };
  }

  // --- LLM connectivity test (Ollama / any OpenAI-compatible chat endpoint) ---
  /** Send a tiny prompt through the fabric's configured `ollama` data source and report whether it
   *  answered. Endpoint/token/model are read (decrypted) from config — nothing is hard-coded and no
   *  secret is returned. Lets the admin confirm a self-hosted LLM is reachable before relying on it. */
  @Post('llm/test')
  async llmTest(@CurrentUser() p: Principal, @Query('fabric') fabricQ: string | undefined, @Body() body: { prompt?: string }) {
    await this.assertAdmin(p);
    const fabric = this.fabric(fabricQ);
    const endpoint = await this.settings.resolveByKind(fabric, 'ollama', 'endpoint');
    if (!endpoint) throw new BadRequestException('No Ollama / OpenAI-compatible LLM is configured for this fabric — add one under Data Sources first.');
    const apiKey = (await this.settings.resolveByKind(fabric, 'ollama', 'api_key')) ?? '';
    const model = (await this.settings.resolveByKind(fabric, 'ollama', 'model')) ?? '';
    const prompt = (body?.prompt ?? '').trim() || 'Reply with the single word: ok';
    const { text, error } = await chatComplete({ endpoint, apiKey, model }, [{ role: 'user', content: prompt }]);
    if (error) return { ok: false, error, model: model || null };
    return { ok: true, model: model || null, reply: text };
  }
}
