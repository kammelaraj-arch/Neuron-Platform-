'use client';

// Information Library tree — expandable categories → types. Each category is a card you
// expand to reveal the document types it holds; each type shows a count and an "Add"
// affordance. Keyboard-accessible, responsive, with a search filter. Counts come from real
// records (none yet → 0), so nothing is faked.

import { useMemo, useState } from 'react';
import type { RegionCode } from '@anvaya/contracts';
import { INFO_LIBRARY, INFO_TYPE_COUNT, type InfoCategory } from '@/lib/info-library';

function Ico({ d, size = 18 }: { d: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

const CHEVRON = 'M9 6l6 6-6 6';
const LOCK = 'M6 10V8a6 6 0 1112 0v2M5 10h14v10H5z';

export function InfoTree({ counts = {}, region, onAdd, categoryFilter, expandAll = false }: { counts?: Record<string, number>; region?: RegionCode; onAdd?: (categoryId: string, typeId: string, typeLabel: string) => void; categoryFilter?: (categoryId: string) => boolean; expandAll?: boolean }) {
  const [open, setOpen] = useState<Record<string, boolean>>({ identity: true });
  const [q, setQ] = useState('');

  // Show a type only if it's not region-restricted, or the user's region matches.
  const inRegion = (t: { regions?: RegionCode[] }) => !t.regions || (region !== undefined && t.regions.includes(region));

  const filtered = useMemo<InfoCategory[]>(() => {
    const term = q.trim().toLowerCase();
    // Optional gate (e.g. access level): only categories the caller permits.
    const source = categoryFilter ? INFO_LIBRARY.filter((c) => categoryFilter(c.id)) : INFO_LIBRARY;
    const base = source.map((c) => ({ ...c, types: c.types.filter(inRegion) }));
    if (!term) return base;
    return base.map((c) => ({ ...c, types: c.types.filter((t) => t.label.toLowerCase().includes(term) || c.label.toLowerCase().includes(term)) }))
      .filter((c) => c.types.length > 0 || c.label.toLowerCase().includes(term));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, region, categoryFilter]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <div className="lib-toolbar">
        <div className="lib-search">
          <Ico d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3" size={16} />
          <input placeholder="Search the library — passport, mortgage, insurance…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="lib-toolbar-meta">{INFO_LIBRARY.length} categories · {INFO_TYPE_COUNT} types · {total} item{total === 1 ? '' : 's'} filed</div>
      </div>

      <div className="lib-tree">
        {filtered.map((cat) => {
          const isOpen = q.trim() ? true : (open[cat.id] ?? expandAll);
          const catCount = cat.types.reduce((n, t) => n + (counts[`${cat.id}.${t.id}`] ?? 0), 0);
          return (
            <section key={cat.id} className={`lib-cat${isOpen ? ' is-open' : ''}`}>
              <button type="button" className="lib-cat-head" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [cat.id]: !o[cat.id] }))}>
                <span className="lib-cat-ico" style={{ background: cat.accent }}><Ico d={cat.icon} size={20} /></span>
                <span className="lib-cat-title">
                  <b>{cat.label}</b>
                  <span>{cat.blurb}</span>
                </span>
                <span className="lib-cat-count">{catCount > 0 ? `${catCount} filed` : `${cat.types.length} types`}</span>
                <span className="lib-cat-chev"><Ico d={CHEVRON} size={18} /></span>
              </button>

              {isOpen && (
                <div className="lib-types" role="list">
                  {cat.types.map((t) => {
                    const c = counts[`${cat.id}.${t.id}`] ?? 0;
                    return (
                      <button key={t.id} type="button" className="lib-type" role="listitem" onClick={() => onAdd?.(cat.id, t.id, t.label)}>
                        <span className="lib-type-main">
                          <b>{t.label}{t.sensitive && <span className="lib-lock" title="Sensitive — protected"><Ico d={LOCK} size={12} /></span>}</b>
                          {t.hint && <span className="lib-type-hint">{t.hint}</span>}
                        </span>
                        <span className={c > 0 ? 'lib-count' : 'lib-count is-empty'}>{c > 0 ? `${c} ›` : '+ Add'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
