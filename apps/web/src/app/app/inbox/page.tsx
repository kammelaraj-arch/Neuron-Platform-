'use client';

// Inbox — recent messages from the family's connected email accounts (Gmail / Outlook), newest
// first, with likely bills/renewals flagged. Read-only and live (fetched from the provider via the
// connect API); no business data is invented — until an account is connected it shows an honest
// connect state.

import { OutlookInbox } from '@/components/family/OutlookInbox';

export default function InboxPage() {
  return (
    <div>
      <h1 className="fam-h1">Inbox</h1>
      <p className="fam-lead">Read, reply, forward and compose across your connected accounts in one place. We never store the full email — actions run directly against your mailbox.</p>
      <section className="anv-card" style={{ padding: 0, marginTop: 12, overflow: 'hidden' }}>
        <OutlookInbox />
      </section>
    </div>
  );
}
