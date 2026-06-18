import { describe, it, expect } from 'vitest';
import { checkUpload, checkUploads, assertUploadsAllowed } from './file-policy';

describe('upload file-policy (API-level enforcement)', () => {
  it('blocks executables, scripts and archives regardless of policy', () => {
    for (const name of ['malware.exe', 'run.sh', 'macro.docm', 'bundle.zip', 'image.png.exe', 'archive.tar.gz']) {
      expect(checkUpload({ name }).ok).toBe(false);
    }
  });

  it('allows ordinary documents/images when not blocked', () => {
    expect(checkUpload({ name: 'passport.pdf' }).ok).toBe(true);
    expect(checkUpload({ name: 'photo.jpg' }).ok).toBe(true);
  });

  it('enforces an accept allowlist (extension and MIME glob) on top', () => {
    expect(checkUpload({ name: 'photo.jpg', mimeType: 'image/jpeg' }, { accept: ['image/*'] }).ok).toBe(true);
    expect(checkUpload({ name: 'notes.txt', mimeType: 'text/plain' }, { accept: ['image/*'] }).ok).toBe(false);
    expect(checkUpload({ name: 'doc.pdf' }, { accept: ['.pdf'] }).ok).toBe(true);
  });

  it('enforces a max size', () => {
    expect(checkUpload({ name: 'a.pdf', size: 2_000_000 }, { maxBytes: 1_000_000 }).ok).toBe(false);
    expect(checkUpload({ name: 'a.pdf', size: 500_000 }, { maxBytes: 1_000_000 }).ok).toBe(true);
  });

  it('a blocked type cannot be re-enabled via accept', () => {
    expect(checkUpload({ name: 'tool.exe' }, { accept: ['.exe'] }).ok).toBe(false);
  });

  it('assertUploadsAllowed throws listing the offending files', () => {
    expect(() => assertUploadsAllowed([{ name: 'ok.pdf' }, { name: 'bad.exe' }])).toThrow(/bad\.exe/);
    expect(() => assertUploadsAllowed([{ name: 'ok.pdf' }])).not.toThrow();
    expect(checkUploads([{ name: 'a.exe' }, { name: 'b.pdf' }]).filter((c) => c.ok)).toHaveLength(1);
  });
});
