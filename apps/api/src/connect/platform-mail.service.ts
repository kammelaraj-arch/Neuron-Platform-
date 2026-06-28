import { Injectable } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';
import type { OutgoingMail } from './oauth.providers';

// Platform SMTP relay for SYSTEM / transactional mail (password & PIN reset links, invitations)
// — sent from an operator-configured mailbox rather than a family member's connected account, so
// these always deliver even when the circle has no connected email. Configure it in
// Admin → Configuration → MAIN fabric → add an "SMTP email" data source (host, port, username,
// password, from). The password is stored ENCRYPTED in the Common DB like every other secret —
// never in env or code. nodemailer is imported lazily so it never affects API startup or the
// bundle's hot path.
@Injectable()
export class PlatformMailService {
  constructor(private readonly settings: SettingsService) {}

  /** True when an SMTP relay is configured on the MAIN fabric (so callers can prefer it). */
  async configured(): Promise<boolean> {
    return Boolean(await this.settings.resolveByKind('MAIN', 'smtp', 'host'));
  }

  /** Send transactional mail via the platform SMTP relay. Never throws — returns a result. */
  async send(mail: OutgoingMail): Promise<{ sent: boolean; via?: string; error?: string }> {
    const host = await this.settings.resolveByKind('MAIN', 'smtp', 'host');
    if (!host) return { sent: false, error: 'No platform SMTP relay configured' };
    const port = Number(await this.settings.resolveByKind('MAIN', 'smtp', 'port')) || 587;
    const user = await this.settings.resolveByKind('MAIN', 'smtp', 'username');
    const pass = await this.settings.resolveByKind('MAIN', 'smtp', 'password');
    const from = (await this.settings.resolveByKind('MAIN', 'smtp', 'from'))
      || (await this.settings.resolveByKind('MAIN', 'smtp', 'account'))
      || user;
    if (!from) return { sent: false, error: 'SMTP relay is missing a From address' };
    try {
      const { createTransport } = await import('nodemailer');
      const transport = createTransport({
        host,
        port,
        secure: port === 465, // 465 = implicit TLS; 587/25 = STARTTLS (handled automatically)
        auth: user && pass ? { user, pass } : undefined,
      });
      await transport.sendMail({ from, to: mail.to, subject: mail.subject, html: mail.html });
      return { sent: true, via: from };
    } catch (e) {
      return { sent: false, error: e instanceof Error ? e.message : 'SMTP send failed' };
    }
  }
}
