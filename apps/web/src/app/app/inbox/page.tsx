'use client';

// Inbox — recent messages from the family's connected email accounts (Gmail / Outlook), newest
// first, with likely bills/renewals flagged. Read-only and live (fetched from the provider via the
// connect API); no business data is invented — until an account is connected it shows an honest
// connect state.

import { MailStream } from '@/components/family/MailStream';

export default function InboxPage() {
  return (
    <div>
      <h1 className="fam-h1">Inbox</h1>
      <p className="fam-lead">Recent mail from your connected accounts — bills, statements and renewals in one place. We only read message headers and a short preview, never store the full email.</p>
      <section className="anv-card" style={{ padding: 18, marginTop: 12 }}>
        <MailStream />
      </section>
    </div>
  );
}
