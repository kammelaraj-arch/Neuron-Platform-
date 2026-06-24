'use client';

// Connected accounts — the REAL OAuth flow: connect Google/Outlook, then import contacts and read
// recent mail. (The onboarding wizard uses a lighter simulated step; this signed-in page does the
// real authorization-code handshake via the connect API.)
import { ConnectAccounts } from '@/components/family/ConnectAccounts';

export default function ConnectionsPage() {
  return (
    <div>
      <h1 className="fam-h1">Connected accounts</h1>
      <p className="fam-lead">Connect your email so Anvaya can organise your contacts, bills and renewals — and let you read, reply and send in one place. You stay in control: reconnect to grant sending, or disconnect any account anytime.</p>
      <ConnectAccounts />
    </div>
  );
}
