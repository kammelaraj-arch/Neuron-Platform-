// Connect external accounts and import CONTACTS — production OAuth (Google People, Microsoft
// Graph). The authorization-code exchange happens server-side; the refresh token is sealed
// with the region KEK and stored in the connection row (never in plaintext, never sent to the
// browser). Gated on operator-supplied OAuth app credentials: unconfigured providers report
// configured:false and the UI shows a connect-your-keys state — no fake imports.

import { BadRequestException, Controller, Get, Inject, Param, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { and, eq, isNull } from 'drizzle-orm';
import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { EncryptionService } from '../crypto/encryption.service';
import { APP_CONFIG } from '../core.tokens';
import type { AppConfig } from '../config';
import type { Principal } from '../auth/auth.service';
import { verifySession } from '../auth/session';
import { SettingsService } from '../settings/settings.service';
import * as s from '../db/schema';
import {
  PROVIDER_IDS, isProviderId, providerDef, buildAuthUrl, signState, verifyState,
  exchangeCode, refreshAccess, fetchContacts, fetchMail, fetchAccount,
  type ProviderId, type TokenSet, type Creds, type ImportedContact, type MailMessage,
} from './oauth.providers';

const COOKIE = 'anv_session';

@Controller('connect')
export class ConnectController {
  constructor(
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    private readonly settings: SettingsService,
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
  private aad(provider: ProviderId, circleId: string): string {
    return `connect:${provider}:${circleId}`;
  }
  private circleOf(p: Principal): string {
    if (!p.circleId) throw new BadRequestException('No active account selected');
    return p.circleId;
  }

  // Supported providers, whether each is configured (operator creds present) and connected.
  @Get('providers')
  @UseGuards(AuthGuard)
  async providers(@CurrentUser() p: Principal) {
    const circleId = p.circleId;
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
  ) {
    const fallback = (status: string) => res.redirect(`https://anvaya.one/app/connections?connect=${status}`);
    if (!isProviderId(provider)) return fallback('error');
    const userId = verifySession(req.cookies?.[COOKIE], this.cfg.sessionSecret);
    if (!userId) throw new UnauthorizedException();
    if (!code || !verifyState(state, provider, userId, this.cfg.sessionSecret)) return fallback('error');

    // Resolve the user's active account (region + circle) from the Common identity store.
    const user = (await this.router.common().select().from(s.users).where(eq(s.users.id, userId)))[0];
    const acct = (await this.router.common().select().from(s.userAccounts).where(and(eq(s.userAccounts.userId, userId), eq(s.userAccounts.isDefault, true))))[0]
      ?? (await this.router.common().select().from(s.userAccounts).where(eq(s.userAccounts.userId, userId)))[0];
    if (!user || !acct) return fallback('error');
    const region = acct.region as RegionCode;
    const circleId = acct.circleId;

    const appBase = await this.appBase(provider, region);
    const go = (status: string) => res.redirect(`${appBase}/app/connections?connect=${status}`);

    const creds = await this.credsFor(provider, region);
    if (!creds) return go('error');
    const tokens = await exchangeCode(provider, code, creds, await this.redirectBase(provider, region));
    if (!tokens) return go('error');

    // Identify WHICH account this is, so a circle can connect several accounts of one provider.
    const acct2 = await fetchAccount(provider, tokens.accessToken);
    await this.persistToken(provider, region, circleId, userId, tokens, acct2?.email ?? null);
    return go(`ok:${provider}`);
  }

  // All connected accounts for the caller's circle (any provider) — one row per account.
  @Get('accounts')
  @UseGuards(AuthGuard)
  async accounts(@CurrentUser() p: Principal) {
    const circleId = p.circleId;
    if (!circleId) return [] as Array<{ id: string; provider: string; account: string | null; kind: string }>;
    const rows = await this.router.db(p.region).select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.status, 'active')));
    return rows.map((r) => ({ id: r.id, provider: r.providerId, account: r.account ?? null, kind: r.kind }));
  }

  // Import contacts from ALL connected accounts of a provider, merged. Refreshes tokens as needed.
  @Post(':provider/import-contacts')
  @UseGuards(AuthGuard)
  async importContacts(@CurrentUser() p: Principal, @Param('provider') provider: string) {
    if (!isProviderId(provider)) throw new BadRequestException('Unknown provider');
    const rows = await this.connectionsFor(provider, p);
    if (!rows.length) throw new BadRequestException('Account not connected');
    const all: ImportedContact[] = [];
    for (const row of rows) {
      const token = await this.tokenForRow(provider, p, row);
      if (token) all.push(...await fetchContacts(provider, token));
    }
    return { provider, count: all.length, contacts: all };
  }

  // Read recent mail (metadata + snippet only) from ALL connected accounts of a provider, merged
  // and tagged with the account. Read-only; nothing is stored — the client renders/scans live.
  @Post(':provider/mail')
  @UseGuards(AuthGuard)
  async importMail(@CurrentUser() p: Principal, @Param('provider') provider: string) {
    if (!isProviderId(provider)) throw new BadRequestException('Unknown provider');
    const rows = await this.connectionsFor(provider, p);
    if (!rows.length) throw new BadRequestException('Account not connected');
    const all: Array<MailMessage & { account?: string }> = [];
    for (const row of rows) {
      const token = await this.tokenForRow(provider, p, row);
      if (token) for (const m of await fetchMail(provider, token)) all.push({ ...m, ...(row.account ? { account: row.account } : {}) });
    }
    return { provider, count: all.length, messages: all };
  }

  private async connectionsFor(provider: ProviderId, p: Principal) {
    const circleId = this.circleOf(p);
    return this.router.db(p.region).select().from(s.connections)
      .where(and(eq(s.connections.circleId, circleId), eq(s.connections.providerId, provider), eq(s.connections.status, 'active')));
  }

  // Decrypt + refresh a single connection row's token; returns its access token (or null).
  private async tokenForRow(provider: ProviderId, p: Principal, row: typeof s.connections.$inferSelect): Promise<string | null> {
    const circleId = this.circleOf(p);
    const stored = (row.config as { token?: EnvelopeEnvelope } | null)?.token;
    if (!stored) return null;
    let tokens = this.crypto.openJson<TokenSet>(stored, this.aad(provider, circleId));
    if (tokens.expiresAt < Date.now() + 30_000 && tokens.refreshToken) {
      const creds = await this.credsFor(provider, p.region);
      const refreshed = creds ? await refreshAccess(provider, tokens.refreshToken, creds) : null;
      if (refreshed) {
        tokens = { ...refreshed, refreshToken: refreshed.refreshToken ?? tokens.refreshToken };
        await this.persistToken(provider, p.region, circleId, p.userId, tokens, row.account ?? null, row.id);
      }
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
