import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { EnvelopeEnvelope, RegionCode } from '@anvaya/contracts';
import { RegionRouter } from '../db/region-router';
import { EncryptionService } from '../crypto/encryption.service';
import { SettingsService } from '../settings/settings.service';
import { refreshAccess, sendMessage, type Creds, type OutgoingMail, type ProviderId, type TokenSet } from './oauth.providers';
import * as s from '../db/schema';

// Reusable "send an email from the circle's connected account" capability. Encapsulates the OAuth
// token decrypt + refresh + persist (the same scheme ConnectController uses) so other modules
// (e.g. family invitations) can send mail through a member's connected Microsoft/Google account.
@Injectable()
export class MailSenderService {
  constructor(
    private readonly router: RegionRouter,
    private readonly crypto: EncryptionService,
    private readonly settings: SettingsService,
  ) {}

  private aad(provider: ProviderId, circleId: string): string { return `connect:${provider}:${circleId}`; }
  private kindFor(id: ProviderId): string { return id === 'google' ? 'google_oauth' : 'microsoft_oauth'; }

  private async creds(id: ProviderId, region: RegionCode): Promise<Creds | null> {
    const kind = this.kindFor(id);
    const clientId = await this.settings.resolveByKind(region, kind, 'client_id');
    const clientSecret = await this.settings.resolveByKind(region, kind, 'client_secret');
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }

  /** Decrypt the row's token; refresh + persist if expiring. Null when not sendable (reconnect). */
  private async tokenFor(row: typeof s.connections.$inferSelect, region: RegionCode, circleId: string, userId: string): Promise<string | null> {
    const provider = row.providerId as ProviderId;
    const stored = (row.config as { token?: EnvelopeEnvelope } | null)?.token;
    if (!stored) return null;
    let tokens = this.crypto.openJson<TokenSet>(stored, this.aad(provider, circleId));
    if (tokens.expiresAt < Date.now() + 30_000) {
      const creds = tokens.refreshToken ? await this.creds(provider, region) : null;
      const refreshed = creds && tokens.refreshToken ? await refreshAccess(provider, tokens.refreshToken, creds) : null;
      if (!refreshed) return null;
      tokens = { ...refreshed, refreshToken: refreshed.refreshToken ?? tokens.refreshToken, scope: refreshed.scope ?? tokens.scope };
      const sealed = this.crypto.sealJson(tokens, region, this.aad(provider, circleId));
      await this.router.db(region).update(s.connections).set({ config: { token: sealed }, status: 'active', updatedBy: userId, updatedAt: Date.now() }).where(eq(s.connections.id, row.id));
    }
    return tokens.accessToken;
  }

  /** Send `mail` from the circle's connected account (Microsoft preferred, then Google). */
  async sendFromCircle(region: RegionCode, circleId: string, userId: string, mail: OutgoingMail): Promise<{ sent: boolean; via?: string; error?: string }> {
    const db = this.router.db(region);
    const active = await db.select().from(s.connections).where(and(eq(s.connections.circleId, circleId), eq(s.connections.status, 'active')));
    let lastErr: string | undefined;
    for (const provider of ['microsoft', 'google'] as ProviderId[]) {
      const row = active.find((r) => r.providerId === provider);
      if (!row) continue;
      const token = await this.tokenFor(row, region, circleId, userId);
      if (!token) { lastErr = `${provider} sign-in expired — reconnect it under Email config`; continue; }
      try {
        await sendMessage(provider, token, mail);
        return { sent: true, via: row.account ?? provider };
      } catch (e) { lastErr = e instanceof Error ? e.message : 'send failed'; }
    }
    return { sent: false, ...(lastErr ? { error: lastErr } : { error: 'No connected email account that can send' }) };
  }
}
