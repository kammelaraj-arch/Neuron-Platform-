// Connect external accounts and import CONTACTS — production OAuth (Google People, Microsoft
// Graph). The authorization-code exchange happens server-side; the refresh token is sealed
// with the region KEK and stored in the connection row (never in plaintext, never sent to the
// browser). Gated on operator-supplied OAuth app credentials: unconfigured providers report
// configured:false and the UI shows a connect-your-keys state — no fake imports.

import { BadRequestException, Body, Controller, Delete, Get, Inject, Param, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { and, eq, isNull } from 'drizzle-orm';
import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { EncryptionService } from '../crypto/encryption.service';
import { CircleAccess } from '../access/circle-access';
import { ContactsService } from '../contacts/contacts.service';
import { APP_CONFIG } from '../core.tokens';
import type { AppConfig } from '../config';
import type { Principal } from '../auth/auth.service';
import { verifySession, parseSessionPayload } from '../auth/session';
import { SettingsService } from '../settings/settings.service';
import * as s from '../db/schema';
import {
  PROVIDER_IDS, isProviderId, providerDef, buildAuthUrl, signState, verifyState,
  exchangeCode, refreshAccess, fetchContacts, fetchMail, fetchAccount, fetchMessage, fetchAttachment,
  sendMessage, replyForward, deleteMessage, isMailFolder, listFolders, fetchMailFolderId, scopeCanSend,
  type ProviderId, type TokenSet, type Creds, type ImportedContact, type MailMessage, type ReplyMode,
} from './oauth.providers';
import { testImap, fetchMailImap, defaultImapHost, type ImapCreds } from './imap.providers';

const COOKIE = 'anv_session';

@Controller('connect')
export class ConnectController {
  constructor(
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    private readonly settings: SettingsService,
    private readonly access: CircleAccess,
    private readonly contacts: ContactsService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  // OAuth credentials + bases come from the caller's COUNTRY FABRIC configuration (a
  // google_oauth / microsoft_oauth data source added in Platform Admin). Per-fabric, never env.
  private kindFor(id: ProviderId): string { return id === 'google' ? 'google_oauth' : 'microsoft_oauth'; }
  private async credsFor(id: ProviderId, region: RegionCode): Promise<Creds | null> {
    const kind = this.kindFor(id);
    const clientId = await this.settings.resolveByKind(region, kind, 'client_id');
    const clientSecret = await this.settings.resolveByKind(region, kind, 'client_secret');
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }
  private async redirectBase(id: ProviderId, region: RegionCode): Promise<string> {
    return (await this.settings.resolveByKind(region, this.kindFor(id), 'redirect_base')) ?? 'https://api.anvaya.one';
  }
  private async appBase(id: ProviderId, region: RegionCode): Promise<string> {
    return ((await this.settings.resolveByKind(region, this.kindFor(id), 'app_base')) ?? 'https://anvaya.one').replace(/\/$/, '');
  }
  private aad(provider: ProviderId | 'imap', circleId: string): string {
    return `connect:${provider}:${circleId}`;
  }
  // Resolve the circle to read/write connections under. Prefer the active session circle; if the
  // session didn't carry one, fall back to the user's account circle (the SAME fallback the OAuth
  // callback uses), so reads land where writes did. Returns null only if the user has no account.
  private async resolveCircle(p: Principal): Promise<string | null> {
    if (p.circleId) return p.circleId;
    const acct = (await this.router.common().select().from(s.userAccounts).where(and(eq(s.userAccounts.userId, p.userId), eq(s.userAccounts.isDefault, true))))[0]
      ?? (await this.router.common().select().from(s.userAccounts).where(eq(s.userAccounts.userId, p.userId)))[0];
    return acct?.circleId ?? null;
  }
  private async circleOf(p: Principal): Promise<string> {
    const c = await this.resolveCircle(p);
    if (!c) throw new BadRequestException('No active account selected');
    return c;
  }

  // Supported providers, whether each is configured (operator creds present) and connected.
  @Get('providers')
  @UseGuards(AuthGuard)
  async providers(@CurrentUser() p: Principal) {
    const circleId = await this.resolveCircle(p);
    const rows = circleId
      ? await this.router.db(p.region).select().from(s.connections).where(eq(s.connections.circleId, circleId))
      : [];
    return Promise.all(PROVIDER_IDS.map(async (id) => ({
      id,
      label: providerDef(id).label,
      configured: (await this.credsFor(id, p.region)) !== null,
      connected: rows.some((r) => r.providerId === id && r.status === 'active'),
    })));
  }

  // Begin the OAuth flow: returns the provider's consent URL (browser navigates to it).
  @Get(':provider/start')
  @UseGuards(AuthGuard)
  async start(@CurrentUser() p: Principal, @Param('provider') provider: string) {
    if (!isProviderId(provider)) throw new BadRequestException('Unknown provider');
    const creds = await this.credsFor(provider, p.region);
    if (!creds) {
      throw new BadRequestException(`${providerDef(provider).label} is not configured for ${p.region}. Add it as a data source in Platform Admin → Configuration.`);
    }
    const url = buildAuthUrl(provider, signState(provider, p.userId, this.cfg.sessionSecret), creds, await this.redirectBase(provider, p.region));
    return { url };
  }

  // OAuth redirect target: verify state, exchange the code, seal + store the token, then send
  // the user back to the app. Uses the session cookie directly (third-party redirect).
  @Get(':provider/callback')
  async callback(
    @Req() req: { cookies?: Record<string, string> },
    @Res() res: Response,
    @Param('provider') provider: string,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') oauthError?: string,
    @Query('error_description') oauthErrorDesc?: string,
  ) {
    const fallback = (status: string) => res.redirect(`https://anvaya.one/app/connections?connect=${status}`);
    if (!isProviderId(provider)) return fallback('error');
    // The provider can redirect back with an error (denied consent, bad scope, etc.) instead of a
    // code — surface it instead of a bare "no code", so the real reason is visible.
    if (oauthError) return fallback(`error:provider:${encodeURIComponent(oauthError)}:${encodeURIComponent((oauthErrorDesc ?? '').slice(0, 200))}`);
    // verifySession returns the FULL payload (userId:region:circleId); parse out the bare userId
    // so it matches the id the state was signed with at /start (signed via the parsed Principal).
    const parts = parseSessionPayload(verifySession(req.cookies?.[COOKIE], this.cfg.sessionSecret));
    if (!parts) throw new UnauthorizedException();
    const userId = parts.userId;
    if (!code) return fallback('error:nocode');
    if (!verifyState(state, provider, userId, this.cfg.sessionSecret)) return fallback('error:state');

    // Store the connection under the ACTIVE account from the session (region:circleId) — the SAME
    // place the Inbox reads from (p.region/p.circleId). Using the default account here instead
    // caused connections to land in a different circle/region than the reader, so the Inbox showed
    // "not connected". Fall back to the default account only for a legacy 2-part session cookie.
    const user = (await this.router.common().select().from(s.users).where(eq(s.users.id, userId)))[0];
    if (!user) return fallback('error:account');
    let region = parts.region as RegionCode;
    let circleId = parts.circleId ?? '';
    if (!circleId) {
      const acct = (await this.router.common().select().from(s.userAccounts).where(and(eq(s.userAccounts.userId, userId), eq(s.userAccounts.isDefault, true))))[0]
        ?? (await this.router.common().select().from(s.userAccounts).where(eq(s.userAccounts.userId, userId)))[0];
      if (!acct) return fallback('error:account');
      region = acct.region as RegionCode;
      circleId = acct.circleId;
    }

    const appBase = await this.appBase(provider, region);
    const go = (status: string) => res.redirect(`${appBase}/app/connections?connect=${status}`);

    const creds = await this.credsFor(provider, region);
    if (!creds) return go(`error:nocreds:${region}`);
    const ex = await exchangeCode(provider, code, creds, await this.redirectBase(provider, region));
    if (!ex.tokens) return go(`error:exchange:${encodeURIComponent(ex.error ?? 'unknown')}`);

    // Identify WHICH account this is, so a circle can connect several accounts of one provider.
    try {
      const acct2 = await fetchAccount(provider, ex.tokens.accessToken);
      await this.persistToken(provider, region, circleId, userId, ex.tokens, acct2?.email ?? null);
    } catch (e) {
      return go(`error:store:${encodeURIComponent(e instanceof Error ? e.message : 'persist failed')}`);
    }
    return go(`ok:${provider}`);
  }

  // All connected accounts for the caller's circle (any provider) — one row per account.
  @Get('accounts')
  @UseGuards(AuthGuard)
  async accounts(@CurrentUser() p: Principal) {
    const circleId = await this.resolveCircle(p);
    if (!circleId) return [] as Array<{ id: string; provider: string; account: string | null; kind: string }>;
    const rows = await this.router.db(p.region).select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.status, 'active')));
    return rows.map((r) => ({ id: r.id, provider: r.providerId, account: r.account ?? null, kind: r.kind }));
  }

  // Add an email account via IMAP + an app password (the "username & password" route — e.g. a
  // Gmail App Password, which needs 2-Step Verification on). Verifies the login, then stores the
  // credentials SEALED. Read-only mail; one row per account so several can be added.
  @Post('imap')
  @UseGuards(AuthGuard)
  async addImap(@CurrentUser() p: Principal, @Body() body: { email?: string; password?: string; host?: string; port?: number }) {
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';
    if (!email || !password) throw new BadRequestException('Email and app password are required');
    const def = defaultImapHost(email);
    const creds: ImapCreds = { host: (body.host ?? '').trim() || def.host, port: body.port || def.port, user: email, password };
    const test = await testImap(creds);
    if (!test.ok) throw new BadRequestException(`Could not sign in to ${email}: ${test.error ?? 'check the email and app password'}`);
    const circleId = await this.circleOf(p);
    const region = p.region;
    const db = this.router.db(region);
    const sealed = this.crypto.sealJson(creds, region, this.aad('imap', circleId));
    const handle = `secret://${region}/${circleId}/imap/${email}`;
    const now = Date.now();
    const existing = (await db.select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.providerId, 'imap'), eq(s.connections.account, email))))[0];
    if (existing) {
      await db.update(s.connections).set({ config: { imap: sealed }, credentialsRef: handle, status: 'active', updatedBy: p.userId, updatedAt: now }).where(eq(s.connections.id, existing.id));
    } else {
      await db.insert(s.connections).values({
        id: `conn_${Math.random().toString(36).slice(2, 12)}`,
        circleId, region, providerId: 'imap', account: email, kind: 'imap_email', authKind: 'basic',
        credentialsRef: handle, config: { imap: sealed }, syncMode: 'on_demand', status: 'active',
        createdBy: p.userId, updatedBy: p.userId, createdAt: now, updatedAt: now,
      });
    }
    return { ok: true, account: email };
  }

  // Aggregate recent mail across ALL connected accounts (OAuth providers + IMAP), newest first.
  @Post('mail/all')
  @UseGuards(AuthGuard)
  async mailAll(@CurrentUser() p: Principal, @Body() body?: { folder?: string; connId?: string; folderId?: string }) {
    const folder = body?.folder && isMailFolder(body.folder) ? body.folder : 'inbox';
    const circleId = (await this.resolveCircle(p)) ?? '';
    const db = this.router.db(p.region);
    const rows = circleId
      ? await db.select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.status, 'active')))
      : [];
    // Custom folder = a single account's user-created folder (account-specific, so not merged):
    // fetch ONLY that connection's folder by its provider folder/label id.
    if (body?.connId && body?.folderId) {
      const row = rows.find((r) => r.id === body.connId);
      if (!row || !isProviderId(row.providerId)) throw new BadRequestException('Account not connected');
      const token = await this.tokenForRow(row.providerId, p, row);
      if (!token) throw new BadRequestException('Sign-in for this account has expired — reconnect it under Email config.');
      const { messages, error } = await fetchMailFolderId(row.providerId, token, body.folderId);
      const tag = { connId: row.id, provider: row.providerId, ...(row.account ? { account: row.account } : {}) };
      const tagged = messages.map((m) => ({ ...m, ...tag }));
      tagged.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
      return { count: tagged.length, messages: tagged, sources: [{ account: row.account ?? null, provider: row.providerId, count: messages.length, ...(error ? { error } : {}) }] };
    }
    const all: Array<MailMessage & { account?: string; connId?: string; provider?: string }> = [];
    // Per-account outcome so the UI can explain an empty inbox (bad token / scope / network)
    // instead of silently showing nothing.
    const sources: Array<{ account: string | null; provider: string; count: number; error?: string }> = [];
    for (const row of rows) {
      // Tag every message with its connection id + provider so the reading pane routes the open
      // request back to THIS exact account (not rows[0]) — see oauthRowFor.
      const tag = { connId: row.id, provider: row.providerId, ...(row.account ? { account: row.account } : {}) };
      const acct = row.account ?? null;
      if (row.providerId === 'imap') {
        // IMAP currently reads the inbox only; other folders are an OAuth-provider feature for now.
        if (folder !== 'inbox') { continue; }
        const stored = (row.config as { imap?: EnvelopeEnvelope } | null)?.imap;
        if (!stored) { sources.push({ account: acct, provider: 'imap', count: 0, error: 'no stored credentials' }); continue; }
        try {
          const creds = this.crypto.openJson<ImapCreds>(stored, this.aad('imap', circleId));
          const msgs = await fetchMailImap(creds);
          for (const m of msgs) all.push({ ...m, ...tag });
          sources.push({ account: acct, provider: 'imap', count: msgs.length });
        } catch (e) { sources.push({ account: acct, provider: 'imap', count: 0, error: e instanceof Error ? e.message : 'IMAP read failed' }); }
      } else if (isProviderId(row.providerId)) {
        const token = await this.tokenForRow(row.providerId, p, row);
        if (!token) { sources.push({ account: acct, provider: row.providerId, count: 0, error: 'token unavailable (expired — reconnect)' }); continue; }
        const { messages, error } = await fetchMail(row.providerId, token, 25, folder);
        for (const m of messages) all.push({ ...m, ...tag });
        sources.push({ account: acct, provider: row.providerId, count: messages.length, ...(error ? { error } : {}) });
      }
    }
    all.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
    // Diagnostic: where the reader looks (region/circle) vs where connections actually live, so a
    // "not connected" inbox can reveal a circle/region mismatch instead of looking empty.
    const allActive = await db.select().from(s.connections).where(eq(s.connections.status, 'active'));
    const debug = {
      region: p.region,
      circleId,
      rowsForCircle: rows.length,
      rowsInRegion: allActive.length,
      circlesInRegion: [...new Set(allActive.map((r) => r.circleId))],
    };
    return { count: all.length, messages: all, sources, debug };
  }

  // The CUSTOM (user-created) folders per connected OAuth account, so the UI can offer them in the
  // folder selector alongside the well-known ones. Account-specific (a folder lives in one mailbox).
  @Post('folders')
  @UseGuards(AuthGuard)
  async folders(@CurrentUser() p: Principal) {
    const circleId = (await this.resolveCircle(p)) ?? '';
    if (!circleId) return { accounts: [] };
    const rows = await this.router.db(p.region).select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.status, 'active')));
    const accounts = await Promise.all(rows.filter((r) => isProviderId(r.providerId)).map(async (row) => {
      const token = await this.tokenForRow(row.providerId as ProviderId, p, row);
      const folders = token ? await listFolders(row.providerId as ProviderId, token) : [];
      return { connId: row.id, account: row.account ?? null, provider: row.providerId, folders };
    }));
    return { accounts };
  }

  // Per-mailbox connection status (+ notifications) for the Email config page: is the sign-in
  // healthy, and can it SEND (the scope check), so the UI can flag accounts that need reconnecting.
  @Post('accounts/health')
  @UseGuards(AuthGuard)
  async health(@CurrentUser() p: Principal) {
    const circleId = await this.circleOf(p);
    const rows = circleId
      ? await this.router.db(p.region).select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.status, 'active')))
      : [];
    const accounts = rows.map((row) => {
      if (row.providerId === 'imap') {
        const has = !!(row.config as { imap?: unknown } | null)?.imap;
        return { id: row.id, account: row.account ?? null, provider: 'imap', status: has ? 'read_only' : 'error', canSend: false, note: has ? 'Read-only (IMAP) — receive only.' : 'No stored credentials — re-add this inbox.' };
      }
      if (!isProviderId(row.providerId)) return { id: row.id, account: row.account ?? null, provider: row.providerId, status: 'error', canSend: false, note: 'Unknown provider.' };
      const stored = (row.config as { token?: EnvelopeEnvelope } | null)?.token;
      if (!stored) return { id: row.id, account: row.account ?? null, provider: row.providerId, status: 'error', canSend: false, note: 'No saved sign-in — reconnect this account.' };
      let tokens: TokenSet | null = null;
      try { tokens = this.crypto.openJson<TokenSet>(stored, this.aad(row.providerId, circleId)); } catch { /* unreadable */ }
      if (!tokens) return { id: row.id, account: row.account ?? null, provider: row.providerId, status: 'error', canSend: false, note: 'Sign-in unreadable — reconnect this account.' };
      const expired = tokens.expiresAt < Date.now() && !tokens.refreshToken;
      const canSend = scopeCanSend(row.providerId, tokens.scope);
      const status = expired ? 'expired' : canSend ? 'connected' : 'read_only';
      const note = expired ? 'Sign-in expired — reconnect to restore access.'
        : canSend ? 'Connected · reading and sending enabled.'
          : 'Connected for reading. Reconnect to enable sending (reply / forward / compose).';
      return { id: row.id, account: row.account ?? null, provider: row.providerId, status, canSend, note };
    });
    const needReconnect = accounts.filter((a) => a.status === 'expired' || (a.status === 'read_only' && a.provider !== 'imap')).length;
    return { accounts, needReconnect };
  }

  // Find the active OAuth connection row for a specific account (or the first OAuth row).
  // Resolve WHICH connected account a reading-pane request belongs to. The list tags every message
  // with its connection id (connId), so we match that EXACTLY first — this is the only reliable key
  // when several accounts (Gmail + Outlook) are merged in "All inboxes". Matching by id avoids the
  // old bug where a null/blank account fell back to rows[0] and a Gmail message was queried against
  // the Outlook token (404 → "could not load"). connId/account → that row; otherwise no fallback.
  private async oauthRowFor(p: Principal, account?: string | null, connId?: string | null) {
    const circleId = await this.circleOf(p);
    const rows = (await this.router.db(p.region).select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.status, 'active'))))
      .filter((r) => isProviderId(r.providerId));
    if (connId) return rows.find((r) => r.id === connId) ?? null;
    if (account) return rows.find((r) => r.account === account) ?? null;
    return rows.length === 1 ? rows[0]! : null;
  }

  // Full message (body + attachment list) for the reading pane. Read-only.
  @Post('message')
  @UseGuards(AuthGuard)
  async message(@CurrentUser() p: Principal, @Body() body: { account?: string; id?: string; connId?: string }) {
    if (!body?.id) throw new BadRequestException('Message id required');
    const row = await this.oauthRowFor(p, body.account, body.connId);
    if (!row || !isProviderId(row.providerId)) throw new BadRequestException('That account is no longer connected — reconnect it under Email config.');
    const token = await this.tokenForRow(row.providerId, p, row);
    if (!token) throw new BadRequestException('Sign-in for this account has expired — reconnect it under Email config.');
    const { detail, error } = await fetchMessage(row.providerId, token, body.id);
    if (!detail) throw new BadRequestException(error ? `Couldn’t open this message — ${error}.` : 'Could not load the message.');
    return { ...detail, account: row.account ?? null, provider: row.providerId, connId: row.id };
  }

  // Download one attachment's bytes (base64) — the browser builds the file. Read-only.
  @Post('attachment')
  @UseGuards(AuthGuard)
  async attachment(@CurrentUser() p: Principal, @Body() body: { account?: string; id?: string; attachmentId?: string; connId?: string }) {
    if (!body?.id || !body?.attachmentId) throw new BadRequestException('Message id and attachment id required');
    const row = await this.oauthRowFor(p, body.account, body.connId);
    if (!row || !isProviderId(row.providerId)) throw new BadRequestException('Account not connected');
    const token = await this.tokenForRow(row.providerId, p, row);
    if (!token) throw new BadRequestException('Token unavailable — reconnect the account');
    const att = await fetchAttachment(row.providerId, token, body.id, body.attachmentId);
    if (!att) throw new BadRequestException('Could not download the attachment');
    return att;
  }

  // --- Write actions (need send/modify scope; account must have re-consented) ------------------
  // Resolve the row+token for a write, choosing which account SENDS. For compose the user picks the
  // sending account (connId); for reply/forward/delete it's the account the message belongs to.
  private async writeRow(p: Principal, account?: string | null, connId?: string | null) {
    const row = await this.oauthRowFor(p, account, connId);
    if (!row || !isProviderId(row.providerId)) throw new BadRequestException('Pick a connected account to send from.');
    const token = await this.tokenForRow(row.providerId, p, row);
    if (!token) throw new BadRequestException('Sign-in for this account has expired — reconnect it under Email config.');
    return { row, token, provider: row.providerId };
  }

  /** Compose & send a new message from a chosen account. */
  @Post('send')
  @UseGuards(AuthGuard)
  async send(@CurrentUser() p: Principal, @Body() body: { account?: string; connId?: string; to?: string; cc?: string; bcc?: string; subject?: string; html?: string }) {
    if (!body?.to?.trim()) throw new BadRequestException('Add at least one recipient.');
    const { token, provider } = await this.writeRow(p, body.account, body.connId);
    try {
      await sendMessage(provider, token, { to: body.to.trim(), cc: body.cc?.trim(), bcc: body.bcc?.trim(), subject: (body.subject ?? '').trim(), html: body.html ?? '' });
      return { ok: true };
    } catch (e) { throw new BadRequestException(e instanceof Error ? e.message : 'Could not send the message.'); }
  }

  /** Reply / reply-all / forward an existing message. */
  @Post('reply')
  @UseGuards(AuthGuard)
  async reply(@CurrentUser() p: Principal, @Body() body: { account?: string; connId?: string; id?: string; mode?: ReplyMode; html?: string; to?: string; cc?: string; bcc?: string }) {
    if (!body?.id) throw new BadRequestException('Message id required');
    const mode: ReplyMode = body.mode === 'reply_all' ? 'reply_all' : body.mode === 'forward' ? 'forward' : 'reply';
    // Only forward the recipient fields the client actually sent, so the server keeps its sensible
    // defaults (reply→sender, reply-all→everyone) for any field the user didn't touch.
    const recips: { to?: string; cc?: string; bcc?: string } = {};
    if (body.to !== undefined) recips.to = body.to.trim();
    if (body.cc !== undefined) recips.cc = body.cc.trim();
    if (body.bcc !== undefined) recips.bcc = body.bcc.trim();
    if (mode === 'forward' && !recips.to) throw new BadRequestException('Add who to forward to.');
    const { token, provider } = await this.writeRow(p, body.account, body.connId);
    try {
      await replyForward(provider, token, body.id, mode, body.html ?? '', Object.keys(recips).length ? recips : undefined);
      return { ok: true };
    } catch (e) { throw new BadRequestException(e instanceof Error ? e.message : 'Could not send.'); }
  }

  /** Delete (move to the provider's Trash / Deleted Items). */
  @Post('delete')
  @UseGuards(AuthGuard)
  async deleteMail(@CurrentUser() p: Principal, @Body() body: { account?: string; connId?: string; id?: string }) {
    if (!body?.id) throw new BadRequestException('Message id required');
    const { token, provider } = await this.writeRow(p, body.account, body.connId);
    try {
      await deleteMessage(provider, token, body.id);
      return { ok: true };
    } catch (e) { throw new BadRequestException(e instanceof Error ? e.message : 'Could not delete.'); }
  }

  /** Disconnect/remove a connected account (the row + its sealed token are disabled). The mailbox
   *  itself is untouched; the user can reconnect later. Scoped to the caller's circle. */
  @Delete('account/:id')
  @UseGuards(AuthGuard)
  async disconnect(@CurrentUser() p: Principal, @Param('id') id: string) {
    const circleId = await this.circleOf(p);
    const db = this.router.db(p.region);
    const row = (await db.select().from(s.connections).where(and(eq(s.connections.id, id), eq(s.connections.circleId, circleId))))[0];
    if (!row) throw new BadRequestException('Account not found');
    await db.update(s.connections).set({ status: 'disabled', updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.connections.id, id));
    return { ok: true };
  }

  // Import contacts from ALL connected accounts of a provider, merged. Refreshes tokens as needed.
  @Post(':provider/import-contacts')
  @UseGuards(AuthGuard)
  async importContacts(@CurrentUser() p: Principal, @Param('provider') provider: string) {
    if (!isProviderId(provider)) throw new BadRequestException('Unknown provider');
    const rows = await this.connectionsFor(provider, p);
    if (!rows.length) throw new BadRequestException('Account not connected');
    // SYNC: pull each connected account, persist into the address book (deduped to ONE golden Person
    // each — re-syncs grow the record, never duplicate), tag the SOURCE ACCOUNT each contact came
    // from, and stamp last-synced on that connection. Capped per run to stay within the timeout.
    const CAP = 600;
    const circleId = await this.access.callerCircle(p);
    const me = await this.access.callerPersonId(p);
    const db = this.router.db(p.region);
    let fetchedTotal = 0, added = 0, linked = 0, remaining = 0;
    for (const row of rows) {
      const token = await this.tokenForRow(provider, p, row);
      if (!token) continue;
      const fetched = (await fetchContacts(provider, token)).filter((c) => (c.emails?.length || c.phones?.length || c.name));
      fetchedTotal += fetched.length;
      remaining += Math.max(0, fetched.length - CAP);
      for (const c of fetched.slice(0, CAP)) {
        try {
          const personId = await this.contacts.resolvePerson(circleId, p, { name: c.name, emails: c.emails, phones: c.phones });
          const r = await this.contacts.addEdge(circleId, p, me, 'person', personId, { source: 'imported', sourceAccount: row.account ?? null });
          if (r.deduped) linked++; else added++;
        } catch { /* skip a bad row, keep syncing */ }
      }
      await db.update(s.connections).set({ lastSyncedAt: Date.now(), lastSyncStatus: 'succeeded', updatedBy: p.userId, updatedAt: Date.now() }).where(eq(s.connections.id, row.id));
    }
    return { provider, fetched: fetchedTotal, added, linked, remaining, count: added + linked };
  }

  // Read recent mail (metadata + snippet only) from ALL connected accounts of a provider, merged
  // and tagged with the account. Read-only; nothing is stored — the client renders/scans live.
  @Post(':provider/mail')
  @UseGuards(AuthGuard)
  async importMail(@CurrentUser() p: Principal, @Param('provider') provider: string) {
    if (!isProviderId(provider)) throw new BadRequestException('Unknown provider');
    const rows = await this.connectionsFor(provider, p);
    if (!rows.length) throw new BadRequestException('Account not connected');
    const all: Array<MailMessage & { account?: string; connId?: string; provider?: string }> = [];
    for (const row of rows) {
      const token = await this.tokenForRow(provider, p, row);
      if (token) {
        const { messages } = await fetchMail(provider, token);
        for (const m of messages) all.push({ ...m, connId: row.id, provider: row.providerId, ...(row.account ? { account: row.account } : {}) });
      }
    }
    return { provider, count: all.length, messages: all };
  }

  private async connectionsFor(provider: ProviderId, p: Principal) {
    const circleId = await this.circleOf(p);
    return this.router.db(p.region).select().from(s.connections)
      .where(and(eq(s.connections.circleId, circleId), eq(s.connections.providerId, provider), eq(s.connections.status, 'active')));
  }

  // Decrypt + refresh a single connection row's token; returns its access token (or null).
  private async tokenForRow(provider: ProviderId, p: Principal, row: typeof s.connections.$inferSelect): Promise<string | null> {
    const circleId = await this.circleOf(p);
    const stored = (row.config as { token?: EnvelopeEnvelope } | null)?.token;
    if (!stored) return null;
    let tokens = this.crypto.openJson<TokenSet>(stored, this.aad(provider, circleId));
    if (tokens.expiresAt < Date.now() + 30_000) {
      // Access token expired/expiring — must refresh. If refresh isn't possible, return null so
      // the caller reports "reconnect" rather than calling the API with a dead token (401).
      const creds = tokens.refreshToken ? await this.credsFor(provider, p.region) : null;
      const refreshed = creds && tokens.refreshToken ? await refreshAccess(provider, tokens.refreshToken, creds) : null;
      if (!refreshed) return null;
      tokens = { ...refreshed, refreshToken: refreshed.refreshToken ?? tokens.refreshToken, scope: refreshed.scope ?? tokens.scope };
      await this.persistToken(provider, p.region, circleId, p.userId, tokens, row.account ?? null, row.id);
    }
    return tokens.accessToken;
  }

  // Upsert the sealed token for an account: by row id (refresh) or by (circle, provider, account)
  // so each connected account is its own row — enabling multiple accounts of the same provider.
  private async persistToken(provider: ProviderId, region: RegionCode, circleId: string, userId: string, tokens: TokenSet, account: string | null, existingId?: string) {
    const db = this.router.db(region);
    const sealed = this.crypto.sealJson(tokens, region, this.aad(provider, circleId));
    const now = Date.now();
    const existing = existingId
      ? (await db.select().from(s.connections).where(eq(s.connections.id, existingId)))[0]
      : (await db.select().from(s.connections).where(and(
          eq(s.connections.circleId, circleId), eq(s.connections.providerId, provider),
          account ? eq(s.connections.account, account) : isNull(s.connections.account),
        )))[0];
    const handle = `secret://${region}/${circleId}/${provider}${account ? `/${account}` : ''}`;
    if (existing) {
      await db.update(s.connections).set({ account, credentialsRef: handle, config: { token: sealed }, status: 'active', updatedBy: userId, updatedAt: now }).where(eq(s.connections.id, existing.id));
    } else {
      await db.insert(s.connections).values({
        id: `conn_${Math.random().toString(36).slice(2, 12)}`,
        circleId, region, providerId: provider, account, kind: provider === 'google' ? 'gmail' : 'outlook_mail', authKind: 'oauth2',
        credentialsRef: handle, config: { token: sealed }, syncMode: 'on_demand', status: 'active',
        createdBy: userId, updatedBy: userId, createdAt: now, updatedAt: now,
      });
    }
  }
}
