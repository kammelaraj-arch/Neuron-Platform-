'use client';

// Family roster — Cards (default), Grid, or Tree. Adding and viewing a member both use the SAME
// person-profile capability (ProfileView). Cards use the reusable library PersonCard control.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ThemeProvider, DataGrid, SegmentedControl, PersonCard, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import { api, apiEnabled, type Relative } from '@/lib/api';
import { Pill } from '@/components/cells';

type View = 'cards' | 'grid' | 'tree';

export default function FamilyPage() {
  const router = useRouter();
  const [region, setRegion] = useState<string>('UK');
  const [relatives, setRelatives] = useState<Relative[]>([]);
  const [view, setView] = useState<View>('cards');
  const [enabled] = useState(apiEnabled());

  const load = useCallback(async (cid: string) => {
    setRelatives(await api.family.relatives(cid));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    (async () => {
      try {
        const me = await api.me();
        setRegion(me.region);
        if (me.circleId) await load(me.circleId);
      } catch { /* not signed in */ }
    })();
  }, [enabled, load]);

  const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const relLabel = (r: Relative) => {
    const raw = r.label ?? (r.relationship ? r.relationship.replace(/_of$/, '').replace(/_/g, ' ') : '');
    return cap(raw) || '—';
  };
  const open = (personId: string) => router.push(`/app/family/${personId}`);
  const badgesFor = (r: Relative): { label: string; tone: 'green' | 'blue' | 'grey' }[] => {
    const out: { label: string; tone: 'green' | 'blue' | 'grey' }[] = [{ label: relLabel(r), tone: 'green' }];
    if (region === 'IN' && r.hindi) out.push({ label: r.hindi, tone: 'blue' });
    if (r.gender && r.gender !== 'unknown') out.push({ label: cap(r.gender), tone: 'grey' });
    return out;
  };

  const source: GridDataSource<Relative> = useMemo(() => ({
    columns: [
      { key: 'name', header: 'Member', value: (r: Relative) => r.name },
      { key: 'label', header: 'Relationship', value: relLabel },
      ...(region === 'IN' ? [{ key: 'hindi', header: 'Term', value: (r: Relative) => r.hindi ?? '' }] : []),
      { key: 'gender', header: 'Gender', value: (r: Relative) => r.gender },
    ],
    rows: relatives,
  }), [relatives, region]);

  // Tree view: group relatives by generation relative to YOU (−2 grandparents … 0 you/siblings/
  // spouse … +2 grandchildren), rendered as stacked generation rows.
  const GEN_LABEL: Record<number, string> = { [-2]: 'Grandparents', [-1]: 'Parents', 0: 'You · siblings · spouse', 1: 'Children', 2: 'Grandchildren' };
  const tree = useMemo(() => {
    const byGen = new Map<number, Relative[]>();
    for (const r of relatives) {
      const g = r.generation ?? 0;
      (byGen.get(g) ?? byGen.set(g, []).get(g)!).push(r);
    }
    return [...byGen.keys()].sort((a, b) => a - b).map((g) => ({ gen: g, label: GEN_LABEL[g] ?? (g < 0 ? `${-g} generations up` : `${g} generations down`), people: byGen.get(g)! }));
  }, [relatives]);

  if (!enabled) {
    return <div><h1 className="fam-h1">Family members</h1><p className="fam-lead">Sign in to manage your family circle.</p></div>;
  }

  return (
    <ThemeProvider>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 className="fam-h1">Family members</h1>
            <p className="fam-lead">Everyone in your family, with their relationship to you derived automatically. Open anyone to see their full profile.</p>
          </div>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none', whiteSpace: 'nowrap' }} onClick={() => router.push('/app/family/new')}>
            <Icon name="add" size={15} color="#fff" /> Add family member
          </button>
        </div>

        {relatives.length > 0 ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 2px 14px' }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#101828' }}>Your relatives <span style={{ color: '#98A2B3', fontWeight: 500 }}>({relatives.length})</span></h2>
              <SegmentedControl
                options={[{ value: 'cards', label: 'Cards' }, { value: 'grid', label: 'Grid' }, { value: 'tree', label: 'Tree' }]}
                value={view}
                onChange={(v) => setView(v as View)}
                ariaLabel="Relatives display"
              />
            </div>

            {view === 'cards' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14 }}>
                {relatives.map((r) => (
                  <PersonCard key={r.personId} name={r.name} {...(r.photo ? { photo: r.photo } : {})} badges={badgesFor(r)} onClick={() => open(r.personId)} />
                ))}
              </div>
            )}

            {view === 'grid' && (
              <DataGrid<Relative>
                source={source}
                theme="graphite"
                pageSize={12}
                rowKey={(r) => r.personId}
                searchPlaceholder="Search relatives…"
                cellRenderers={{
                  hindi: (r: Relative) => (r.hindi ? <Pill tone="blue" label={r.hindi} /> : <span style={{ color: '#98A2B3' }}>—</span>),
                  gender: (r: Relative) => <span style={{ textTransform: 'capitalize', color: '#475467' }}>{r.gender}</span>,
                }}
                rowActions={[{ label: 'Open', icon: 'eye', onClick: (r) => open(r.personId) }]}
              />
            )}

            {view === 'tree' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {tree.map(({ gen, label, people }) => (
                  <div key={gen} className="anv-card" style={{ padding: 16 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#667085', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 10 }}>{label}</div>
                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {people.map((r) => (
                        <div key={r.personId} style={{ width: 220 }}>
                          <PersonCard name={r.name} {...(r.photo ? { photo: r.photo } : {})} badges={badgesFor(r)} onClick={() => open(r.personId)} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <p style={{ fontSize: 12, color: '#98A2B3', textAlign: 'center', margin: 0 }}>Grouped by generation relative to you. A richer connected tree is coming next.</p>
              </div>
            )}
          </>
        ) : (
          <div className="anv-card" style={{ padding: 24, textAlign: 'center', color: '#667085', marginTop: 16 }}>
            No relatives yet — use “Add family member” to add your first.
          </div>
        )}
      </div>
    </ThemeProvider>
  );
}
