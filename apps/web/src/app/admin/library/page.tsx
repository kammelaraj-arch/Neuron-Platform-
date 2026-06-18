'use client';

// Control Library — the armed, metadata-driven controls. Each field is rendered as a
// live SensitivityField (border tier + label + masked/redacted value + the (i)
// provenance popover + audit + PIN step-up) ALONGSIDE an inspector panel exposing its
// full Control Contract: sensitivity, validation/regex, formatting, data-source
// binding, permissions and provenance. Demonstration data only (see ./demo.ts).

import { useState, useMemo } from 'react';
import type { ReactNode } from 'react';
import {
  ThemeProvider,
  PermissionBadge,
  AuditBadge,
  DataGrid,
  type GridThemeName,
} from '@anvaya/ui-web';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import { securityLevelToTier } from '@anvaya/design-tokens';
import {
  buildDemoFields,
  type DemoField,
  demoPermissionFull,
  demoPermissionViewOnly,
  demoPermissionStepUp,
  demoPeopleSource,
  demoDocumentsSource,
} from './demo';

const LOCALES: { code: string; label: string; dir: 'ltr' | 'rtl' }[] = [
  { code: 'en-IN', label: 'English', dir: 'ltr' },
  { code: 'hi-IN', label: 'हिन्दी', dir: 'ltr' },
  { code: 'ta-IN', label: 'தமிழ்', dir: 'ltr' },
  { code: 'ur-IN', label: 'اردو', dir: 'rtl' },
];

const JURISDICTIONS: { code: 'IN' | 'UK' | 'US'; label: string }[] = [
  { code: 'IN', label: '🇮🇳 India' },
  { code: 'UK', label: '🇬🇧 UK' },
  { code: 'US', label: '🇺🇸 USA' },
];

// --- Rich grid cell renderers (the visual vocabulary: pills, bars, heatmaps) -------
const STATUS_TONE: Record<string, { fg: string; bg: string }> = {
  verified: { fg: '#1B7A3D', bg: 'rgba(27,122,61,0.12)' },
  pending: { fg: '#9A6700', bg: 'rgba(154,103,0,0.13)' },
  unverified: { fg: '#B11F1F', bg: 'rgba(177,31,31,0.11)' },
};
function statusPill(status: string): ReactNode {
  const t = STATUS_TONE[status] ?? { fg: '#5B6472', bg: 'rgba(91,100,114,0.12)' };
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return <span className="anv-pill" style={{ color: t.fg, background: t.bg }}><span className="dot" />{label}</span>;
}
function progressBar(pct: number): ReactNode {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <span className="anv-bar">
      <span className="track"><span className="fill" style={{ width: `${v}%` }} /></span>
      <span className="pct">{v}%</span>
    </span>
  );
}
function heat(value: number, max: number): ReactNode {
  const f = max > 0 ? value / max : 0;
  return <span className="anv-heat" style={{ background: `color-mix(in srgb, var(--g-accent) ${Math.round(8 + f * 42)}%, transparent)` }}>{value.toLocaleString()}</span>;
}

const GRID_THEMES: { name: GridThemeName; label: string }[] = [
  { name: 'light', label: 'Light' },
  { name: 'cloud', label: 'Cloud' },
  { name: 'mint', label: 'Mint' },
  { name: 'violet', label: 'Violet' },
  { name: 'graphite', label: 'Graphite' },
];

