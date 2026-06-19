// Minimal signed session token (HMAC) — no external session lib. The cookie holds
// `<userId>.<sig>`; the signature binds it to SESSION_SECRET so it can't be forged.
// Stateless; suitable for MVP. Rotate the secret to invalidate all sessions.

import { createHmac, timingSafeEqual } from 'node:crypto';

export function signSession(userId: string, secret: string): string {
  const sig = createHmac('sha256', secret).update(userId).digest('base64url');
  return `${userId}.${sig}`;
}

export function verifySession(token: string | undefined, secret: string): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const userId = token.slice(0, dot);
  const expected = createHmac('sha256', secret).update(userId).digest('base64url');
  const got = token.slice(dot + 1);
  if (got.length !== expected.length) return null;
  try {
    return timingSafeEqual(Buffer.from(got), Buffer.from(expected)) ? userId : null;
  } catch {
    return null;
  }
}

export interface SessionParts { userId: string; region: string; circleId?: string }

/**
 * Parse a session payload `userId:region[:circleId]`. The circleId (the ACTIVE account
 * a multi-account login is currently using) is optional so legacy two-part cookies still
 * verify. Ids don't contain ':', so region/circleId are taken from the right.
 */
export function parseSessionPayload(payload: string | null): SessionParts | null {
  if (!payload) return null;
  const parts = payload.split(':');
  if (parts.length < 2) return null;
  if (parts.length === 2) return { userId: parts[0]!, region: parts[1]! };
  const circleId = parts[parts.length - 1]!;
  const region = parts[parts.length - 2]!;
  const userId = parts.slice(0, parts.length - 2).join(':');
  return { userId, region, circleId };
}
