'use client';

// Platform Admin → Configuration management. Per-fabric DATA SOURCES + their typed connection
// configuration (databases, REST/GraphQL APIs, address providers, OAuth apps, storage, …).
// A step-by-step wizard adds a source; everything is stored ENCRYPTED in that fabric's own DB
// — nothing in env. Secret values are write-only (never returned). Platform admin only.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, apiEnabled, ApiError, type ConfigMeta, type ConnectionTypeDef, type DataSourceItem } from '@/lib/api';

const FABRIC_LABEL: Record<string, string> = { MAIN: 'Main (gateway)', IN: '🇮🇳 India', UK: '🇬🇧 UK', US: '🇺🇸 USA' };

export default function ConfigPage() {
  const [meta, setMeta] = useState<ConfigMeta | null>(null);
  const [fabric, setFabric] = useState('MAIN');
  const [sources, setSources] = useState<DataSourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  // Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [pickKind, setPickKind] = useState('');
  const [name, setName] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // Per-source draft config edits
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const loadMeta = useCallback(async () => {
    if (!apiEnabled()) { setLoading(false); return; }
    try { setMeta(await api.admin.configMeta()); }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load configuration.'); }
  }, []);
  const loadSources = useCallback(async (f: string) => {
    setLoading(true); setError('');
    try { setSources((await api.admin.dataSources(f)).sources); }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load data sources.'); setSources([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadMeta(); }, [loadMeta]);
  useEffect(() => { if (apiEnabled()) void loadSources(fabric); }, [fabric, loadSources]);

  const typesByGroup = useMemo(() => {
    const m = new Map<string, ConnectionTypeDef[]>();
    for (const t of meta?.connectionTypes ?? []) { const g = m.get(t.group) ?? []; g.push(t); m.set(t.group, g); }
    return Array.from(m.entries());
  }, [meta]);
  const pickedType = meta?.connectionTypes.find((t) => t.kind === pickKind);

  const resetWizard = () => { setWizardOpen(false); setStep(1); setPickKind(''); setName(''); setValues({}); };

  const finishWizard = async () => {
    if (!pickedType) return;
    setBusy(true); setMsg('');
    try {
      const { id } = await api.admin.addDataSource(fabric, pickedType.kind, name.trim() || pickedType.label);
      for (const f of pickedType.fields) {
        const v = (values[f.key] ?? '').trim();
        if (v) await api.admin.setConfig(fabric, id, f.key, v);
      }
      setMsg(`Added ${name.trim() || pickedType.label} to ${FABRIC_LABEL[fabric]}.`);
      resetWizard();
      await loadSources(fabric);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not add data source.'); }
    finally { setBusy(false); }
  };

  const saveField = async (src: DataSourceItem, key: string) => {
    const dk = `${src.id}.${key}`;
    const v = (drafts[dk] ?? '').trim();
    setBusy(true); setMsg('');
    try {
      await api.admin.setConfig(fabric, src.id, key, v);
      setDrafts((d) => ({ ...d, [dk]: '' }));
      setMsg(v ? 'Saved.' : 'Cleared.');
      await loadSources(fabric);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Could not save.'); }
    finally { setBusy(false); }
  };
  const toggleStatus = async (src: DataSourceItem) => {
    await api.admin.setSourceStatus(fabric, src.id, src.status === 'active' ? 'disabled' : 'active');
    await loadSources(fabric);
  };
  const remove = async (src: DataSourceItem) => {
    await api.admin.removeDataSource(fabric, src.id);
    await loadSources(fabric);
  };

  const fabricBtn = (f: string): React.CSSProperties => ({
    fontSize: 13, fontWeight: 600, padding: '7px 13px', borderRadius: 9, cursor: 'pointer',
    border: `1px solid ${f === fabric ? 'var(--accent)' : 'var(--glass-border)'}`,
    background: f === fabric ? 'var(--accent)' : 'var(--glass)', color: f === fabric ? '#fff' : 'var(--text-secondary)',
  });
  const inputStyle: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937', fontSize: 13 };
  // Explicit button styles (the admin pages don't load the anv-btn theme classes).
  const btnP: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, padding: '8px 14px', borderRadius: 9, border: 'none', cursor: 'pointer', background: 'var(--accent)', color: '#fff' };
  const btnS: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, padding: '7px 12px', borderRadius: 9, cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'var(--glass)', color: 'var(--text-secondary)' };

  return (
    <main>
      <h1 className="admin-h1">Configuration management</h1>
      <p className="admin-lead">
        Add and configure <strong>data sources</strong> for each fabric — databases, REST/GraphQL
        APIs, address providers, OAuth apps, storage. The fabric&apos;s <strong>own database</strong>
        (provisioned at deploy) is shown read-only at the top so you can see the live connection;
        any sources you add are stored <strong>encrypted in that fabric&apos;s own database</strong>.
        Choose a fabric, then add a source with the step-by-step wizard.
      </p>

      {!apiEnabled() ? (
        <div className="admin-card" style={{ padding: 18 }}>Connect the live API to manage configuration.</div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Fabric</span>
            {(meta?.fabrics ?? ['MAIN', 'IN', 'UK', 'US']).map((f) => (
              <button key={f} type="button" style={fabricBtn(f)} onClick={() => { setFabric(f); resetWizard(); }}>{FABRIC_LABEL[f] ?? f}</button>
            ))}
            <span style={{ flex: 1 }} />
            {!wizardOpen && <button type="button" style={btnP} onClick={() => setWizardOpen(true)}>+ Add data source</button>}
          </div>

          {error && <div className="admin-card" style={{ padding: 16, color: '#F97066', marginBottom: 14 }}>{error}</div>}

          {/* Wizard */}
          {wizardOpen && meta && (
            <section className="admin-card" style={{ padding: 18, marginBottom: 18 }}>
              <div style={{ display: 'flex', gap: 14, marginBottom: 14, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <span style={{ fontWeight: step === 1 ? 700 : 400, color: step === 1 ? 'var(--text-primary)' : undefined }}>1 · Type</span>
                <span>→</span>
                <span style={{ fontWeight: step === 2 ? 700 : 400, color: step === 2 ? 'var(--text-primary)' : undefined }}>2 · Configure</span>
                <span>→</span>
                <span style={{ fontWeight: step === 3 ? 700 : 400, color: step === 3 ? 'var(--text-primary)' : undefined }}>3 · Review</span>
                <span style={{ flex: 1 }} />
                <button type="button" style={btnS} onClick={resetWizard}>Cancel</button>
              </div>

              {step === 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Choose what to connect for <strong>{FABRIC_LABEL[fabric]}</strong>:</div>
                  {typesByGroup.map(([group, types]) => (
                    <div key={group}>
                      <div style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.04em', opacity: .7, marginBottom: 6 }}>{group}</div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {types.map((t) => (
                          <button key={t.kind} type="button" onClick={() => { setPickKind(t.kind); setName(t.label); setStep(2); }}
                            style={{ fontSize: 13, padding: '8px 12px', borderRadius: 9, cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'var(--glass)', color: 'var(--text-secondary)' }}>
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {step === 2 && pickedType && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 620 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>Name</span>
                    <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder={pickedType.label} />
                  </label>
                  {pickedType.fields.map((f) => (
                    <label key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>{f.label}{f.required ? ' *' : ''} {f.secret ? <span style={{ color: '#9A6700', fontWeight: 500 }}>· secret</span> : null}</span>
                      <input style={inputStyle} type={f.secret ? 'password' : (f.type === 'number' ? 'number' : 'text')} autoComplete="off"
                        placeholder={f.placeholder ?? ''} value={values[f.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
                    </label>
                  ))}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" style={btnS} onClick={() => setStep(1)}>Back</button>
                    <button type="button" style={btnP} onClick={() => setStep(3)}>Review</button>
                  </div>
                </div>
              )}

              {step === 3 && pickedType && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 620 }}>
                  <div style={{ fontSize: 13 }}><strong>{name || pickedType.label}</strong> · <code>{pickedType.kind}</code> · {FABRIC_LABEL[fabric]}</div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-secondary)' }}>
                    {pickedType.fields.filter((f) => (values[f.key] ?? '').trim()).map((f) => (
                      <li key={f.key}>{f.label}: {f.secret ? '•••••• (encrypted)' : values[f.key]}</li>
                    ))}
                  </ul>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" style={btnS} onClick={() => setStep(2)}>Back</button>
                    <button type="button" style={btnP} disabled={busy} onClick={finishWizard}>{busy ? 'Saving…' : 'Add data source'}</button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Existing data sources for the fabric */}
          {loading ? (
            <div className="admin-card" style={{ padding: 18 }}>Loading…</div>
          ) : sources.length === 0 ? (
            <div className="admin-card" style={{ padding: 18, color: 'var(--text-secondary)' }}>No data sources for {FABRIC_LABEL[fabric]} yet — add one above.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {sources.map((src) => (
                <section key={src.id} className="admin-card" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 15 }}>{src.name}</h2>
                    <code style={{ fontSize: 11.5 }}>{src.kind}</code>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: src.status === 'active' ? '#067647' : '#B42318' }}>{src.status}</span>
                    {src.system && <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: 'rgba(99,102,241,.12)', color: '#6366F1' }}>provisioned · read-only</span>}
                    <span style={{ flex: 1 }} />
                    {!src.system && <button type="button" style={btnS} onClick={() => toggleStatus(src)}>{src.status === 'active' ? 'Disable' : 'Enable'}</button>}
                    {!src.system && <button type="button" style={btnS} onClick={() => remove(src)}>Remove</button>}
                  </div>
                  {src.system && (
                    <p style={{ margin: '0 0 10px', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      The fabric&apos;s own database, provisioned at deploy. Shown here so you can see the live connection; credentials are masked and can&apos;t be edited from the console.
                    </p>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {src.system ? (
                      // Provisioned source: show its connection info read-only (values from config).
                      src.config.map((c) => (
                        <div key={c.key} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                          <div style={{ flex: '1 1 160px', minWidth: 140, fontSize: 12.5, fontWeight: 600, textTransform: 'capitalize' }}>{c.key}{c.secret ? ' ·secret' : ''}</div>
                          <code style={{ flex: '1 1 240px', minWidth: 200, fontSize: 12.5, color: '#1f2937', background: '#F2F4F7', padding: '7px 10px', borderRadius: 8 }}>{c.value || '—'}</code>
                        </div>
                      ))
                    ) : (
                      (src.type?.fields ?? src.config.map((c) => ({ key: c.key, label: c.key, secret: c.secret, type: 'text' as const, placeholder: '' }))).map((f) => {
                        const entry = src.config.find((c) => c.key === f.key);
                        const dk = `${src.id}.${f.key}`;
                        return (
                          <div key={f.key} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{ flex: '1 1 220px', minWidth: 200 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{f.label}{f.secret ? ' ·secret' : ''}</div>
                              <div style={{ fontSize: 11, color: entry?.set ? '#067647' : '#98A2B3' }}>{entry?.set ? 'Configured' : 'Not set'}</div>
                            </div>
                            <input style={{ ...inputStyle, flex: '1 1 240px', minWidth: 200 }} type={f.secret ? 'password' : (f.type === 'number' ? 'number' : 'text')} autoComplete="off"
                              placeholder={entry?.set ? '•••••• (enter new value to replace)' : (f.placeholder ?? 'Enter value')}
                              value={drafts[dk] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [dk]: e.target.value }))} />
                            <button type="button" style={btnS} disabled={busy} onClick={() => saveField(src, f.key)}>Save</button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}
          {msg && <div style={{ marginTop: 12, fontSize: 13, color: msg.includes('Could not') ? '#F97066' : '#067647' }}>{msg}</div>}
        </>
      )}
    </main>
  );
}