function DataGridDemo() {
  // The switcher literally swaps the data source — same grid, paging/sort/search intact.
  const [src, setSrc] = useState<'people' | 'documents'>('people');
  const [theme, setTheme] = useState<GridThemeName>('light');
  const maxRecords = useMemo(() => Math.max(...demoPeopleSource.rows.map((r) => r.records)), []);

  return (
    <div>
      <div style={{ display: 'flex', gap: 14, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {(['people', 'documents'] as const).map((s) => (
            <button key={s} type="button" onClick={() => setSrc(s)}
              style={{ fontSize: 13, padding: '6px 12px', borderRadius: 8, border: '1px solid var(--glass-border)', background: src === s ? 'var(--accent)' : 'var(--glass)', color: src === s ? '#fff' : 'var(--text-secondary)', cursor: 'pointer' }}>
              {s === 'people' ? 'People source' : 'Documents source'}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Colour theme:</span>
          {GRID_THEMES.map((t) => (
            <button key={t.name} type="button" onClick={() => setTheme(t.name)}
              style={{ fontSize: 12.5, padding: '5px 11px', borderRadius: 8, border: `1px solid ${theme === t.name ? 'var(--accent)' : 'var(--glass-border)'}`, background: theme === t.name ? 'var(--accent)' : 'var(--glass)', color: theme === t.name ? '#fff' : 'var(--text-secondary)', cursor: 'pointer' }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {src === 'people' ? (
        <DataGrid
          source={demoPeopleSource}
          title="Family members"
          theme={theme}
          pageSize={5}
          searchPlaceholder="Search people…"
          selection="multi"
          cellRenderers={{
            status: (r) => statusPill(r.status),
            assurance: (r) => progressBar(r.assurance),
            records: (r) => heat(r.records, maxRecords),
          }}
          pageSummary={(rows) => ({
            relationship: `${rows.length} on page`,
            records: <strong>{rows.reduce((s, r) => s + r.records, 0).toLocaleString()}</strong>,
          })}
          rowActions={[
            { label: 'Edit', icon: 'edit', onClick: () => {} },
            { label: 'Delete', icon: 'delete', onClick: () => {} },
          ]}
        />
      ) : (
        <DataGrid
          source={demoDocumentsSource}
          title="Documents"
          theme={theme}
          pageSize={5}
          searchPlaceholder="Search documents…"
          selection="single"
          cellRenderers={{ status: (r) => statusPill(r.status) }}
          rowActions={[{ label: 'View', icon: 'info', onClick: () => {} }]}
        />
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  if (v === null || v === undefined || v === '') return null;
  return (
    <div style={{ display: 'flex', gap: 10, padding: '3px 0', fontSize: 12.5 }}>
      <span style={{ color: '#8893A7', minWidth: 96, flexShrink: 0 }}>{k}</span>
      <span style={{ color: '#1B2740' }}>{v}</span>
    </div>
  );
}

function chip(text: string, tone: 'green' | 'amber' | 'red' | 'grey' = 'grey') {
  const tones = {
    green: { bg: '#E6F4EA', fg: '#1B7A3D' },
    amber: { bg: '#FCEFD6', fg: '#9A6700' },
    red: { bg: '#FBE3E3', fg: '#B11F1F' },
    grey: { bg: '#EEF1F6', fg: '#3A465F' },
  }[tone];
  return (
    <span key={text} style={{ background: tone === 'grey' ? tones.bg : tones.bg, color: tones.fg, borderRadius: 6, padding: '2px 7px', fontSize: 11.5, fontWeight: 600 }}>
      {text}
    </span>
  );
}

const tierTone = { standard: 'green', sensitive: 'amber', restricted: 'red' } as const;

function Inspector({ field }: { field: DemoField }) {
  const c = field.contract;
  const tier = securityLevelToTier[c.classification.securityLevel];
  const p = c.permissions;
  const grants = [
    p.canView && 'view',
    p.canEdit && 'edit',
    p.canShare && 'share',
    p.canExport && 'export',
  ].filter(Boolean) as string[];

  return (
    <div style={{ flex: 1, minWidth: 260, fontSize: 12.5 }}>
      <Row k="Control type" v={<code>{c.controlType}</code>} />
      <Row
        k="Sensitivity"
        v={
          <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {chip(tier, tierTone[tier])}
            {chip(c.classification.securityLevel)}
            {chip(`scope: ${c.classification.scope}`)}
            {chip(`retain: ${c.classification.retention}`)}
          </span>
        }
      />
      <Row
        k="Binding"
        v={
          <code>
            {field.binding.source} · {field.binding.entity}.{field.binding.field}
          </code>
        }
      />
      <Row
        k="Validation"
        v={
          c.validation.length
            ? c.validation.map((r) => (
                <div key={r.ruleId} style={{ marginBottom: 2 }}>
                  {r.regex ? <code>{r.regex}</code> : null}
                  {r.required ? chip('required') : null}
                  {r.maxLength ? chip(`max ${r.maxLength}`) : null}
                  {r.jurisdictionCode ? chip(r.jurisdictionCode) : null}
                </div>
              ))
            : '—'
        }
      />
      <Row
        k="Format"
        v={
          c.formatting.dateFormat ??
          (c.formatting.partialMask ? `partial mask '${c.formatting.maskChar ?? '*'}'` : '—')
        }
      />
      <Row
        k="Permissions"
        v={
          <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {grants.length ? grants.map((g) => chip(g, 'green')) : chip('no view', 'red')}
            {p.requiresStepUp ? chip(`step-up: ${p.requiredRevealMethod}`, 'amber') : null}
          </span>
        }
      />
      <Row
        k="Provenance"
        v={
          <span>
            {c.provenance.sourceDocumentId ? <code>{c.provenance.sourceDocumentId}</code> : 'unsourced'} ·{' '}
            {chip(c.verificationState, c.verificationState === 'verified' ? 'green' : 'grey')}
            {c.assuranceLevel ? ` ${Math.round(c.assuranceLevel * 100)}%` : ''}
          </span>
        }
      />
      <Row k="Jurisdiction" v={`${c.jurisdiction.code} · ${c.jurisdiction.privacyRegime}`} />
      <Row
        k="Address"
        v={<code>{c.binding.entityId}.{c.binding.fieldId}{c.binding.recordId ? ` · ${c.binding.recordId}` : ''}</code>}
      />
    </div>
  );
}

export default function LibraryPage() {
  const registry = useMemo(() => createDefaultRegistry(), []);
  const [locale, setLocale] = useState('en-IN');
  const [jur, setJur] = useState<'IN' | 'UK' | 'US'>('IN');
  const active = LOCALES.find((l) => l.code === locale) ?? LOCALES[0]!;
  const fields = useMemo(() => buildDemoFields(active.code, active.dir, jur), [active.code, active.dir, jur]);
  return (
    <main>
      <h1 className="admin-h1">Control Library</h1>
      <p className="admin-lead">
        The <strong>armed, metadata-driven controls</strong> Anvaya uses — not plain inputs.
        Every control carries its Control Contract: sensitivity tier, validation/regex, format,
        a provenance <em>(i)</em> info icon, data-source binding, permissions and audit. The
        control only ever renders the server&apos;s decision (logic lives in{' '}
        <code>@anvaya/ui-core</code>).
      </p>
      <p className="admin-note">
        Demonstration data only — not real records. Click <em>(i)</em> for provenance; reveal a
        masked value (PIN step-up). Labels &amp; messages localize from field metadata; the
        Postal code &amp; National ID fields take their label/format/regex from the central
        OneFabric <strong>Jurisdiction RuleSet</strong> — switch country to see PIN ↔ Postcode ↔ ZIP.
      </p>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        {JURISDICTIONS.map((j) => (
          <button
            key={j.code}
            type="button"
            onClick={() => setJur(j.code)}
            style={{
              fontSize: 13,
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--glass-border)',
              background: j.code === jur ? 'var(--accent-2)' : 'var(--glass)',
              color: j.code === jur ? '#fff' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            {j.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {LOCALES.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={() => setLocale(l.code)}
            style={{
              fontSize: 13,
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--glass-border)',
              background: l.code === locale ? 'var(--accent)' : 'var(--glass)',
              color: l.code === locale ? '#fff' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            {l.label}
          </button>
        ))}
      </div>

      <ThemeProvider>
        <div style={{ display: 'grid', gap: 14 }} dir={active.dir}>
          {fields.map((field) => {
            const fieldTier = securityLevelToTier[field.contract.classification.securityLevel];
            const accent = { standard: '#1B7A3D', sensitive: '#D9A406', restricted: '#B11F1F' }[fieldTier];
            return (
            <div
              key={field.contract.fieldName}
              className="anv-field-card"
              style={{
                ['--anv-accent' as string]: accent,
                display: 'flex',
                gap: 22,
                flexWrap: 'wrap',
                alignItems: 'flex-start',
              }}
            >
              <div style={{ flex: '1 1 280px', minWidth: 240, maxWidth: 360 }}>
                <MetadataField
                  contract={field.contract}
                  registry={registry}
                  circleId="demo_family"
                  whoCanSee="Family owners and admins"
                  auditHref="#"
                />
              </div>
              <Inspector field={field} />
            </div>
            );
          })}
        </div>

        <h2 className="admin-section-title">Data grid — paging, sorting &amp; search (just change the data source)</h2>
        <p className="admin-note" style={{ marginTop: -6 }}>
          The universal multi-record control: sort, search, paging by default; row selection
          (multi on People, single on Documents), per-row action buttons, and a table⇄list toggle
          that auto-switches to cards on small screens. Swap the data source with the buttons below.
        </p>
        <DataGridDemo />

        <h2 className="admin-section-title">Permission &amp; audit badges</h2>
        <div style={{ background: '#FFFFFF', borderRadius: 14, padding: 18, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <PermissionBadge permissions={demoPermissionFull} />
          <PermissionBadge permissions={demoPermissionViewOnly} />
          <PermissionBadge permissions={demoPermissionStepUp} />
          <AuditBadge />
        </div>
      </ThemeProvider>
    </main>
  );
}
