'use client';

// Connected accounts — the REAL OAuth flow: connect Google/Outlook, then import contacts and read
// recent mail. (The onboarding wizard uses a lighter simulated step; this signed-in page does the
// real authorization-code handshake via the connect API.)
import { ConnectAccounts } from '@/components/family/ConnectAccounts';

export default function ConnectionsPage() {
  return (
    <div>
      <h1 className="fam-h1">Connected accounts</h1>
      <p className="fam-lead">Connect your email so Anvaya can organise your contacts, bills and renewals. We only request read-only access, and you can disconnect anytime.</p>
      <ConnectAccounts />
    </div>
  );
}
