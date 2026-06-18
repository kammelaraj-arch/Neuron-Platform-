// Central file-safety policy — the one list of file types Anvaya NEVER accepts:
// executables, scripts, installers, disk images, and archives (which can smuggle the
// former). Enforced in the upload control for instant feedback AND — authoritatively —
// server-side on ingest (the client guard is convenience; the server is the gate).
//
// "Protect at max": default-deny these categories everywhere. A field may further
// narrow what's allowed via an `accept` allowlist, but can never re-enable these.

export const BLOCKED_EXTENSIONS: readonly string[] = [
  // Executables / installers / system
  'exe', 'dll', 'com', 'scr', 'msi', 'msp', 'cpl', 'gadget', 'lnk', 'reg', 'sys', 'drv',
  'app', 'apk', 'ipa', 'deb', 'rpm', 'dmg', 'pkg', 'bin', 'run', 'appimage',
  // Scripts / shells / macros
  'bat', 'cmd', 'sh', 'bash', 'zsh', 'ksh', 'ps1', 'psm1', 'vbs', 'vbe', 'js', 'mjs',
  'jse', 'wsf', 'wsh', 'hta', 'jar', 'py', 'pl', 'rb', 'php',
  'docm', 'xlsm', 'pptm', 'dotm', 'xlam',
  // Archives (can carry any of the above past a naive filter)
  'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'z', 'cab', 'iso', 'ace', 'arj', 'lzh',
] as const;

/** Lower-cased extension (without the dot), or '' if none. */
export function fileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name; // strip any path (folder uploads)
  const i = base.lastIndexOf('.');
  return i > 0 ? base.slice(i + 1).toLowerCase() : '';
}

/** True if the file's type is on the central block list (always denied). */
export function isBlockedFile(name: string): boolean {
  return BLOCKED_EXTENSIONS.includes(fileExtension(name));
}

/** Human reason for a block, for inline UI messaging. */
export function blockedReason(name: string): string {
  const ext = fileExtension(name);
  return ext ? `.${ext} files aren’t allowed (executable/archive types are blocked)` : 'This file type isn’t allowed';
}
