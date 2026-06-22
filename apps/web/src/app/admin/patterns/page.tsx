'use client';

// Platform Admin → Validation Patterns. The per-fabric regex catalogue: every entity field
// references one of these by id. Common holds the shared defaults; each country fabric has its
// own copy and can edit, override, or add patterns. The regex is validated server-side before
// it is saved. Platform admin only.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { patternsForScope, type PatternScope } from '@anvaya/contracts';
import { api, apiEnabled, ApiError, type ValidationPatternItem } from '@/lib/api';
import { ConfirmDelete } from '@/components/family/ConfirmDelete';

const FABRIC_LABEL: Record<string, string> = { MAIN: 'Main (gateway)', IN: '🇮🇳 India', UK: '🇬🇧 UK', US: '🇺🇸 USA' };
const FABRICS = ['MAIN', 'IN', 'UK', 'US'];
const EMPTY = { id: '', name: '', pattern: '', example: '', message: '' };

export default function PatternsPage() {
  const [fabric, setFabric] = useState('MAIN');
  const [rows, setRows] = useState<ValidationPatternItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState({ ...EMPTY });
  const [editId, setEditId] = useState('');
  const [confirmId, setConfirmId] = useState('');

  const load = useCallback(async (f: string) => {
    setLoading(true); setError('');
    try { setRows((await api.admin.patterns(f)).patterns); }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load patterns.'); setRows([]); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (apiEnabled()) void load(fabric); }, [fabric, load]);

  // Display rows = the country-specific catalogue (shared source of truth) merged with this
  // fabric's saved patterns (DB rows override the catalogue by id) — so the list is ALWAYS
  // populated and country-correct, and admin edits show on top. Editing a catalogue row saves
  // a fabric override.
  const display = useMemo(() => {
    const scope: PatternScope = fabric === 'IN' || fabric === 'UK' || fabric === 'US' ? fabric : 'COMMON';
    const m = new Map<string, ValidationPatternItem>();
    patternsForScope(scope).forEach((p) => m.set(p.id, { id: p.id, name: p.name, pattern: p.pattern, example: p.example, message: p.message, status: 'active', updatedAt: 0 }));
    rows.forEach((r) => m.set(r.id, r));
    return [...m.values()].sort((a, b) => a.id.localeCompare(b.id));
  }, [fabric, rows]);

  const startEdit = (p: ValidationPatternItem) => { setEditId(p.id); setDraft({ id: p.id, name: p.name, pattern: p.pattern, example: p.example, message: p.message }); };
  const startNew = () => { setEditId('__new__'); setDraft({ ...EMPTY }); };
  const cancel = () => { setEditId(''); setDraft({ ...EMPTY }); };

  const save = async () => {
    setMsg('');
    try {
      await api.admin.setPattern(fabric, draft.id, { name: draft.name, pattern: draft.pattern, example: draft.example, message: draft.message });
      setMsg(`Saved ${draft.id}.`); cancel(); await load(fabric);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save.'); }
  };
  const del = async (id: string) => { try { await api.admin.deletePattern(fabric, id); setConfirmId(''); await load(fabric); } catch { setConfirmId(''); } };

  const fb = (f: string): React.CSSProperties => ({
    fontSize: 13, fontWeight: 600, padding: '7px 13px', borderRadius: 9, cursor: 'pointer',
    border: `1px solid ${f === fabric ? 'var(--accent)' : 'var(--glass-border)'}`,
    background: f === fabric ? 'var(--accent)' : 'var(--glass)', color: f === fabric ? '#fff' : 'var(--text-secondary)',
  });
  const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937', fontSize: 13 };

  return (
    <main>
      <h1 className="admin-h1">Validation Patterns</h1>
      <p className="admin-lead">
        The per-fabric regex catalogue. Every entity field references a pattern by <strong>id</strong>;
        the field&apos;s value must match the pattern. Common holds the defaults; each country fabric can
        override or add its own. Edit the regex, the <strong>format example</strong> (shown inside the
        control) and the <strong>error message</strong>.
      </p>

      {!apiEnabled() ? (
        <div className="admin-card" style={{ padding: 18 }}>Connect the live API to manage validation patterns.</div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Fabric</span>
            {FABRICS.map((f) => <button key={f} type="button" style={fb(f)} onClick={() => setFabric(f)}>{FABRIC_LABEL[f]}</button>)}
            <span style={{ flex: 1 }} />
            {editId !== '__new__' && <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={startNew}>+ Add pattern</button>}
          </div>

          {error && <div className="admin-card" style={{ padding: 16, color: '#F97066', marginBottom: 14 }}>{error}</div>}

          {(editId === '__new__' || editId) && (
            <section className="admin-card" style={{ padding: 16, marginBottom: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, maxWidth: 760 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Id</span>
                <input style={inp} value={draft.id} disabled={editId !== '__new__'} placeholder="vp_custom" onChange={(e) => setDraft({ ...draft, id: e.target.value })} /></label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Name</span>
                <input style={inp} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: '1 / -1' }}><span style={{ fontSize: 12, fontWeight: 600 }}>Regex pattern</span>
                <input style={{ ...inp, fontFamily: 'monospace' }} value={draft.pattern} placeholder="^[A-Z]{5}[0-9]{4}[A-Z]$" onChange={(e) => setDraft({ ...draft, pattern: e.target.value })} /></label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Format example</span>
                <input style={inp} value={draft.example} placeholder="AAAAA9999A" onChange={(e) => setDraft({ ...draft, example: e.target.value })} /></label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 12, fontWeight: 600 }}>Error message</span>
                <input style={inp} value={draft.message} placeholder="Enter a valid value" onChange={(e) => setDraft({ ...draft, message: e.target.value })} /></label>
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
                <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} onClick={save}>Save</button>
                <button type="button" className="anv-btn" onClick={cancel}>Cancel</button>
              </div>
            </section>
          )}

          {loading ? (
            <div className="admin-card" style={{ padding: 18 }}>Loading…</div>
          ) : (
            <div className="admin-card" style={{ padding: 0, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                    {['Id', 'Name', 'Pattern', 'Example', 'Message', ''].map((h) => <th key={h} style={{ padding: '10px 12px', borderBottom: '1px solid var(--glass-border)', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.04em' }}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {display.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '9px 12px' }}><code>{p.id}</code></td>
                      <td style={{ padding: '9px 12px' }}>{p.name}</td>
                      <td style={{ padding: '9px 12px', fontFamily: 'monospace', fontSize: 11.5, color: 'var(--text-secondary)', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.pattern}>{p.pattern}</td>
                      <td style={{ padding: '9px 12px' }}>{p.example || '—'}</td>
                      <td style={{ padding: '9px 12px', color: 'var(--text-secondary)' }}>{p.message}</td>
                      <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
                        <button type="button" className="anv-btn" onClick={() => startEdit(p)}>Edit</button>{' '}
                        <button type="button" className="anv-btn" onClick={() => setConfirmId(p.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {msg && <div style={{ marginTop: 12, fontSize: 13, color: msg.includes('Could not') || msg.includes('Invalid') ? '#F97066' : '#067647' }}>{msg}</div>}
          {confirmId && (
            <ConfirmDelete title={`Delete pattern “${confirmId}”`}
              detail="Removes this validation pattern from this fabric. Fields referencing it fall back to the default."
              onCancel={() => setConfirmId('')} onConfirm={() => del(confirmId)} />
          )}
        </>
      )}
    </main>
  );
}
