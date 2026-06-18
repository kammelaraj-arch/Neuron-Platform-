'use client';

// Glossary (Admin console) — the reference for the icons, colours and markers used
// across every Anvaya control. The body is shared with the public /glossary page.

import { GlossaryContent } from '../../../components/glossary-content';

export default function GlossaryPage() {
  return (
    <main>
      <h1 className="admin-h1">Glossary — icons &amp; colours</h1>
      <p className="admin-lead">
        Controls show <strong>icons only</strong> (no words) to stay clean and work in every language.
        This page is the reference: what each icon and colour means. It uses the exact same icon set
        and tier colours as the live controls, so it always matches what you see.
      </p>
      <GlossaryContent />
    </main>
  );
}
