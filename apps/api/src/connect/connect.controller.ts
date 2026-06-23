// Connect external accounts and import CONTACTS — production OAuth (Google People, Microsoft
// Graph). The authorization-code exchange happens server-side; the refresh token is sealed
// with the region KEK and stored in the connection row (never in plaintext, never sent to the
// browser). Gated on operator-supplied OAuth app credentials: unconfigured providers report
// configured:false and the UI shows a connect-your-keys state — no fake imports.

import { BadRequestException, Controller, Get, Inject, Param, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { and, eq } from 'drizzle-orm';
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
  exchangeCode, refreshAccess, fetchContacts, fetchMail, type ProviderId, type TokenSet, type Creds,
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

    await this.persistToken(provider, region, circleId, userId, tokens);
    return go(`ok:${provider}`);
  }

  // Import contacts from a connected account (returns normalized contacts; the client adds
  // them as contact points and saves). Refreshes the access token when needed.
  @Post(':provider/import-contacts')
  @UseGuards(AuthGuard)
  async importContacts(@CurrentUser() p: Principal, @Param('provider') provider: string) {
    if (!isProviderId(provider)) throw new BadRequestException('Unknown provider');
    const circleId = this.circleOf(p);
    const db = this.router.db(p.region);
    const row = (await db.select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.providerId, provider))))[0];
    if (!row || !row.config) throw new BadRequestException('Account not connected');

    const aad = this.aad(provider, circleId);
    const stored = (row.config as { token?: EnvelopeEnvelope }).token;
    if (!stored) throw new BadRequestException('Account not connected');
    let tokens = this.crypto.openJson<TokenSet>(stored, aad);

    if (tokens.expiresAt < Date.now() + 30_000 && tokens.refreshToken) {
      const creds = await this.credsFor(provider, p.region);
      const refreshed = creds ? await refreshAccess(provider, tokens.refreshToken, creds) : null;
      if (refreshed) {
        tokens = { ...refreshed, refreshToken: refreshed.refreshToken ?? tokens.refreshToken };
        await this.persistToken(provider, p.region, circleId, p.userId, tokens);
      }
    }
    const contacts = await fetchContacts(provider, tokens.accessToken);
    return { provider, count: contacts.length, contacts };
  }

  // Read recent mailbox messages (metadata + snippet only) from a connected account. Refreshes the
  // access token when needed. Read-only; nothing is stored — the client renders/scans them live.
  @Post(':provider/mail')
  @UseGuards(AuthGuard)
  async importMail(@CurrentUser() p: Principal, @Param('provider') provider: string) {
    if (!isProviderId(provider)) throw new BadRequestException('Unknown provider');
    const messages = await fetchMail(provider, await this.freshAccessToken(provider, p));
    return { provider, count: messages.length, messages };
  }

  // Decrypt the stored OAuth token for the caller's connection, refreshing it if near expiry.
  private async freshAccessToken(provider: ProviderId, p: Principal): Promise<string> {
    const circleId = this.circleOf(p);
    const db = this.router.db(p.region);
    const row = (await db.select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.providerId, provider))))[0];
    const stored = (row?.config as { token?: EnvelopeEnvelope } | null)?.token;
    if (!row || !stored) throw new BadRequestException('Account not connected');
    let tokens = this.crypto.openJson<TokenSet>(stored, this.aad(provider, circleId));
    if (tokens.expiresAt < Date.now() + 30_000 && tokens.refreshToken) {
      const creds = await this.credsFor(provider, p.region);
      const refreshed = creds ? await refreshAccess(provider, tokens.refreshToken, creds) : null;
      if (refreshed) { tokens = { ...refreshed, refreshToken: refreshed.refreshToken ?? tokens.refreshToken }; await this.persistToken(provider, p.region, circleId, p.userId, tokens); }
    }
    return tokens.accessToken;
  }

  private async persistToken(provider: ProviderId, region: Principal['region'], circleId: string, userId: string, tokens: TokenSet) {
    const db = this.router.db(region);
    const aad = this.aad(provider, circleId);
    const sealed = this.crypto.sealJson(tokens, region, aad);
    const now = Date.now();
    const existing = (await db.select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.providerId, provider))))[0];
    if (existing) {
      await db.update(s.connections).set({
        credentialsRef: `secret://${region}/${circleId}/${provider}`,
        config: { token: sealed }, status: 'active', updatedBy: userId, updatedAt: now,
      }).where(eq(s.connections.id, existing.id));
    } else {
      await db.insert(s.connections).values({
        id: `conn_${Math.random().toString(36).slice(2, 12)}`,
        circleId, region, providerId: provider, kind: provider === 'google' ? 'gmail' : 'outlook_mail', authKind: 'oauth2',
        credentialsRef: `secret://${region}/${circleId}/${provider}`,
        config: { token: sealed }, syncMode: 'on_demand', status: 'active',
        createdBy: userId, updatedBy: userId, createdAt: now, updatedAt: now,
      });
    }
  }
}
