'use client';

// Information Library — the category tree now lives in the LEFT SIDEBAR (under "Information
// library"); this page just shows the records for the type chosen there (?cat=&type=), full
// width, with Add / Renew / Delete. No middle column.

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { INFO_LIBRARY, INFO_TYPE_COUNT } from '@/lib/info-library';
import { RecordTypePanel } from '@/components/family/RecordTypePanel';
import { api, apiEnabled } from '@/lib/api';

function LibraryInner() {
  const sp = useSearchParams();
  const cat = sp.get('cat');
  const type = sp.get('type');
  const [counts, setCounts] = useState<Record<string, number>>({});

  const refresh = useCallback(() => {
    if (!apiEnabled()) return;
    api.records.counts().then(setCounts).catch(() => undefined);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const selected = useMemo(() => {
    if (!cat || !type) return null;
    const c = INFO_LIBRARY.find((x) => x.id === cat);
    const t = c?.types.find((x) => x.id === type);
    return t ? { category: cat, type, label: t.label } : null;
  }, [cat, type]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <h1 className="fam-h1">Information library</h1>
      <p className="fam-lead">Everything your family keeps through life, organised. Pick a type from the menu on the left, then add, renew or remove an entry.</p>

      {selected ? (
        <RecordTypePanel category={selected.category} type={selected.type} label={selected.label} onChanged={refresh} />
      ) : (
        <div className="anv-card" style={{ padding: 28, textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: 14, color: '#475467' }}>Pick a type from the <b>Information library</b> menu on the left to view and file documents.</p>
          <p style={{ margin: '8px 0 0', fontSize: 12.5, color: '#8A94A6' }}>{INFO_LIBRARY.length} categories · {INFO_TYPE_COUNT} types · {total} item{total === 1 ? '' : 's'} filed</p>
        </div>
      )}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="anv-card" style={{ padding: 18 }}>Loading…</div>}>
      <LibraryInner />
    </Suspense>
  );
}
