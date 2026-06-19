'use client';

// Information Library — the expandable tree of everything a family keeps through life.
// Clicking a type opens a capture form; saved items persist to the backend (POST /records)
// when the API is configured, otherwise to the in-session store. Counts on the tree are
// real (GET /records/counts).

import { useCallback, useEffect, useState } from 'react';
import { InfoTree } from '@/components/family/InfoTree';
import { AddRecordModal } from '@/components/family/AddRecordModal';
import { api, apiEnabled } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';

export default function LibraryPage() {
  const { region } = useOnboarding();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [target, setTarget] = useState<{ category: string; type: string; label: string } | null>(null);

  const refresh = useCallback(() => {
    if (!apiEnabled()) return;
    api.records.counts().then(setCounts).catch(() => undefined);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const onSaved = (category: string, type: string) => {
    setCounts((c) => ({ ...c, [`${category}.${type}`]: (c[`${category}.${type}`] ?? 0) + 1 }));
    setTarget(null);
    refresh();
  };

  return (
    <div>
      <h1 className="fam-h1">Information library</h1>
      <p className="fam-lead">Everything your family needs through life, organised. Expand a category to see what it holds — passports, utilities, insurance, mortgages and more — then tap any type to file a document or detail.</p>
      <InfoTree counts={counts} region={region} onAdd={(category, type, label) => setTarget({ category, type, label })} />
      {target && (
        <AddRecordModal
          category={target.category}
          type={target.type}
          label={target.label}
          onClose={() => setTarget(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
