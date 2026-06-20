// Generates docs/anvaya-entity-model.html — the OneFabric entity model for the Information
// Library: every catalogued entity (separate per country where the document differs), its
// fields (type/control/sensitivity/jurisdiction), and the platform relationships. Built
// straight from info-catalog so it never drifts from the code.
//
//   pnpm exec tsx tools/entity-model/generate.ts

import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CatalogEntity, CatalogField, RegionCode } from '@anvaya/contracts';
import { INFO_LIBRARY } from '../../apps/web/src/lib/info-library';
import { isJurisdictionalType } from '../../apps/web/src/lib/record-fields';
import { infoLibraryEntities, infoLibraryFields } from '../../apps/web/src/lib/info-catalog';

const REGIONS: RegionCode[] = ['IN', 'UK', 'US'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// category label for a type id
const CATEGORY: Record<string, string> = {};
for (const c of INFO_LIBRARY) for (const t of c.types) CATEGORY[t.id] = c.label;

// Collect unique entities (jurisdictional types yield one per country) + their fields.
interface Row { entity: CatalogEntity; fields: CatalogField[]; region: RegionCode }
const byId = new Map<string, Row>();
for (const region of REGIONS) {
  for (const e of infoLibraryEntities(region)) {
    if (byId.has(e.id)) continue;
    byId.set(e.id, { entity: e, fields: infoLibraryFields(e.id, region), region });
  }
}
const rows = [...byId.values()].sort((a, b) =>
  (CATEGORY[a.entity.name] ?? '').localeCompare(CATEGORY[b.entity.name] ?? '') || a.entity.displayName.localeCompare(b.entity.displayName));

const SEC_COLOR: Record<string, string> = { public: '#64748b', personal: '#2563eb', confidential: '#d97706', secret: '#dc2626', sensitive: '#dc2626' };

const mermaid = `erDiagram
  ORGANISATION ||--o{ CIRCLE : owns
  CIRCLE ||--o{ PERSON : has
  CIRCLE ||--o{ MEMBERSHIP : grants
  PERSON ||--o{ MEMBERSHIP : in
  CIRCLE ||--o{ RECORD : files
  PERSON ||--o{ RECORD : concerns
  RECORD ||--o{ RECORD_FILE : "scan/photo"
  CATALOG_ENTITY ||--o{ CATALOG_FIELD : defines
  CATALOG_ENTITY ||--o{ RECORD : "instance of"
  DATA_SOURCE ||--o{ CATALOG_ENTITY : catalogues
  USER ||--o{ USER_ACCOUNT : "switches between"
  USER_ACCOUNT }o--|| CIRCLE : "points to"
  RECORD {
    string id PK
    string entity_id FK
    string circle_id FK
    string type
    string country
    string zone
    jsonb data "encrypted at rest"
  }
  CATALOG_ENTITY {
    string id PK
    string name
    string display_name
    string data_source_id FK
    string default_classification
  }
  CATALOG_FIELD {
    string id PK
    string entity_id FK
    string name
    string data_type
    string control_type
    string classification
    string jurisdiction
  }`;

const entitySections = rows.map((r) => {
  const isCountry = Boolean(r.entity.parentId);
  const isBase = isJurisdictionalType(r.entity.name) && !isCountry;
  const badge = isCountry
    ? `<span class="jbadge">inherits ${esc(r.entity.parentId ?? '')}</span>`
    : isBase ? '<span class="jbadge">base entity</span>' : '';
  const head = `<h3>${esc(r.entity.displayName)} <span class="eid">${esc(r.entity.id)}</span>${badge}</h3>
    <div class="meta">${esc(CATEGORY[r.entity.name] ?? '—')} · ${r.fields.length} fields · default ${esc(r.entity.defaultClassification.securityLevel)}</div>`;
  const fieldRows = r.fields.map((f) => `<tr>
      <td><b>${esc(f.displayName)}</b><br><span class="fname">${esc(f.name)}</span></td>
      <td><code>${esc(f.dataType)}</code></td>
      <td><code>${esc(f.controlType ?? '')}</code></td>
      <td><span class="sec" style="background:${SEC_COLOR[f.classification.securityLevel] ?? '#64748b'}">${esc(f.classification.securityLevel)}</span></td>
      <td>${esc(f.jurisdiction ?? '—')}</td>
    </tr>`).join('');
  return `<section class="entity">${head}
    <table class="fields"><thead><tr><th>Field</th><th>Data type</th><th>Control</th><th>Sensitivity</th><th>Jurisdiction</th></tr></thead>
    <tbody>${fieldRows}</tbody></table></section>`;
}).join('\n');

const catalogIndex = rows.map((r) =>
  `<tr><td><b>${esc(r.entity.displayName)}</b></td><td>${esc(CATEGORY[r.entity.name] ?? '—')}</td><td><code>${esc(r.entity.id)}</code></td><td style="text-align:right">${r.fields.length}</td><td>${r.entity.parentId ? `inherits ${esc(r.entity.parentId)}` : (isJurisdictionalType(r.entity.name) ? 'base' : '—')}</td></tr>`,
).join('');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Anvaya — Information Library entity model</title>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"></script>
<script>mermaid.initialize({startOnLoad:true, theme:'neutral'});</script>
<style>
  :root{--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;--bg:#f8fafc}
  *{box-sizing:border-box} body{margin:0;font:14px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink);background:var(--bg)}
  .wrap{max-width:1080px;margin:0 auto;padding:32px 22px 80px}
  h1{font-size:26px;margin:0 0 4px} .lead{color:var(--muted);margin:0 0 26px;max-width:760px}
  h2{font-size:18px;margin:34px 0 10px;padding-top:14px;border-top:1px solid var(--line)}
  .card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:18px;box-shadow:0 1px 2px rgba(16,24,40,.04)}
  table{border-collapse:collapse;width:100%;font-size:13px} th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
  th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
  code{font:12px ui-monospace,Menlo,monospace;background:#f1f5f9;padding:1px 6px;border-radius:5px}
  .entity{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-bottom:14px}
  .entity h3{margin:0;font-size:15px} .eid{font:11px ui-monospace,monospace;color:var(--muted);font-weight:400;margin-left:8px}
  .jbadge{font-size:10.5px;font-weight:700;color:#3730a3;background:#e0e7ff;border-radius:999px;padding:2px 8px;margin-left:8px;text-transform:uppercase;letter-spacing:.04em}
  .meta{color:var(--muted);font-size:12px;margin:3px 0 10px} .fname{font:11px ui-monospace,monospace;color:var(--muted)}
  .sec{color:#fff;border-radius:999px;padding:1px 9px;font-size:11px;font-weight:700}
  .grid{columns:2;column-gap:14px} @media(max-width:760px){.grid{columns:1}}
</style></head><body><div class="wrap">
<h1>Anvaya — Information Library entity model</h1>
<p class="lead">Each record type is catalogued in OneFabric as its own <b>entity</b> with typed,
jurisdiction-aware <b>fields</b>. Documents whose official form differs by country (passport,
driving licence, vehicle registration, bank account, certificates, MOT/PUC, birth certificate,
visa) are catalogued as a <b>separate entity per country</b>. Uniform documents share one entity.
Generated from the live catalog — ${rows.length} entities.</p>

<h2>Relationships</h2>
<div class="card"><pre class="mermaid">${mermaid}</pre></div>

<h2>Entity catalog (${rows.length})</h2>
<div class="card"><table><thead><tr><th>Entity</th><th>Category</th><th>Catalog id</th><th style="text-align:right">Fields</th><th>Inheritance</th></tr></thead>
<tbody>${catalogIndex}</tbody></table></div>

<h2>Entities &amp; fields</h2>
${entitySections}
</div></body></html>`;

mkdirSync(resolve(process.cwd(), 'docs'), { recursive: true });
const out = resolve(process.cwd(), 'docs/anvaya-entity-model.html');
writeFileSync(out, html);
console.log(`wrote ${out} — ${rows.length} entities, ${rows.reduce((n, r) => n + r.fields.length, 0)} fields`);
