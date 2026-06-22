// Brute-force lockout — per-key failed-attempt tracking with a temporary lock. Used for login
// (key = email) and the Security PIN verify (key = 'pin'), so password/PIN guessing is stopped
// after a few failures regardless of source IP. In-memory per process (paired with the per-IP
// rate limiter); a clustered deployment would back this with a shared store.

interface Attempt { fails: number; until: number }
const attempts = new Map<string, Attempt>();
const MAX_FAILS = 6;
const LOCK_MS = 15 * 60_000; // 15 minutes
const WINDOW_MS = 15 * 60_000;

/** True if the key is currently locked out. */
export function isLocked(key: string): boolean {
  const a = attempts.get(key);
  return !!a && a.until > Date.now();
}

/** Record a failed attempt; locks the key once MAX_FAILS is reached within the window. */
export function recordFailure(key: string): void {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.until < now - WINDOW_MS) { attempts.set(key, { fails: 1, until: now + WINDOW_MS }); return; }
  a.fails += 1;
  a.until = a.fails >= MAX_FAILS ? now + LOCK_MS : now + WINDOW_MS;
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
}

/** Clear attempts after a success. */
export function clearAttempts(key: string): void { attempts.delete(key); }
