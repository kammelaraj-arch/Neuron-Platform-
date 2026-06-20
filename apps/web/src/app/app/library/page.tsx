'use client';

// Information Library — the expandable tree of everything a family keeps through life.
// Clicking a type opens a capture form; saved items persist to the backend (POST /records)
// when the API is configured, otherwise to the in-session store. Counts on the tree are
// real (GET /records/counts).

import { useCallback, useEffect, useState } from 'react';
import { InfoTree } from '@/components/family/InfoTree';
import { RecordTypeModal } from '@/components/family/RecordTypeModal';
import { AddRecordModal } from '@/components/family/AddRecordModal';
import { api, apiEnabled } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';

type Target = { category: string; type: string; label: string };

export default function LibraryPage() {
  const { region } = useOnboarding();
  const [counts, setCounts] = useState<Record<string, number>>({});
  // Browse an existing type's filed items (when it already has records)…
  const [view, setView] = useState<Target | null>(null);
  // …or jump straight into the capture form (when "Add" is clicked on an empty type).
  const [add, setAdd] = useState<Target | null>(null);

  const refresh = useCallback(() => {
    if (!apiEnabled()) return;
    api.records.counts().then(setCounts).catch(() => undefined);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // "Add" on an empty type opens the form directly (no intermediate empty list); a type
  // that already holds records opens its list so you can view/renew/add more.
  const onAdd = (category: string, type: string, label: string) => {
    const filed = counts[`${category}.${type}`] ?? 0;
    if (filed > 0) setView({ category, type, label });
    else setAdd({ category, type, label });
  };

  return (
    <div>
      <h1 className="fam-h1">Information library</h1>
      <p className="fam-lead">Everything your family needs through life, organised. Expand a category to see what it holds — passports, utilities, insurance, mortgages and more — then tap any type to view what’s filed, add documents (with a scan or photo), and keep version history.</p>
      <InfoTree counts={counts} region={region} onAdd={onAdd} />
      {view && (
        <RecordTypeModal
          category={view.category}
          type={view.type}
          label={view.label}
          onClose={() => setView(null)}
          onChanged={refresh}
        />
      )}
      {add && (
        <AddRecordModal
          category={add.category}
          type={add.type}
          label={add.label}
          onClose={() => setAdd(null)}
          onSaved={() => { setAdd(null); refresh(); }}
        />
      )}
    </div>
  );
}
