#!/usr/bin/env node
// Safety net for the deployed API bundle: iconv-lite's dynamically-required `encodings/` dir (used
// by imapflow -> libmime -> iconv-lite) can be dropped by some `pnpm deploy` versions, which would
// crash the API at startup. This copies a known-good `encodings/` into any bundle copy that's
// missing it. It NEVER throws/fails the build — the API also lazy-loads imapflow, so this is purely
// to make the optional IMAP connector work.
//
// Usage: node infra/scripts/repair-bundle.cjs <bundleDir>

const fs = require('fs');
const path = require('path');

const bundle = process.argv[2] || 'deploy-pkg/anvaya-api';

function iconvDirs(pnpmRoot) {
  if (!fs.existsSync(pnpmRoot)) return [];
  return fs
    .readdirSync(pnpmRoot)
    .filter((d) => d.startsWith('iconv-lite@'))
    .map((d) => path.join(pnpmRoot, d, 'node_modules/iconv-lite'));
}

function hasEncodings(dir) {
  const enc = path.join(dir, 'encodings');
  try { return fs.existsSync(enc) && fs.readdirSync(enc).length > 0; } catch { return false; }
}

try {
  const bundlePnpm = path.join(bundle, 'node_modules/.pnpm');
  const targets = iconvDirs(bundlePnpm);

  // Prefer a complete encodings/ from the bundle itself; else from the repo's own install.
  let source = targets.find(hasEncodings);
  if (!source) source = iconvDirs(path.join(process.cwd(), 'node_modules/.pnpm')).find(hasEncodings);
  if (!source) { console.log('repair-bundle: no source iconv-lite/encodings found — skipping'); process.exit(0); }

  const srcEnc = path.join(source, 'encodings');
  let fixed = 0;
  for (const t of targets) {
    if (hasEncodings(t)) continue;
    fs.cpSync(srcEnc, path.join(t, 'encodings'), { recursive: true });
    fixed++;
  }
  console.log(`repair-bundle: iconv-lite/encodings ensured (repaired ${fixed} of ${targets.length})`);
} catch (e) {
  // Never fail the build for the safety net; lazy-loading already keeps the API booting.
  console.log('repair-bundle: skipped (' + (e && e.message ? e.message : e) + ')');
}
process.exit(0);
