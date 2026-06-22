// Documentation — Security. The full security model as deployed: defence in depth, what is
// encrypted (and how), authentication + step-up, hardening, residency, audit, and the roadmap.
// This is the authoritative reference for the platform's security posture.

export default function SecurityDocPage() {
  return (
    <main style={{ maxWidth: 880 }}>
      <h1 className="admin-h1">Security model</h1>
      <p className="admin-lead">Anvaya is built so that even if the database, the disk, or a backup is stolen, an attacker
        gets ciphertext they can&apos;t read. Security is layered (defence in depth): breaking one layer does not hand over the data.
        This page documents every layer that is live today, and the roadmap for the two remaining gaps.</p>

      <Section title="What “no compromise” means here">
        <p style={p}>No honest system claims to be 100% unbreakable. The realistic, enforceable goal is <b>defence in depth</b>:
          multiple independent layers (encryption at rest, encryption in transit, strong authentication, step-up verification,
          hardening, residency, audit), so that a single failure does not expose family data. The sections below are the
          layers as deployed.</p>
      </Section>

      <Section title="Encryption at rest — envelope encryption">
        <p style={p}>Sensitive values are sealed with <b>AES-256-GCM</b> envelope encryption: a fresh Data Encryption Key (DEK)
          per value, the DEK wrapped by a higher key, up a hierarchy. A database dump alone yields only ciphertext. Each
          ciphertext is bound (AAD) to its owner + region so it cannot be moved or replayed.</p>
        <p style={p}>The key hierarchy: <code>Region master key (KEK)</code> → <code>Circle (family) key</code> /
          <code>Person key</code> → <code>per-record key (DEK)</code> → field values. A family shares under one key; a person
          keeps private items under their own key; keys are per owner so a compromise is contained and keys can rotate.</p>
      </Section>

      <Section title="What is encrypted at rest today">
        <ul style={ul}>
          <li><b>Records</b> (every catalogued document/fact) — sealed under the owner&apos;s key (circle or person).</li>
          <li><b>Document scans &amp; photos</b> — the uploaded files themselves are sealed, not just the metadata.</li>
          <li><b>Profile data</b> — date of birth, gender, contacts, addresses, photo, also-known-as names and languages are
            sealed under the <b>person&apos;s own key</b> (the person owns their profile).</li>
          <li><b>Person names</b> — display name, legal first name, surname and marital name are sealed under the person&apos;s
            own key; the plaintext columns are scrubbed.</li>
          <li><b>Identity (email + display name)</b> on the global users table — sealed, with the plaintext scrubbed. Login
            still works because the lookup uses a <b>blind index</b> (a keyed HMAC of the email) that allows an equality match
            without storing the email in the clear.</li>
        </ul>
        <p style={p}>All of this is backward-compatible: any legacy plaintext still reads and is sealed automatically on the
          next save or login — no downtime, no bulk re-encryption.</p>
        <p style={p}>The <b>knowledge graph</b> stores no plaintext PII either: a person is identified by id + a keyed
          name <b>token</b> (a blind index), and documents store only their catalog type — never names, titles or field data.
          So the relational system of record holds no readable PII at rest.</p>
      </Section>

      <Section title="Encryption in transit">
        <p style={p}>All traffic is HTTPS with <b>HSTS</b> (strict transport security), so browsers refuse to talk to the site
          over plain HTTP. Session cookies are <code>httpOnly</code> and scoped; the API only accepts requests from the app&apos;s
          own origins (CORS is locked, not a wildcard).</p>
      </Section>

      <Section title="Authentication &amp; step-up — PIN + OTP, by sensitivity">
        <p style={p}>Two independent factors protect sensitive actions:</p>
        <ul style={ul}>
          <li><b>Security PIN</b> — something you <i>know</i>. A managed 4–8 digit code, stored only as a hash, verified
            server-side.</li>
          <li><b>Authenticator one-time code (TOTP)</b> — something you <i>have</i>. A 6-digit code from an authenticator app
            (Google Authenticator, Authy, 1Password). We deliberately do <b>not</b> use SMS or email codes — those channels can
            be intercepted or SIM-swapped. The enrolment secret is sealed at rest and the QR is rendered in the browser, so the
            secret never leaves your device.</li>
        </ul>
        <p style={p}>The factors required are chosen by the action&apos;s <b>sensitivity tier</b>, not one blanket rule:</p>
        <ul style={ul}>
          <li><b>Ordinary actions</b> (regular deletes, admin edits) — the security PIN (or a one-time safety code) only.</li>
          <li><b>High-sensitivity actions</b> — the <b>Digital Locker</b> unlock and deleting a locker/private item — require the
            PIN <i>and</i> the authenticator code when one is enrolled (true two-level verification).</li>
        </ul>
        <p style={p}>Manage both in <b>Admin → Admin Settings</b>.</p>
      </Section>

      <Section title="The Digital Locker">
        <p style={p}>The highest-security store for an individual&apos;s most private records. Locker items are owned by the
          person (sealed under the person key, not the shared family key), shown with a lock badge, and opening one requires
          step-up verification (PIN + authenticator code when enrolled).</p>
      </Section>

      <Section title="Hardening against attack">
        <ul style={ul}>
          <li><b>Brute-force protection</b> — login, signup, PIN and OTP verification are rate-limited per IP, and repeated
            failures trigger a temporary lockout (a 4-digit PIN is only 10,000 combinations, so this matters).</li>
          <li><b>Content Security Policy</b> + security headers (no MIME sniffing, <code>X-Frame-Options: DENY</code> against
            clickjacking, referrer and permissions policies, framework fingerprint removed).</li>
          <li><b>Server is the authority</b> — the client only renders the server&apos;s view/edit/share decision; it can never
            grant itself access. Upload validation (type/size/block-list) is enforced server-side.</li>
          <li><b>Body-size caps</b> and strict origin checks on the API.</li>
        </ul>
      </Section>

      <Section title="Data residency &amp; per-country keys">
        <p style={p}>Each jurisdiction (India, UK, US) is its own data cell with its own database, knowledge graph and
          <b> per-country master key</b> (<code>DATA_KEK_&lt;REGION&gt;</code>). A family&apos;s data and keys never leave its home
          country, and a key compromise is contained to a single country. Moving an account between countries re-seals the data
          under the new country&apos;s key.</p>
      </Section>

      <Section title="Tamper-evident audit log">
        <p style={p}>Sensitive actions (view, create, edit, share, export, delete, reveal, break-glass) are recorded in an
          append-only, <b>hash-chained</b> audit log — each entry hashes the previous one, so any tampering is detectable. It
          never stores plaintext secrets. Browse it under <b>Operations → Audit Log</b>.</p>
      </Section>

      <Section title="Roadmap — the two remaining gaps">
        <p style={p}>To close the last distance on “protect the data even if the disk is stolen”:</p>
        <ul style={ul}>
          <li><b>Key custody → a KMS / Vault (highest impact).</b> Today the region master keys live in the server&apos;s
            persisted environment. Moving them to a managed KMS (AWS KMS, GCP KMS, or HashiCorp Vault) means the keys are never
            on the same disk as the data — disk theft alone then yields nothing. This needs an infrastructure choice + credentials.</li>
          <li><b>Full-disk encryption + encrypted backups</b> on the host volume — defence in depth for the few things not
            already app-encrypted (database write-ahead logs, temp files, logs). This is a host/infrastructure action.</li>
        </ul>
      </Section>
    </main>
  );
}

const ul: React.CSSProperties = { margin: '0 0 4px', paddingLeft: 18, color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.7 };
const p: React.CSSProperties = { color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.65, margin: '0 0 10px' };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="admin-card" style={{ padding: 18, marginBottom: 14 }}>
      <h3 style={{ margin: '0 0 10px', fontSize: 15, color: 'var(--text-primary)' }}>{title}</h3>
      {children}
    </section>
  );
}
