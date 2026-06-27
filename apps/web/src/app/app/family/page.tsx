'use client';

// Family roster — Cards (default), Grid, or Tree. Adding and viewing a member both use the SAME
// person-profile capability (ProfileView). Cards use the reusable library PersonCard control.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ThemeProvider, DataGrid, SegmentedControl, PersonCard, Icon } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import { api, apiEnabled, type Relative, type FamilyGraph } from '@/lib/api';
import { Pill } from '@/components/cells';
import { FamilyTree } from '@/components/family/FamilyTree';
import { ConnectionRequests } from '@/components/family/ConnectionRequests';

type View = 'cards' | 'grid' | 'tree';

export default function FamilyPage() {
  const router = useRouter();
  const [region, setRegion] = useState<string>('UK');
  // Native kinship terms (Dada/Chacha/Mama…) show only when the viewer prefers an Indian language;
  // English by default.
  const [showNative, setShowNative] = useState(false);
  const [circleId, setCircleId] = useState('');
  const [relatives, setRelatives] = useState<Relative[]>([]);
  const [graph, setGraph] = useState<FamilyGraph | null>(null);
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
        api.profile.me().then((pm) => {
          const pr = pm.person as { preferredLanguage?: string; attributes?: { preferredLanguage?: string } } | null;
          const lang = pr?.preferredLanguage || pr?.attributes?.preferredLanguage || '';
          setShowNative(!!lang && lang !== 'English' && lang !== 'en-GB' && lang !== 'en-US' && lang !== 'en-IN');
        }).catch(() => undefined);
        if (me.circleId) { setCircleId(me.circleId); await load(me.circleId); }
      } catch { /* not signed in */ }
    })();
  }, [enabled, load]);

  // Lazy-load the family graph the first time the Tree view is opened.
  useEffect(() => {
    if (view === 'tree' && circleId && !graph) {
      void api.family.graph(circleId).then(setGraph).catch(() => undefined);
    }
  }, [view, circleId, graph]);

  const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const relLabel = (r: Relative) => {
    const raw = r.label ?? (r.relationship ? r.relationship.replace(/_of$/, '').replace(/_/g, ' ') : '');
    return cap(raw) || '—';
  };
  const open = (personId: string) => router.push(`/app/family/${personId}`);
  // Disconnect a relationship — keeps the profile + documents; re-addable later.
  const removeMember = async (r: Relative) => {
    if (!circleId) return;
    if (typeof window !== 'undefined' && !window.confirm(`Remove ${r.name || 'this person'} from your family?\n\nThis only disconnects the relationship — their profile and documents are kept. You can add the same relationship again later.`)) return;
    try { await api.family.disconnect(circleId, r.personId); await load(circleId); } catch { /* leave the roster as-is */ }
  };
  const badgesFor = (r: Relative): { label: string; tone: 'green' | 'blue' | 'grey' | 'violet' }[] => {
    const out: { label: string; tone: 'green' | 'blue' | 'grey' | 'violet' }[] = [{ label: relLabel(r), tone: 'green' }];
    if (showNative && r.hindi) out.push({ label: r.hindi, tone: 'blue' });
    if (r.gender && r.gender !== 'unknown') out.push({ label: cap(r.gender), tone: 'grey' });
    if (r.documents) out.push({ label: `${r.documents} document${r.documents === 1 ? '' : 's'}`, tone: 'violet' });
    return out;
  };

  const source: GridDataSource<Relative> = useMemo(() => ({
    columns: [
      { key: 'name', header: 'Member', value: (r: Relative) => r.name },
      { key: 'label', header: 'Relationship', value: relLabel },
      ...(showNative ? [{ key: 'hindi', header: 'Term', value: (r: Relative) => r.hindi ?? '' }] : []),
      { key: 'gender', header: 'Gender', value: (r: Relative) => r.gender },
      { key: 'documents', header: 'Documents', value: (r: Relative) => (r.documents ? String(r.documents) : '—') },
    ],
    rows: relatives,
  }), [relatives, showNative]);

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

        <ConnectionRequests />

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
                  documents: (r: Relative) => (r.documents ? <Pill tone="violet" label={String(r.documents)} /> : <span style={{ color: '#98A2B3' }}>—</span>),
                }}
                rowActions={[
                  { label: 'Open', icon: 'eye', onClick: (r) => open(r.personId) },
                  { label: 'Remove', icon: 'close', onClick: (r) => void removeMember(r) },
                ]}
              />
            )}

            {view === 'tree' && (
              <div className="anv-card" style={{ padding: 16 }}>
                {graph ? <FamilyTree graph={graph} onOpen={open} /> : <div style={{ padding: 20, textAlign: 'center', color: '#667085' }}>Building your family tree…</div>}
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
