// Documentation — People & Contacts (PROPOSED, for discussion). The golden-record identity model:
// one Person per real human, never duplicated, with a per-owner address-book layer on top.

export default function PeopleContactsDocPage() {
  return (
    <main style={{ maxWidth: 860 }}>
      <h1 className="admin-h1">People &amp; Contacts</h1>
      <p className="admin-lead">One identity per real person — never duplicated — with the family address book layered on top.
        This page is the agreed model for how <code>persons</code> and <code>contacts</code> relate and how we keep them de-duplicated.</p>
      <p className="admin-note">Status: agreed direction — Person and Organisation are SEPARATE entities · update as we build</p>

      <Section title="Two SEPARATE platforms (the big picture)">
        <p style={p}><b>Me.Anvaya.one (Person)</b> and <b>org.Anvaya.one (Organisation)</b> are two <b>independent platforms</b>.
          Each has its <b>own</b> Apps, Control Library, One Fabric, per-country cells and Common DB. They <b>do NOT share databases
          or fabrics</b> — the <i>only</i> connection between them is <b>federation at the One Fabric layer</b> (the link arrow): one
          fabric can ask the other for data over a defined contract, but neither reads the other’s tables.</p>
        <p style={p}>Everything below is the <b>Person platform</b>. We build it now. The Organisation platform is a separate
          deployment (its own DBs/fabric), built later; the Person platform reaches it only through federation.</p>
      </Section>

      <Section title="So where do company contacts live?">
        <p style={p}>The family still needs companies in their address book (the bank, the GP, the school). Because the platforms
          don’t share storage, the Person platform keeps its <b>own lightweight company directory</b> — a local address-book record
          of an organisation (name, domain, a reference). It is <b>NOT</b> the Organisation platform’s record. When org.Anvaya.one
          exists, a local company can be <b>federated/linked</b> to its authoritative org record over the One Fabric contract
          (enrich/verify), never by sharing a table.</p>
      </Section>

      <Section title="The concepts">
        <p style={p}><b>Person = the golden record for a human.</b> One row per real human the family knows — a family
          <i> member</i> or an <i>external</i> person (a sender, a professional). Canonical name(s), emails, phones, DOB, strong IDs.
          Exactly ONE Person per real human.</p>
        <p style={p}><b>Company directory entry = a lightweight, Person-platform-local record of an organisation</b> (Acme Ltd, a
          GP surgery, a bank) — name, domain, a reference. Separate from Person. It is NOT the Organisation platform’s record;
          it can federate to it later. One per company the family references.</p>
        <p style={p}><b>Contact = an address-book entry that POINTS AT a Person OR a company directory entry.</b> Not a second
          identity: it records “this party is in my address book”, who owns it (personal by default), shared-with-family or not,
          plus notes. Edit the party once and it updates everywhere.</p>
      </Section>

      <Section title="The full field set (Outlook/Google-Contacts parity)">
        <p style={p}>A contact is not a “micro-save” — it holds the complete enrichment field set, grown over time:
          structured <b>name</b> (first/last/display), <b>many labelled emails</b> (personal/work/…), <b>many labelled
          phone numbers</b> (mobile/home/work/main/fax), one or more <b>postal addresses</b> (jurisdiction-aware
          postcode/PIN/ZIP), <b>job title + company</b>, websites, important dates, and notes.</p>
        <p style={p}><b>Storage:</b> the rich, labelled, multi-valued fields live structured on the party’s
          <code> attributes.contact</code> (metadata-driven — new fields need no migration), while the flat
          <code> emails[]</code>/<code>phones[]</code> columns are kept as a <b>normalised projection</b> that powers the
          blind-index de-dup and search. Enriching a contact therefore grows the <i>one</i> golden record — it can never
          create a duplicate. Editing is the same path as adding: open a contact, add an email/phone/address, save.</p>
        <p style={p}><b>Controls:</b> rendered entirely from the control library — single fields via the metadata-driven
          inputs, and the multi-valued emails/phones via the new <code>ContactPointsControl</code> (label dropdown + value +
          primary, add/remove rows). No hand-rolled inputs.</p>
      </Section>

      <Section title="Why a contact isn't its own identity">
        <p style={p}>If contacts stored their own name/email, the same human/company would exist twice (member + contact, or once
          per family member who saved them) and drift apart. Instead a contact is a thin <b>edge</b> to the single Person/Org, so
          there is one source of truth and no duplicates.</p>
      </Section>

      <Section title="De-duplication (identity resolution)">
        <p style={p}>Each entity is matched on normalised <b>identity keys</b>, stored as a region-scoped one-way hash (blind index,
          no plaintext) with a UNIQUE constraint, so two records in the same country can never claim the same key.</p>
        <ul style={ul}>
          <li><b>Person keys:</b> email, phone, national ID / passport.</li>
          <li><b>Organisation keys:</b> email domain, registration/company number, (normalised) name.</li>
          <li><b>Save contact from an email</b> → resolve the sender’s email key → link to the existing Person, else create one then link.</li>
          <li><b>Import contacts</b> → each resolves to an existing record or creates one; re-imports never duplicate.</li>
          <li><b>A near-match that isn’t an exact key hit</b> → created but flagged “possible duplicate — merge?” (never silently merges two different parties).</li>
        </ul>
        <p style={p}>Extends the existing <code>identity_claims</code> blind-index (today: national IDs) to email/phone, plus an org index.</p>
      </Section>

      <Section title="Member vs external — same Person table, different lifecycle">
        <p style={p}>Family members and external people are both <b>Persons</b> (humans only — organisations are elsewhere),
          distinguished by <code>personKind</code> (<code>member</code> | <code>external</code>) and whether they hold a
          <code> Membership</code>. Externals are lightweight (name + contact points); no encryption-owner keys or documents unless
          <b> promoted</b> — and “promote a contact to a family member” is simply adding a Membership to the same Person. No copy.</p>
      </Section>

      <Section title="Sharing &amp; ownership">
        <p style={p}>A contact (address-book edge) is <b>personal by default</b> — only its owner sees it — and can be
          <b> shared with the family circle</b> with one toggle. The same Person/Org can be in two members’ address books
          (two edges, one identity). Identities live in the family’s home-region cell, like all personal data.</p>
      </Section>

      <Section title="Relationships (the graph)">
        <p style={p}>Typed relationships work across both — Person↔Person (spouse, parent, colleague, doctor) and
          Person↔Company (<code>works_at</code>, <code>banks_with</code>, <code>patient_of</code>). They mirror into the
          per-country knowledge graph, ready for the Digital-Brain layer.</p>
      </Section>

      <Section title="The tables">
        <ul style={ul}>
          <li><code>persons</code> — humans (member | external). Identity: names, emails, phones, DOB, IDs.</li>
          <li><code>company_directory</code> — Person-platform-local company records (name, domain, reference). Lightweight; federates to the Org platform later. NOT the tenant <code>organisations</code> table.</li>
          <li><code>person_identifiers</code> / <code>company_identifiers</code> — blind-index dedup keys (UNIQUE per region).</li>
          <li><code>address_book</code> — the contact edge: <code>owner_person_id</code> + polymorphic target (<code>party_kind</code> person|company + <code>party_id</code>) + scope (personal|circle) + notes.</li>
          <li><code>memberships</code> — person ↔ circle (a Person with a Membership is a family member).</li>
          <li><code>relationships</code> — typed party ↔ party edges.</li>
        </ul>
      </Section>

      <Section title="Decided">
        <ul style={ul}>
          <li><b>Person and Organisation are SEPARATE PLATFORMS</b> — independent fabrics + databases, no shared storage; linked only by One Fabric federation.</li>
          <li>This build is the <b>Person platform</b>. Company contacts here are a <b>local lightweight directory</b>, federated to the Org platform later — not its record.</li>
          <li>Contact = a per-owner <b>edge</b> over a Person or a company directory entry (one identity, no duplicates).</li>
          <li>Dedup keys: Person = email + phone + national ID; Company = domain + name. Near-match ⇒ <b>flag for review</b>, never auto-merge.</li>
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
