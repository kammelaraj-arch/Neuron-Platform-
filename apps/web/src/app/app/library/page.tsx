'use client';

// Information Library — a left-menu LITE TREE of every information-type entity (grouped by
// category), and a records pane for the selected type: ADD a new item, RENEW (new version),
// DELETE (wrong entry). Modern, mobile-friendly: on a phone the tree fills the screen and the
// records pane slides in with a back button. Counts are real (GET /records/counts).

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RegionCode } from '@anvaya/contracts';
import { INFO_LIBRARY, INFO_TYPE_COUNT, type InfoCategory } from '@/lib/info-library';
import { RecordTypePanel } from '@/components/family/RecordTypePanel';
import { api, apiEnabled } from '@/lib/api';
import { useOnboarding } from '@/context/onboarding';

function Ico({ d, size = 18 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
const CHEVRON = 'M9 6l6 6-6 6';
const SEARCH = 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3';
const BACK = 'M15 18l-6-6 6-6';

type Selected = { category: string; type: string; label: string };

export default function LibraryPage() {
  const { region } = useOnboarding();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({ identity: true });
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Selected | null>(null);

  const refresh = useCallback(() => {
    if (!apiEnabled()) return;
    api.records.counts().then(setCounts).catch(() => undefined);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const inRegion = (t: { regions?: RegionCode[] }) => !t.regions || t.regions.includes(region);
  const filtered = useMemo<InfoCategory[]>(() => {
    const term = q.trim().toLowerCase();
    const base = INFO_LIBRARY.map((c) => ({ ...c, types: c.types.filter(inRegion) }));
    if (!term) return base;
    return base
      .map((c) => ({ ...c, types: c.types.filter((t) => t.label.toLowerCase().includes(term) || c.label.toLowerCase().includes(term)) }))
      .filter((c) => c.types.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, region]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <h1 className="fam-h1">Information library</h1>
      <p className="fam-lead">Everything your family keeps through life, organised. Pick a type from the menu to see what&apos;s filed, then add, renew or remove an entry.</p>

      <div className={`lib2${selected ? ' has-selection' : ''}`}>
        {/* Left: the lite tree of all information types */}
        <aside className="lib2-aside">
          <div className="lib2-search">
            <Ico d={SEARCH} size={16} />
            <input data-util type="search" placeholder="Search — passport, mortgage, insurance…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="lib2-scroll">
            {filtered.map((cat) => {
              const isOpen = q.trim() ? true : !!open[cat.id];
              const catCount = cat.types.reduce((n, t) => n + (counts[`${cat.id}.${t.id}`] ?? 0), 0);
              return (
                <div key={cat.id} className={`lib2-cat${isOpen ? ' is-open' : ''}`}>
                  <button type="button" className="lib2-cat-head" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [cat.id]: !o[cat.id] }))}>
                    <span className="lib2-cat-ico" style={{ background: cat.accent }}><Ico d={cat.icon} size={17} /></span>
                    <span className="lib2-cat-label">{cat.label}</span>
                    <span className="lib2-cat-badge">{catCount > 0 ? catCount : ''}</span>
                    <span className="lib2-cat-chev"><Ico d={CHEVRON} size={16} /></span>
                  </button>
                  {isOpen && (
                    <div className="lib2-types">
                      {cat.types.map((t) => {
                        const c = counts[`${cat.id}.${t.id}`] ?? 0;
                        const active = selected?.category === cat.id && selected?.type === t.id;
                        return (
                          <button key={t.id} type="button" className={`lib2-type${active ? ' is-active' : ''}`}
                            onClick={() => setSelected({ category: cat.id, type: t.id, label: t.label })}>
                            <span className="lib2-type-label">{t.label}</span>
                            <span className={c > 0 ? 'lib2-type-count' : 'lib2-type-count is-empty'}>{c > 0 ? c : '+'}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right: records for the selected type (or a prompt) */}
        <main className="lib2-main">
          {selected ? (
            <>
              <button type="button" className="anv-btn lib2-back" style={{ marginBottom: 12 }} onClick={() => setSelected(null)}>
                <Ico d={BACK} size={15} /> All types
              </button>
              <RecordTypePanel category={selected.category} type={selected.type} label={selected.label} onChanged={refresh} />
            </>
          ) : (
            <div className="lib2-empty">
              <p style={{ margin: 0, fontSize: 14 }}>Select a type from the menu to view and file documents.</p>
              <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--fam-ink-3)' }}>{INFO_LIBRARY.length} categories · {INFO_TYPE_COUNT} types · {total} item{total === 1 ? '' : 's'} filed</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
