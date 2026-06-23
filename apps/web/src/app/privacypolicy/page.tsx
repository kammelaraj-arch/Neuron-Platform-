import type { Metadata } from 'next';
import { LegalLayout, H2, P, UL } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Privacy Policy · Anvaya',
  description: 'How Anvaya collects, uses, protects and shares your family’s information.',
};

export default function PrivacyPolicyPage() {
  return (
    <LegalLayout title="Privacy Policy" updated="23 June 2026">
      <P>Anvaya (“we”, “us”), operated by OneNess Technologies, helps a family organise its scattered
        information into one private, secure system of record. This policy explains what we collect, how we
        use and protect it, who we share it with, and the rights you have. We designed Anvaya privacy-first:
        your data is encrypted, stored in your region, and never sold.</P>

      <H2>Who controls your data</H2>
      <P>You do. Anvaya is your private vault. We act as the data processor/custodian for the information you
        and your family add or connect; you remain in control of what is stored, shared, and deleted.</P>

      <H2>Information we collect</H2>
      <UL>
        <li><b>Account information</b> — your name, email and the region (country) your account belongs to.</li>
        <li><b>Profile &amp; family information</b> — details you enter (dates of birth, contacts, addresses,
          documents and their fields, family members and relationships).</li>
        <li><b>Documents you upload</b> — scans, photos and files you choose to store.</li>
        <li><b>Connected-account data</b> — if you connect an email account (e.g. Gmail or Outlook), the data
          that account exposes to the access you grant: your contacts, and the metadata + short preview of
          recent messages (sender, subject, date, snippet) so we can surface bills, renewals and documents.</li>
        <li><b>Technical data</b> — a session cookie to keep you signed in, and minimal security/operational
          logs. We do not use advertising trackers.</li>
      </UL>

      <H2>How we use your information</H2>
      <UL>
        <li>To provide the service — store, organise, search and display your family’s information.</li>
        <li>To surface useful reminders (e.g. an expiring passport or an upcoming renewal).</li>
        <li>To import contacts and summarise recent mail from accounts you connect.</li>
        <li>To secure the service and prevent abuse.</li>
      </UL>
      <P>We do <b>not</b> sell your data, use it for advertising, or use it to train AI models.</P>

      <H2>Google user data (Gmail) — Limited Use</H2>
      <P>If you connect a Google account, Anvaya requests <b>read-only</b> access to your Gmail
        (<code>gmail.readonly</code>) and Contacts (<code>contacts.readonly</code>) solely to display your own
        recent messages and contacts to you inside Anvaya. We only read message metadata and a short preview;
        we do not store the full email body on our servers.</P>
      <P><b>Anvaya’s use and transfer to any other app of information received from Google APIs will adhere to
        the <a href="https://developers.google.com/terms/api-services-user-data-policy" style={{ color: '#4F46E5' }}>Google API Services
        User Data Policy</a>, including the Limited Use requirements.</b> Specifically, we do not transfer or
        sell this data, do not use it for advertising, and do not allow humans to read it except with your
        explicit consent, for security/abuse, or where required by law. You can disconnect a Google account at
        any time from <em>Connected accounts</em>, and revoke access from your Google Account settings.</P>

      <H2>How we protect your information</H2>
      <UL>
        <li><b>Encrypted at rest</b> — records, documents, profile data and identifiers are sealed with
          AES‑256‑GCM envelope encryption under a per‑country master key, so a database or disk leak yields
          only ciphertext.</li>
        <li><b>Encrypted in transit</b> — all traffic uses HTTPS/TLS with strict transport security.</li>
        <li><b>Access tokens</b> for connected accounts are encrypted and stored as references; they are never
          shown to you or sent to your browser.</li>
        <li><b>Server-side authority</b>, rate limiting, brute-force lockout, and an optional PIN + authenticator
          (two-factor) step-up for sensitive actions and the Digital Locker.</li>
      </UL>

      <H2>Data residency</H2>
      <P>Anvaya stores your personal data physically in your home region (e.g. India, the UK, or the US). Your
        data and encryption keys stay in that region; only minimal account/routing information is held in a
        shared control plane.</P>

      <H2>Sharing</H2>
      <P>We share your information only: (a) with the family members and recipients <b>you</b> choose, through
        Anvaya’s consent-based sharing; (b) with service providers strictly needed to run Anvaya (e.g. hosting),
        under confidentiality; and (c) where required by law. We never sell your data.</P>

      <H2>Retention &amp; deletion</H2>
      <P>We keep your information for as long as your account is active or as needed to provide the service. You
        can delete records, disconnect accounts, or request deletion of your account and associated personal
        data; we will delete it within a reasonable period, subject to legal retention requirements.</P>

      <H2>Your rights</H2>
      <P>Depending on your region (India’s DPDP Act, UK‑GDPR, or US state laws such as the CCPA), you may have the
        right to access, correct, export, restrict, or delete your personal data, and to withdraw consent. To
        exercise these, contact us at <a href="mailto:privacy@anvaya.one" style={{ color: '#4F46E5' }}>privacy@anvaya.one</a>.</P>

      <H2>Children</H2>
      <P>Anvaya supports family use including minors, managed by a parent or guardian. Accounts are created and
        controlled by adults; guardianship rights step down to consent-based access when a child reaches the age
        of majority in their region.</P>

      <H2>Changes</H2>
      <P>We may update this policy; we’ll change the “Last updated” date and, for material changes, notify you in
        the app.</P>

      <H2>Contact</H2>
      <P>Questions or requests: <a href="mailto:privacy@anvaya.one" style={{ color: '#4F46E5' }}>privacy@anvaya.one</a>.</P>
    </LegalLayout>
  );
}
