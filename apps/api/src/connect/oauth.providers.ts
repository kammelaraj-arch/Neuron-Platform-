// Production OAuth providers for importing CONTACTS from external accounts — Google (People
// API) and Microsoft (Graph). Real authorization-code flow; tokens are exchanged server-side
// and never exposed to the browser. Everything is GATED on the operator supplying the OAuth
// app credentials (client id/secret) as env — with no credentials a provider reports
// `configured: false` and the UI shows a connect-your-keys state (never a fake import).
//
// Required env (per provider you want to enable):
//   GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET
//   MICROSOFT_OAUTH_CLIENT_ID / MICROSOFT_OAUTH_CLIENT_SECRET
//   OAUTH_REDIRECT_BASE  (public base of the API, e.g. https://api.anvaya.one)

import { createHmac, timingSafeEqual } from 'node:crypto';

export type ProviderId = 'google' | 'microsoft';

export interface OAuthProviderDef {
  id: ProviderId;
  label: string;
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
  contactsUrl: string;
}

const PROVIDERS: Record<ProviderId, OAuthProviderDef> = {
  google: {
    id: 'google',
    label: 'Google (Gmail) contacts',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['https://www.googleapis.com/auth/contacts.readonly'],
    contactsUrl: 'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=1000',
  },
  microsoft: {
    id: 'microsoft',
    label: 'Microsoft (Outlook) contacts',
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: ['Contacts.Read', 'offline_access', 'User.Read'],
    contactsUrl: 'https://graph.microsoft.com/v1.0/me/contacts?$top=500&$select=displayName,emailAddresses,homePhones,mobilePhone,businessPhones',
  },
};

export const PROVIDER_IDS: ProviderId[] = ['google', 'microsoft'];
export const isProviderId = (s: string): s is ProviderId => s === 'google' || s === 'microsoft';
export const providerDef = (id: ProviderId): OAuthProviderDef => PROVIDERS[id];

function clientCreds(id: ProviderId): { clientId: string; clientSecret: string } | null {
  const prefix = id === 'google' ? 'GOOGLE' : 'MICROSOFT';
  const clientId = process.env[`${prefix}_OAUTH_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_OAUTH_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const providerConfigured = (id: ProviderId): boolean => clientCreds(id) !== null;

export function redirectUri(id: ProviderId): string {
  const base = process.env.OAUTH_REDIRECT_BASE ?? 'https://api.anvaya.one';
  return `${base.replace(/\/$/, '')}/connect/${id}/callback`;
}

// --- CSRF-proof state: signed (HMAC) so the callback can't be forged, and bound to the user. ---
export function signState(id: ProviderId, userId: string, secret: string): string {
  const payload = `${id}:${userId}:${Date.now()}`;
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

export function verifyState(state: string | undefined, id: ProviderId, userId: string, secret: string): boolean {
  if (!state || !state.includes('.')) return false;
  const [b64, sig] = state.split('.');
  if (!b64 || !sig) return false;
  const payload = Buffer.from(b64, 'base64url').toString('utf8');
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  const [pid, puid, ts] = payload.split(':');
  if (pid !== id || puid !== userId) return false;
  // State is valid for 15 minutes.
  return Date.now() - Number(ts ?? 0) < 15 * 60 * 1000;
}

export function buildAuthUrl(id: ProviderId, state: string): string | null {
  const creds = clientCreds(id);
  if (!creds) return null;
  const def = providerDef(id);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: redirectUri(id),
    response_type: 'code',
    scope: def.scopes.join(' '),
    state,
    access_type: 'offline',
    prompt: 'consent',
  });
  return `${def.authUrl}?${params.toString()}`;
}

export interface TokenSet { accessToken: string; refreshToken?: string; expiresAt: number }

export async function exchangeCode(id: ProviderId, code: string): Promise<TokenSet | null> {
  const creds = clientCreds(id);
  if (!creds) return null;
  const def = providerDef(id);
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri(id),
  });
  return tokenRequest(def.tokenUrl, body);
}

export async function refreshAccess(id: ProviderId, refreshToken: string): Promise<TokenSet | null> {
  const creds = clientCreds(id);
  if (!creds) return null;
  const def = providerDef(id);
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  return tokenRequest(def.tokenUrl, body);
}

async function tokenRequest(url: string, body: URLSearchParams): Promise<TokenSet | null> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
    if (!json.access_token) return null;
    return {
      accessToken: json.access_token,
      ...(json.refresh_token ? { refreshToken: json.refresh_token } : {}),
      expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
    };
  } catch {
    return null;
  }
}

export interface ImportedContact { name?: string; emails: string[]; phones: string[] }

export async function fetchContacts(id: ProviderId, accessToken: string): Promise<ImportedContact[]> {
  const def = providerDef(id);
  try {
    const res = await fetch(def.contactsUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return [];
    const json = await res.json();
    return id === 'google' ? mapGoogle(json) : mapMicrosoft(json);
  } catch {
    return [];
  }
}

interface GooglePeople { connections?: Array<{ names?: { displayName?: string }[]; emailAddresses?: { value?: string }[]; phoneNumbers?: { value?: string }[] }> }
function mapGoogle(json: unknown): ImportedContact[] {
  const data = json as GooglePeople;
  return (data.connections ?? []).map((c) => ({
    ...(c.names?.[0]?.displayName ? { name: c.names[0].displayName } : {}),
    emails: (c.emailAddresses ?? []).map((e) => e.value).filter((v): v is string => !!v),
    phones: (c.phoneNumbers ?? []).map((p) => p.value).filter((v): v is string => !!v),
  }));
}

interface GraphContacts { value?: Array<{ displayName?: string; emailAddresses?: { address?: string }[]; homePhones?: string[]; businessPhones?: string[]; mobilePhone?: string }> }
function mapMicrosoft(json: unknown): ImportedContact[] {
  const data = json as GraphContacts;
  return (data.value ?? []).map((c) => ({
    ...(c.displayName ? { name: c.displayName } : {}),
    emails: (c.emailAddresses ?? []).map((e) => e.address).filter((v): v is string => !!v),
    phones: [...(c.homePhones ?? []), ...(c.businessPhones ?? []), ...(c.mobilePhone ? [c.mobilePhone] : [])],
  }));
}
