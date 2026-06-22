// PERMANENT GUARDRAIL — the family app must use the OneFabric control library.
//
// Every data-entry field in the family app must render through the control library
// (LibraryField / MetadataField + ui-web controls), NEVER a raw <input>/<select>/<textarea>.
// This script fails the build if a raw form element appears in the guarded surfaces.
//
// It is a RATCHET: brand-new code can never introduce a raw control, and already-migrated
// surfaces (e.g. My Profile) can never regress. A small ALLOWLIST holds the known-legacy
// files still to be migrated — that list may only SHRINK. Remove a file from it once its
// fields go through the control library. See backlog UI-007.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['src/app/app', 'src/app/(family)', 'src/components/family'];
const BANNED = /<\s*(input|select|textarea)[\s/>]/;
// Utility inputs that are NOT record data-entry (search filters, confirmation codes) may opt
// out by adding `data-util` to the element. The mandate covers record/catalog fields — those
// must still render through the control library; this only exempts plumbing inputs.
const EXEMPT = /data-util/;

// Known-legacy files awaiting migration to the control library. SHRINK ONLY — do not add.
const ALLOWLIST = new Set([
  'src/app/app/settings/page.tsx',
  'src/app/(family)/signup/page.tsx',
  'src/app/(family)/login/page.tsx',
  'src/components/family/InfoTree.tsx',
  'src/components/family/AccountSwitcher.tsx',
  'src/components/family/SectionForm.tsx',
  'src/components/family/steps/PersonalStep.tsx',
  'src/components/family/steps/FamilyStep.tsx',
]);

const isComment = (line) => {
  const t = line.trim();
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
};

const violations = [];
function walk(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!p.endsWith('.tsx')) continue;
    if (ALLOWLIST.has(p)) continue;
    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!isComment(line) && BANNED.test(line) && !EXEMPT.test(line)) violations.push(`${p}:${i + 1}: ${line.trim()}`);
    });
  }
}
ROOTS.forEach(walk);

if (violations.length) {
  console.error('\n✖ Control-library guardrail: raw <input>/<select>/<textarea> are not allowed in the family app.');
  console.error('  Use the OneFabric control library (LibraryField / MetadataField + ui-web controls) instead.\n');
  console.error(violations.join('\n'));
  console.error('\n  If this is a known-legacy file mid-migration, that is the debt the ratchet is burning down — migrate it, do not add to the allowlist.\n');
  process.exit(1);
}
console.log('✓ Control-library guardrail: no raw form elements in the family app (outside the shrinking legacy allowlist).');
