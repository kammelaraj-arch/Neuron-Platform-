// IMAP mailbox access — the "username + app password" alternative to OAuth (e.g. a Gmail App
// Password, which requires 2-Step Verification on the account). Read-only: we fetch recent message
// envelopes (from / subject / date / unread). Credentials are sealed at rest by the caller and
// passed in here; this module never persists anything. Uses imapflow over TLS.

import { ImapFlow } from 'imapflow';
import type { MailMessage } from './oauth.providers';

export interface ImapCreds { host: string; port: number; user: string; password: string }

// Sensible default host/port for common providers, keyed off the email domain.
export function defaultImapHost(email: string): { host: string; port: number } {
  const domain = (email.split('@')[1] ?? '').toLowerCase();
  if (/gmail\.com|googlemail\.com/.test(domain)) return { host: 'imap.gmail.com', port: 993 };
  if (/outlook\.|hotmail\.|live\.|office365|microsoft/.test(domain)) return { host: 'outlook.office365.com', port: 993 };
  if (/yahoo\./.test(domain)) return { host: 'imap.mail.yahoo.com', port: 993 };
  if (/icloud\.|me\.com/.test(domain)) return { host: 'imap.mail.me.com', port: 993 };
  return { host: `imap.${domain}`, port: 993 };
}

function client(creds: ImapCreds): ImapFlow {
  return new ImapFlow({ host: creds.host, port: creds.port, secure: true, auth: { user: creds.user, pass: creds.password }, logger: false });
}

/** Verify the credentials can log in (used when adding the account). */
export async function testImap(creds: ImapCreds): Promise<{ ok: boolean; error?: string }> {
  const c = client(creds);
  try { await c.connect(); await c.logout(); return { ok: true }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'connection failed' }; }
}

/** Fetch the most recent `limit` message envelopes from INBOX (read-only). */
export async function fetchMailImap(creds: ImapCreds, limit = 25): Promise<MailMessage[]> {
  const c = client(creds);
  try {
    await c.connect();
    const lock = await c.getMailboxLock('INBOX');
    try {
      const total = c.mailbox && typeof c.mailbox === 'object' ? c.mailbox.exists : 0;
      if (!total) return [];
      const from = Math.max(1, total - limit + 1);
      const out: MailMessage[] = [];
      for await (const m of c.fetch(`${from}:*`, { envelope: true, flags: true })) {
        const sender = m.envelope?.from?.[0];
        out.push({
          id: String(m.uid),
          from: [sender?.name, sender?.address].filter(Boolean).join(' ') || sender?.address || '',
          subject: m.envelope?.subject ?? '',
          date: m.envelope?.date ? new Date(m.envelope.date).toISOString() : '',
          snippet: '',
          unread: !(m.flags?.has('\\Seen') ?? false),
        });
      }
      return out.reverse().slice(0, limit);
    } finally {
      lock.release();
    }
  } catch {
    return [];
  } finally {
    try { await c.logout(); } catch { /* ignore */ }
  }
}
