// Server-side (API) upload enforcement — the authoritative gate. The OneFabric API
// calls this on every upload/ingest endpoint; the client-side control guard is only for
// instant feedback. Reuses the SAME central block list as the client (one source of
// truth in @anvaya/contracts), so the two can never disagree.
//
// "Protect at max": executables, scripts, installers and archives are always rejected.
// A field may narrow further via `accept`, but can never re-enable a blocked type.

import { isBlockedFile, blockedReason, fileExtension } from '@anvaya/contracts';

export interface UploadCandidate {
  name: string;
  /** Size in bytes (if known) — enforced against policy.maxBytes. */
  size?: number;
  /** Declared MIME type (if known) — checked against an `accept` allowlist. */
  mimeType?: string;
}

export interface UploadPolicy {
  /** Allowlist of extensions ('pdf') and/or MIME globs ('image/*'); empty = any non-blocked. */
  accept?: string[];
  /** Maximum size per file in bytes. */
  maxBytes?: number;
}

export interface UploadCheck {
  name: string;
  ok: boolean;
  reason?: string;
}

function matchesAccept(file: UploadCandidate, accept: string[]): boolean {
  const ext = fileExtension(file.name);
  const mime = (file.mimeType ?? '').toLowerCase();
  return accept.some((rule) => {
    const r = rule.trim().toLowerCase();
    if (!r) return false;
    if (r.startsWith('.')) return r.slice(1) === ext; // '.pdf'
    if (r.endsWith('/*')) return mime.startsWith(r.slice(0, -1)); // 'image/*'
    if (r.includes('/')) return mime === r; // exact MIME
    return r === ext; // bare extension
  });
}

/** Check one file. Block list wins over everything; then size; then the accept allowlist. */
export function checkUpload(file: UploadCandidate, policy: UploadPolicy = {}): UploadCheck {
  if (isBlockedFile(file.name)) return { name: file.name, ok: false, reason: blockedReason(file.name) };
  if (policy.maxBytes !== undefined && file.size !== undefined && file.size > policy.maxBytes) {
    return { name: file.name, ok: false, reason: `File exceeds the ${policy.maxBytes}-byte limit` };
  }
  if (policy.accept?.length && !matchesAccept(file, policy.accept)) {
    return { name: file.name, ok: false, reason: `File type not allowed for this field` };
  }
  return { name: file.name, ok: true };
}

export function checkUploads(files: UploadCandidate[], policy?: UploadPolicy): UploadCheck[] {
  return files.map((f) => checkUpload(f, policy));
}

/** Throwing guard for API handlers: rejects the whole batch if any file is disallowed. */
export function assertUploadsAllowed(files: UploadCandidate[], policy?: UploadPolicy): void {
  const bad = checkUploads(files, policy).filter((c) => !c.ok);
  if (bad.length) {
    throw new Error(`Upload rejected: ${bad.map((b) => `${b.name} — ${b.reason}`).join('; ')}`);
  }
}
