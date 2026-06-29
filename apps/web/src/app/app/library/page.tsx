'use client';

// Information Library — the category tree now lives in the LEFT SIDEBAR (under "Information
// library"); this page just shows the records for the type chosen there (?cat=&type=), full
// width, with Add / Renew / Delete. No middle column.

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { INFO_LIBRARY, CATEGORY_LEVEL, type AccessLevel } from '@/lib/info-library';
import { RecordTypePanel } from '@/components/family/RecordTypePanel';
import { InfoTree } from '@/components/family/InfoTree';
import { useOnboarding } from '@/context/onboarding';
import { useAccessLevel } from '@/context/access-level';
import { api, apiEnabled } from '@/lib/api';

function LibraryInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const cat = sp.get('cat');
  const type = sp.get('type');
  const { region } = useOnboarding();
  const { level } = useAccessLevel();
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

  // The "See all" main view shows every category at or below the current access level (same gate as
  // the sidebar), so raising your LEVEL reveals more — never less than the menu shows.
  const byLevel = useCallback((categoryId: string) => ((CATEGORY_LEVEL[categoryId] ?? 0) as AccessLevel) <= level, [level]);
  const openType = useCallback((categoryId: string, typeId: string) => {
    router.push(`/app/library?cat=${categoryId}&type=${typeId}`);
  }, [router]);

  return (
    <div>
      <h1 className="fam-h1">Information library</h1>
      <p className="fam-lead">Everything your family keeps through life, organised. {selected ? 'Add, renew or remove an entry below.' : 'Browse every category and type below, or pick one from the menu on the left.'}</p>

      {selected ? (
        <RecordTypePanel category={selected.category} type={selected.type} label={selected.label} onChanged={refresh} />
      ) : (
        <InfoTree counts={counts} region={region} categoryFilter={byLevel} onAdd={openType} expandAll />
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
