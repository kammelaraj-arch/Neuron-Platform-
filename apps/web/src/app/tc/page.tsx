import type { Metadata } from 'next';
import { LegalLayout, H2, P, UL } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Terms & Conditions · Anvaya',
  description: 'The terms governing your use of Anvaya.',
};

export default function TermsPage() {
  return (
    <LegalLayout title="Terms & Conditions" updated="23 June 2026">
      <P>These Terms govern your use of Anvaya (the “Service”), operated by OneNess Technologies. By creating an
        account or using the Service, you agree to these Terms. If you do not agree, please do not use Anvaya.</P>

      <H2>1. The service</H2>
      <P>Anvaya is a private system of record that helps you and your family organise documents and information,
        connect your own accounts (such as email) to bring that information together, and share it on your terms.</P>

      <H2>2. Eligibility &amp; accounts</H2>
      <UL>
        <li>You must be at least 18 (or the age of majority in your region) to create an account.</li>
        <li>You are responsible for the security of your credentials and for activity under your account.</li>
        <li>An adult may manage information for family members, including minors, as their parent or guardian.</li>
        <li>You must provide accurate information and keep it up to date.</li>
      </UL>

      <H2>3. Your content</H2>
      <P>You retain all rights to the information and documents you add (“Your Content”). You grant us only the
        limited rights needed to store, encrypt, process and display Your Content to you and the people you choose
        to share with, in order to provide the Service. We do not claim ownership and we do not sell Your Content.</P>

      <H2>4. Connected accounts</H2>
      <P>When you connect a third-party account (e.g. Google or Microsoft, via OAuth, or an email account via an
        app password over IMAP), you authorise Anvaya to access that account with the scope you grant, to provide
        the features you use (such as importing contacts or surfacing recent mail). You may disconnect at any time.
        Your use of those third-party services remains subject to their own terms.</P>

      <H2>5. Acceptable use</H2>
      <UL>
        <li>Don’t use Anvaya for anything unlawful, or to store or share content you have no right to.</li>
        <li>Don’t attempt to breach security, access other users’ data, or disrupt the Service.</li>
        <li>Don’t upload malware or abuse the connected-account or sharing features.</li>
      </UL>

      <H2>6. Privacy &amp; security</H2>
      <P>Our handling of your data is described in our <a href="/privacypolicy" style={{ color: '#4F46E5' }}>Privacy
        Policy</a>. We encrypt your data at rest and in transit and store it in your region, but no system is
        perfectly secure; you are responsible for safeguarding your account credentials and any step-up PIN/codes.</P>

      <H2>7. Availability &amp; changes</H2>
      <P>We aim for high availability but provide the Service “as is” and may modify, suspend, or discontinue
        features. We may update these Terms; material changes will be notified in the app, and continued use means
        you accept the updated Terms.</P>

      <H2>8. Disclaimers</H2>
      <P>Anvaya organises your information but is not a substitute for professional, legal, financial or medical
        advice, and does not guarantee that reminders or extracted data are complete or accurate. Verify important
        details against your original documents.</P>

      <H2>9. Limitation of liability</H2>
      <P>To the maximum extent permitted by law, OneNess Technologies will not be liable for indirect, incidental,
        special or consequential damages, or for loss of data arising from your use of the Service. Nothing limits
        liability that cannot be excluded under applicable law.</P>

      <H2>10. Termination</H2>
      <P>You may stop using Anvaya and delete your account at any time. We may suspend or terminate access for
        breach of these Terms. On termination we delete your personal data as described in the Privacy Policy.</P>

      <H2>11. Governing law</H2>
      <P>These Terms are governed by the laws of the jurisdiction in which your account’s home region is
        established, without regard to conflict-of-laws rules.</P>

      <H2>12. Contact</H2>
      <P>Questions about these Terms: <a href="mailto:legal@anvaya.one" style={{ color: '#4F46E5' }}>legal@anvaya.one</a>.</P>
    </LegalLayout>
  );
}
