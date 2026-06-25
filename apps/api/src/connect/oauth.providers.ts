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
    label: 'Google (Gmail)',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    // gmail.modify = read + label/move/trash; gmail.send = send/reply/forward. Together they back
    // the full read+write mail client. (modify is a superset of readonly for our reads.) Changing
    // these scopes means existing connections must RE-CONSENT before send/modify works.
    scopes: [
      'https://www.googleapis.com/auth/contacts.readonly',
      'https://www.googleapis.com/auth/gmail.modify',
      'https://www.googleapis.com/auth/gmail.send',
    ],
    contactsUrl: 'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=1000',
  },
  microsoft: {
    id: 'microsoft',
    label: 'Microsoft (Outlook)',
    // /consumers/ = personal Microsoft accounts (Outlook.com/Hotmail/Live/MSN). The app is a
    // Consumer app and Anvaya connects personal mailboxes, so this matches the app audience and
    // avoids the /common/ "userAudience must be 'All'" rejection (AADSTS90023).
    authUrl: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
    // Mail.ReadWrite = read + move/delete; Mail.Send = send/reply/forward. Full mail client.
    // Changing scopes means existing connections must RE-CONSENT before send/modify works.
    scopes: ['Contacts.Read', 'Mail.ReadWrite', 'Mail.Send', 'offline_access', 'User.Read'],
    contactsUrl: 'https://graph.microsoft.com/v1.0/me/contacts?$top=500&$select=displayName,emailAddresses,homePhones,mobilePhone,businessPhones',
  },
};

export const PROVIDER_IDS: ProviderId[] = ['google', 'microsoft'];
export const isProviderId = (s: string): s is ProviderId => s === 'google' || s === 'microsoft';
export const providerDef = (id: ProviderId): OAuthProviderDef => PROVIDERS[id];

// Credentials are resolved by the controller from the admin-managed settings store (env is
// only a bootstrap fallback there) and passed in — these helpers never read env themselves.
export interface Creds { clientId: string; clientSecret: string }

export function redirectUri(id: ProviderId, base: string): string {
  // Use ONLY the origin of the configured base, so a misconfigured redirect_base that includes a
  // path (e.g. the full callback URL pasted in) can't double the path -> /connect/x/callback/connect/x/callback.
  let origin = base.replace(/\/+$/, '');
  try { origin = new URL(base).origin; } catch { /* not a full URL; keep the trimmed value */ }
  return `${origin}/connect/${id}/callback`;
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

export function buildAuthUrl(id: ProviderId, state: string, creds: Creds, base: string): string {
  const def = providerDef(id);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: redirectUri(id, base),
    response_type: 'code',
    scope: def.scopes.join(' '),
    state,
  });
  if (id === 'google') {
    // Google: access_type=offline + consent guarantee a refresh token; select_account lets the
    // user pick WHICH account (so a 2nd/3rd Gmail isn't silently reused). Google accepts the
    // two space-separated prompt values.
    params.set('access_type', 'offline');
    params.set('prompt', 'select_account consent');
  } else {
    // Microsoft only accepts a SINGLE prompt value (login|none|consent|select_account); a
    // space-separated pair errors with AADSTS90023. The refresh token comes from the
    // offline_access scope, so no access_type is needed.
    params.set('prompt', 'select_account');
  }
  return `${def.authUrl}?${params.toString()}`;
}

export interface TokenSet { accessToken: string; refreshToken?: string; expiresAt: number; scope?: string }

/** Whether a granted scope string includes send permission for the provider (so the UI can show
 *  "sending enabled" vs "read-only — reconnect"). Unknown/empty scope ⇒ false (old read-only token). */
export function scopeCanSend(id: ProviderId, scope: string | undefined): boolean {
  const s = (scope ?? '').toLowerCase();
  return id === 'google' ? s.includes('gmail.send') : s.includes('mail.send');
}

export async function exchangeCode(id: ProviderId, code: string, creds: Creds, base: string): Promise<TokenResult> {
  const def = providerDef(id);
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri(id, base),
  });
  return tokenRequest(def.tokenUrl, body);
}

export async function refreshAccess(id: ProviderId, refreshToken: string, creds: Creds): Promise<TokenSet | null> {
  const def = providerDef(id);
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  return (await tokenRequest(def.tokenUrl, body)).tokens;
}

export interface TokenResult { tokens: TokenSet | null; error: string | null }

async function tokenRequest(url: string, body: URLSearchParams): Promise<TokenResult> {
  try {
    // Timeout the token refresh too — a stalled refresh would otherwise hang the whole request
    // (e.g. opening a message) before any mail call even runs. tfetch is hoisted (fn declaration).
    const res = await tfetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    }, 12000);
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json() as { error?: string; error_description?: string }; detail = j.error_description || j.error || ''; } catch { /* non-JSON */ }
      return { tokens: null, error: `token endpoint ${res.status}${detail ? ': ' + detail : ''}` };
    }
    const json = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };
    if (!json.access_token) return { tokens: null, error: 'no access_token in token response' };
    return {
      tokens: {
        accessToken: json.access_token,
        ...(json.refresh_token ? { refreshToken: json.refresh_token } : {}),
        expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
        ...(json.scope ? { scope: json.scope } : {}),
      },
      error: null,
    };
  } catch (e) {
    return { tokens: null, error: `network: ${e instanceof Error ? e.message : 'request failed'}` };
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

// Identify WHICH account just connected (its email + display name), so a circle can hold several
// accounts of the same provider. Google: Gmail profile (works with gmail.readonly). MS: Graph /me.
export interface ConnectedAccount { email: string; name: string }
export async function fetchAccount(id: ProviderId, accessToken: string): Promise<ConnectedAccount | null> {
  try {
    if (id === 'google') {
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: auth(accessToken) });
      if (!r.ok) return null;
      const j = (await r.json()) as { emailAddress?: string };
      return j.emailAddress ? { email: j.emailAddress, name: j.emailAddress } : null;
    }
    const r = await fetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName', { headers: auth(accessToken) });
    if (!r.ok) return null;
    const j = (await r.json()) as { mail?: string; userPrincipalName?: string; displayName?: string };
    const email = j.mail || j.userPrincipalName;
    return email ? { email, name: j.displayName || email } : null;
  } catch {
    return null;
  }
}

// --- Mailbox read (recent message metadata only — never the full body) -------------------------
export interface MailMessage { id: string; from: string; subject: string; date: string; snippet: string; unread: boolean; classification?: 'focused' | 'other' }

// Outlook-style folders, mapped to each provider's own naming.
export type MailFolder = 'inbox' | 'sent' | 'drafts' | 'junk' | 'archive' | 'deleted';
export const MAIL_FOLDERS: MailFolder[] = ['inbox', 'sent', 'drafts', 'junk', 'archive', 'deleted'];
export const isMailFolder = (s: string): s is MailFolder => (MAIL_FOLDERS as string[]).includes(s);
// Gmail uses search operators / system labels; Graph uses well-known mailFolder names.
const GMAIL_FOLDER_Q: Record<MailFolder, string> = {
  inbox: 'in:inbox', sent: 'in:sent', drafts: 'in:drafts', junk: 'in:spam', archive: '-in:inbox -in:sent -in:trash -in:spam -in:drafts', deleted: 'in:trash',
};
const GRAPH_FOLDER: Record<MailFolder, string> = {
  inbox: 'inbox', sent: 'sentitems', drafts: 'drafts', junk: 'junkemail', archive: 'archive', deleted: 'deleteditems',
};

/** Fetch recent message headers + snippet from the connected mailbox FOLDER. Read-only; metadata
 *  only. Returns the messages plus an error string (null on success) so the caller can report WHY a
 *  mailbox came back empty (bad token / scope / network) instead of silently showing nothing. */
export async function fetchMail(id: ProviderId, accessToken: string, limit = 25, folder: MailFolder = 'inbox'): Promise<{ messages: MailMessage[]; error: string | null }> {
  try {
    const messages = id === 'google' ? await fetchGmail(accessToken, limit, folder) : await fetchGraphMail(accessToken, limit, folder);
    return { messages, error: null };
  } catch (e) {
    return { messages: [], error: e instanceof Error ? e.message : 'mail fetch failed' };
  }
}

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

// All provider HTTP calls go through this. Node's fetch has NO default timeout, so a stalled
// upstream (slow Gmail/Graph, half-open socket) would hang the API request forever and leave the
// reading pane stuck on "Opening…". An AbortController bounds every call and yields a readable
// error instead of an indefinite hang.
async function tfetch(url: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...init, signal: ac.signal }); }
  catch (e) { if ((e as { name?: string })?.name === 'AbortError') throw new Error(`the mail provider did not respond within ${Math.round(ms / 1000)}s`); throw e; }
  finally { clearTimeout(timer); }
}

interface GmailList { messages?: Array<{ id?: string }> }
interface GmailMsg { id?: string; snippet?: string; labelIds?: string[]; payload?: { headers?: Array<{ name?: string; value?: string }> } }
// Gmail has no Focused/Other, but its category labels map cleanly: Promotions/Social/Updates/Forums
// → "Other"; everything else (Primary) → "Focused".
const OTHER_LABELS = ['CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL', 'CATEGORY_UPDATES', 'CATEGORY_FORUMS'];
async function fetchGmail(token: string, limit: number, folder: MailFolder): Promise<MailMessage[]> {
  const q = `${GMAIL_FOLDER_Q[folder]} newer_than:180d`;
  return gmailList(token, limit, `q=${encodeURIComponent(q)}`);
}
// Fetch a Gmail message list by an arbitrary query/label param (well-known folder OR custom label),
// then hydrate each id's metadata. Shared by folder + custom-label fetches.
async function gmailList(token: string, limit: number, paramStr: string): Promise<MailMessage[]> {
  const list = await tfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${limit}&${paramStr}`, { headers: auth(token) });
  if (!list.ok) throw new Error(`Gmail API ${list.status}${list.status === 401 ? ' (token expired — reconnect)' : ''}`);
  const ids = ((await list.json()) as GmailList).messages ?? [];
  const out = await Promise.all(ids.slice(0, limit).map(async ({ id }) => {
    if (!id) return null;
    const r = await tfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`, { headers: auth(token) });
    if (!r.ok) return null;
    const m = (await r.json()) as GmailMsg;
    const h = (n: string) => m.payload?.headers?.find((x) => x.name?.toLowerCase() === n.toLowerCase())?.value ?? '';
    const d = h('Date');
    const labels = m.labelIds ?? [];
    const classification: 'focused' | 'other' = labels.some((l) => OTHER_LABELS.includes(l)) ? 'other' : 'focused';
    return { id, from: h('From'), subject: h('Subject'), date: d ? new Date(d).toISOString() : '', snippet: m.snippet ?? '', unread: labels.includes('UNREAD'), classification } as MailMessage;
  }));
  return out.filter((x): x is MailMessage => x !== null);
}

interface GraphMail { value?: Array<{ id?: string; subject?: string; from?: { emailAddress?: { name?: string; address?: string } }; receivedDateTime?: string; bodyPreview?: string; isRead?: boolean; inferenceClassification?: string }> }
async function fetchGraphMail(token: string, limit: number, folder: MailFolder): Promise<MailMessage[]> {
  return graphFolderMessages(token, limit, GRAPH_FOLDER[folder]);
}
// Read a Graph mail folder by id (well-known name OR a real folder id, for custom folders).
// No $orderby: Graph rejects it on personal (Outlook.com/MSN) mailboxes; mailAll sorts by date.
async function graphFolderMessages(token: string, limit: number, folderId: string): Promise<MailMessage[]> {
  const r = await tfetch(`https://graph.microsoft.com/v1.0/me/mailFolders/${folderId}/messages?$top=${limit}&$select=subject,from,receivedDateTime,bodyPreview,isRead,inferenceClassification`, { headers: auth(token) });
  if (!r.ok) {
    let detail = '';
    try { const j = await r.json() as { error?: { message?: string } }; detail = j.error?.message ? `: ${j.error.message}` : ''; } catch { /* non-JSON */ }
    throw new Error(`Graph mail ${r.status}${detail}`);
  }
  const data = (await r.json()) as GraphMail;
  return (data.value ?? []).map((m) => ({
    id: m.id ?? '',
    from: [m.from?.emailAddress?.name, m.from?.emailAddress?.address].filter(Boolean).join(' ') || m.from?.emailAddress?.address || '',
    subject: m.subject ?? '',
    date: m.receivedDateTime ?? '',
    snippet: m.bodyPreview ?? '',
    unread: m.isRead === false,
    classification: m.inferenceClassification === 'other' ? 'other' : 'focused',
  }));
}

// --- Custom / user-created folders (Gmail user labels, Outlook custom folders) ----------------
export interface MailFolderInfo { id: string; name: string }
const GRAPH_WELLKNOWN_NAMES = new Set(['inbox', 'sent items', 'drafts', 'junk email', 'archive', 'deleted items', 'outbox', 'conversation history', 'clutter', 'rss feeds', 'sync issues']);

/** List a mailbox's CUSTOM folders (excludes the well-known ones already in the folder selector). */
export async function listFolders(id: ProviderId, token: string): Promise<MailFolderInfo[]> {
  try {
    if (id === 'google') {
      const r = await tfetch('https://gmail.googleapis.com/gmail/v1/users/me/labels', { headers: auth(token) });
      if (!r.ok) return [];
      const j = (await r.json()) as { labels?: Array<{ id?: string; name?: string; type?: string }> };
      return (j.labels ?? []).filter((l) => l.type === 'user' && l.id && l.name).map((l) => ({ id: l.id!, name: l.name! }));
    }
    // Graph: top-level folders + one level of children, minus the well-known ones (by name).
    const top = await tfetch('https://graph.microsoft.com/v1.0/me/mailFolders?$top=100&$select=id,displayName,childFolderCount', { headers: auth(token) });
    if (!top.ok) return [];
    const roots = (((await top.json()) as { value?: Array<{ id?: string; displayName?: string; childFolderCount?: number }> }).value ?? []).filter((f) => f.id && f.displayName);
    const groups = await Promise.all(roots.map(async (f) => {
      const self = GRAPH_WELLKNOWN_NAMES.has((f.displayName ?? '').toLowerCase()) ? null : { id: f.id!, name: f.displayName! };
      let children: MailFolderInfo[] = [];
      if ((f.childFolderCount ?? 0) > 0) {
        const cr = await tfetch(`https://graph.microsoft.com/v1.0/me/mailFolders/${f.id}/childFolders?$top=100&$select=id,displayName`, { headers: auth(token) });
        if (cr.ok) children = (((await cr.json()) as { value?: Array<{ id?: string; displayName?: string }> }).value ?? []).filter((c) => c.id && c.displayName).map((c) => ({ id: c.id!, name: `${f.displayName} / ${c.displayName}` }));
      }
      return [self, ...children].filter((x): x is MailFolderInfo => x !== null);
    }));
    return groups.flat();
  } catch { return []; }
}

/** Read a CUSTOM folder's messages by its provider folder/label id. */
export async function fetchMailFolderId(id: ProviderId, token: string, folderId: string, limit = 25): Promise<{ messages: MailMessage[]; error: string | null }> {
  try {
    const messages = id === 'google' ? await gmailList(token, limit, `labelIds=${encodeURIComponent(folderId)}`) : await graphFolderMessages(token, limit, folderId);
    return { messages, error: null };
  } catch (e) {
    return { messages: [], error: e instanceof Error ? e.message : 'mail fetch failed' };
  }
}

// --- Single-message detail (full body + attachment list) — read-only ---------------------------
export interface MailAttachment { id: string; name: string; mime: string; size: number }
export interface MailDetail { id: string; from: string; to: string; cc: string; subject: string; date: string; bodyHtml: string; bodyText: string; attachments: MailAttachment[] }

/** Full message body + attachments. Returns the detail plus an error string (null on success) so
 *  the reading pane can show WHY a message wouldn't open (token expired / wrong account / 404 /
 *  timeout) instead of hanging on "Opening…". */
export async function fetchMessage(id: ProviderId, token: string, messageId: string): Promise<{ detail: MailDetail | null; error: string | null }> {
  try {
    const detail = id === 'google' ? await fetchGmailMessage(token, messageId) : await fetchGraphMessage(token, messageId);
    return { detail, error: null };
  } catch (e) {
    return { detail: null, error: e instanceof Error ? e.message : 'message fetch failed' };
  }
}

/** Download one attachment's bytes (base64). Read scope covers this for both providers. */
export async function fetchAttachment(id: ProviderId, token: string, messageId: string, attachmentId: string): Promise<{ dataBase64: string } | null> {
  try {
    if (id === 'google') {
      const r = await tfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/attachments/${attachmentId}`, { headers: auth(token) });
      if (!r.ok) return null;
      const j = (await r.json()) as { data?: string };
      return j.data ? { dataBase64: Buffer.from(j.data, 'base64url').toString('base64') } : null;
    }
    const r = await tfetch(`https://graph.microsoft.com/v1.0/me/messages/${messageId}/attachments/${attachmentId}`, { headers: auth(token) });
    if (!r.ok) return null;
    const j = (await r.json()) as { contentBytes?: string };
    return j.contentBytes ? { dataBase64: j.contentBytes } : null;
  } catch { return null; }
}

interface GmailPart { mimeType?: string; filename?: string; headers?: Array<{ name?: string; value?: string }>; body?: { data?: string; attachmentId?: string; size?: number }; parts?: GmailPart[] }
function walkGmailParts(part: GmailPart | undefined, out: { html: string; text: string; atts: MailAttachment[] }): void {
  if (!part) return;
  const mime = (part.mimeType ?? '').toLowerCase();
  if (part.filename && part.body?.attachmentId) {
    out.atts.push({ id: part.body.attachmentId, name: part.filename, mime: part.mimeType ?? 'application/octet-stream', size: part.body.size ?? 0 });
  } else if (mime === 'text/html' && part.body?.data) {
    out.html += Buffer.from(part.body.data, 'base64url').toString('utf8');
  } else if (mime === 'text/plain' && part.body?.data) {
    out.text += Buffer.from(part.body.data, 'base64url').toString('utf8');
  }
  for (const p of part.parts ?? []) walkGmailParts(p, out);
}
async function fetchGmailMessage(token: string, id: string): Promise<MailDetail | null> {
  const r = await tfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: auth(token) });
  if (!r.ok) throw new Error(`Gmail message ${r.status}${r.status === 401 ? ' (token expired — reconnect this account)' : r.status === 404 ? ' (not found in this mailbox)' : ''}`);
  const m = (await r.json()) as { payload?: GmailPart };
  const hdr = (n: string) => m.payload?.headers?.find((x) => x.name?.toLowerCase() === n.toLowerCase())?.value ?? '';
  const acc = { html: '', text: '', atts: [] as MailAttachment[] };
  walkGmailParts(m.payload, acc);
  const d = hdr('date');
  return { id, from: hdr('from'), to: hdr('to'), cc: hdr('cc'), subject: hdr('subject'), date: d ? new Date(d).toISOString() : '', bodyHtml: acc.html, bodyText: acc.text, attachments: acc.atts };
}

interface GraphRecip { emailAddress?: { name?: string; address?: string } }
interface GraphMsg { id?: string; subject?: string; from?: GraphRecip; toRecipients?: GraphRecip[]; ccRecipients?: GraphRecip[]; receivedDateTime?: string; body?: { contentType?: string; content?: string } }
interface GraphAtts { value?: Array<{ id?: string; name?: string; contentType?: string; size?: number }> }
const graphAddrs = (rs?: GraphRecip[]) => (rs ?? []).map((t) => t.emailAddress?.address).filter(Boolean).join(', ');
async function fetchGraphMessage(token: string, id: string): Promise<MailDetail | null> {
  // Fetch the message and its attachment list in PARALLEL — sequential calls could exceed the
  // client's open-timeout on a slow link; together they finish in roughly one round-trip.
  const [r, ar] = await Promise.all([
    tfetch(`https://graph.microsoft.com/v1.0/me/messages/${id}?$select=subject,from,toRecipients,ccRecipients,receivedDateTime,body`, { headers: auth(token) }, 12000),
    tfetch(`https://graph.microsoft.com/v1.0/me/messages/${id}/attachments?$select=id,name,contentType,size`, { headers: auth(token) }, 12000),
  ]);
  if (!r.ok) {
    let detail = '';
    try { const j = await r.json() as { error?: { message?: string } }; detail = j.error?.message ? `: ${j.error.message}` : ''; } catch { /* non-JSON */ }
    throw new Error(`Outlook message ${r.status}${r.status === 401 ? ' (token expired — reconnect this account)' : r.status === 404 ? ' (not found in this mailbox)' : ''}${detail}`);
  }
  const m = (await r.json()) as GraphMsg;
  const atts = ar.ok ? (((await ar.json()) as GraphAtts).value ?? []).map((a) => ({ id: a.id ?? '', name: a.name ?? 'attachment', mime: a.contentType ?? 'application/octet-stream', size: a.size ?? 0 })) : [];
  const isHtml = (m.body?.contentType ?? '').toLowerCase() === 'html';
  return {
    id,
    from: [m.from?.emailAddress?.name, m.from?.emailAddress?.address].filter(Boolean).join(' ') || m.from?.emailAddress?.address || '',
    to: graphAddrs(m.toRecipients),
    cc: graphAddrs(m.ccRecipients),
    subject: m.subject ?? '',
    date: m.receivedDateTime ?? '',
    bodyHtml: isHtml ? (m.body?.content ?? '') : '',
    bodyText: isHtml ? '' : (m.body?.content ?? ''),
    attachments: atts,
  };
}

// --- Write actions: compose / reply / reply-all / forward / delete (read+write mail client) -----
// Gated on the SEND scopes (gmail.send / Mail.Send) granted at re-consent. A call made with an
// old read-only token fails with a readable "reconnect to enable sending" error rather than a
// silent 403.
export type ReplyMode = 'reply' | 'reply_all' | 'forward';
export interface OutgoingMail { to: string; cc?: string; bcc?: string; subject: string; html: string }

const RECIPS = (s: string | undefined) => (s ?? '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
const scopeErr = (status: number) => status === 401 || status === 403 ? ' — reconnect this account to grant send permission' : '';

/** RFC 2047 encode a header value only if it contains non-ASCII (keeps plain subjects readable). */
function encHeader(v: string): string {
  return /[^\x00-\x7F]/.test(v) ? `=?UTF-8?B?${Buffer.from(v, 'utf8').toString('base64')}?=` : v;
}
interface MimeAtt { name: string; mime: string; dataBase64: string }
function buildMime(h: { to: string; cc?: string; bcc?: string; subject: string; html: string; inReplyTo?: string; references?: string; attachments?: MimeAtt[] }): string {
  const headers = [`To: ${h.to}`];
  if (h.cc) headers.push(`Cc: ${h.cc}`);
  if (h.bcc) headers.push(`Bcc: ${h.bcc}`);
  headers.push(`Subject: ${encHeader(h.subject)}`);
  if (h.inReplyTo) headers.push(`In-Reply-To: ${h.inReplyTo}`);
  if (h.references) headers.push(`References: ${h.references}`);
  headers.push('MIME-Version: 1.0');
  const atts = h.attachments ?? [];
  let body: string;
  if (atts.length) {
    // multipart/mixed = HTML body + each original attachment (used when forwarding).
    const b = `anvaya_${Math.random().toString(36).slice(2)}_${atts.length}`;
    headers.push(`Content-Type: multipart/mixed; boundary="${b}"`);
    body = [
      `--${b}`, 'Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: 8bit', '', h.html, '',
      ...atts.flatMap((a) => [`--${b}`, `Content-Type: ${a.mime}; name="${encHeader(a.name)}"`, `Content-Disposition: attachment; filename="${encHeader(a.name)}"`, 'Content-Transfer-Encoding: base64', '', (a.dataBase64.match(/.{1,76}/g) ?? []).join('\r\n'), '']),
      `--${b}--`,
    ].join('\r\n');
  } else {
    headers.push('Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: 8bit');
    body = h.html;
  }
  return Buffer.from(`${headers.join('\r\n')}\r\n\r\n${body}`, 'utf8').toString('base64url');
}

async function gmailSendRaw(token: string, raw: string, threadId?: string): Promise<void> {
  const r = await tfetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST', headers: { ...auth(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw, ...(threadId ? { threadId } : {}) }),
  });
  if (!r.ok) throw new Error(`Gmail send ${r.status}${scopeErr(r.status)}`);
}

interface GmailReplyCtx { subject: string; from: string; to: string; cc: string; messageId: string; references: string; threadId: string }
async function gmailReplyContext(token: string, id: string): Promise<GmailReplyCtx> {
  const r = await tfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Message-ID&metadataHeaders=References`, { headers: auth(token) });
  if (!r.ok) throw new Error(`Gmail message ${r.status}${scopeErr(r.status)}`);
  const m = (await r.json()) as { threadId?: string; payload?: { headers?: Array<{ name?: string; value?: string }> } };
  const h = (n: string) => m.payload?.headers?.find((x) => x.name?.toLowerCase() === n.toLowerCase())?.value ?? '';
  return { subject: h('subject'), from: h('from'), to: h('to'), cc: h('cc'), messageId: h('message-id'), references: h('references'), threadId: m.threadId ?? '' };
}

/** Compose & send a brand-new message. */
export async function sendMessage(id: ProviderId, token: string, mail: OutgoingMail): Promise<void> {
  if (id === 'google') {
    await gmailSendRaw(token, buildMime({ to: mail.to, ...(mail.cc ? { cc: mail.cc } : {}), ...(mail.bcc ? { bcc: mail.bcc } : {}), subject: mail.subject, html: mail.html }));
    return;
  }
  const r = await tfetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST', headers: { ...auth(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        subject: mail.subject, body: { contentType: 'HTML', content: mail.html },
        toRecipients: RECIPS(mail.to).map((a) => ({ emailAddress: { address: a } })),
        ccRecipients: RECIPS(mail.cc).map((a) => ({ emailAddress: { address: a } })),
        bccRecipients: RECIPS(mail.bcc).map((a) => ({ emailAddress: { address: a } })),
      },
      saveToSentItems: true,
    }),
  });
  if (!r.ok) throw new Error(`Outlook send ${r.status}${scopeErr(r.status)}`);
}

export interface Recipients { to?: string; cc?: string; bcc?: string }

/** Reply / reply-all / forward an existing message. `html` is the user's text; the original is
 *  quoted underneath. `recips` (To/Cc/Bcc) override the defaults so the user can edit recipients
 *  like Outlook; when omitted we fall back to sensible defaults (reply→sender, reply-all→everyone).
 *  Forwarding carries the original attachments (Graph natively; Gmail via multipart MIME). */
export async function replyForward(id: ProviderId, token: string, messageId: string, mode: ReplyMode, html: string, recips?: Recipients): Promise<void> {
  if (id === 'google') {
    const ctx = await gmailReplyContext(token, messageId);
    const subjPrefix = mode === 'forward' ? 'Fwd: ' : 'Re: ';
    const subject = new RegExp(`^${mode === 'forward' ? 'fwd' : 're'}:`, 'i').test(ctx.subject) ? ctx.subject : subjPrefix + ctx.subject;
    const to = recips?.to ?? (mode === 'forward' ? '' : senderAddress(ctx.from));
    const cc = recips?.cc ?? (mode === 'reply_all' ? [ctx.to, ctx.cc].filter(Boolean).join(', ') : '');
    const bcc = recips?.bcc ?? '';
    if (!to.trim()) throw new Error('No recipient — add who to send to');
    const refs = [ctx.references, ctx.messageId].filter(Boolean).join(' ');
    // Forward carries the original attachments: fetch each and embed as multipart.
    let attachments: MimeAtt[] = [];
    if (mode === 'forward') {
      const full = await fetchGmailMessage(token, messageId);
      attachments = (await Promise.all((full?.attachments ?? []).map(async (a) => {
        const d = await fetchAttachment('google', token, messageId, a.id);
        return d ? { name: a.name, mime: a.mime, dataBase64: d.dataBase64 } : null;
      }))).filter((x): x is MimeAtt => x !== null);
    }
    await gmailSendRaw(token, buildMime({ to, ...(cc ? { cc } : {}), ...(bcc ? { bcc } : {}), subject, html, ...(ctx.messageId ? { inReplyTo: ctx.messageId } : {}), ...(refs ? { references: refs } : {}), ...(attachments.length ? { attachments } : {}) }), mode === 'forward' ? undefined : ctx.threadId || undefined);
    return;
  }
  // Graph: create a draft reply/forward (original quoted + forward attachments included natively),
  // override recipients with the user's edits, set our HTML body, then send the draft.
  const action = mode === 'forward' ? 'createForward' : mode === 'reply_all' ? 'createReplyAll' : 'createReply';
  const cr = await tfetch(`https://graph.microsoft.com/v1.0/me/messages/${messageId}/${action}`, { method: 'POST', headers: { ...auth(token), 'Content-Type': 'application/json' }, body: '{}' });
  if (!cr.ok) throw new Error(`Outlook ${mode} ${cr.status}${scopeErr(cr.status)}`);
  const draft = (await cr.json()) as { id?: string; body?: { content?: string } };
  if (!draft.id) throw new Error('Outlook did not return a draft to send');
  const quoted = draft.body?.content ?? '';
  const patch: Record<string, unknown> = { body: { contentType: 'HTML', content: `${html}<br><br>${quoted}` } };
  // Apply recipient edits when the user supplied them (Outlook keeps draft defaults otherwise).
  if (recips?.to !== undefined) patch.toRecipients = RECIPS(recips.to).map((a) => ({ emailAddress: { address: a } }));
  if (recips?.cc !== undefined) patch.ccRecipients = RECIPS(recips.cc).map((a) => ({ emailAddress: { address: a } }));
  if (recips?.bcc !== undefined) patch.bccRecipients = RECIPS(recips.bcc).map((a) => ({ emailAddress: { address: a } }));
  if (mode === 'forward' && recips?.to === undefined) throw new Error('No recipient — add who to forward to');
  const pr = await tfetch(`https://graph.microsoft.com/v1.0/me/messages/${draft.id}`, { method: 'PATCH', headers: { ...auth(token), 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
  if (!pr.ok) throw new Error(`Outlook draft update ${pr.status}`);
  const sr = await tfetch(`https://graph.microsoft.com/v1.0/me/messages/${draft.id}/send`, { method: 'POST', headers: auth(token) });
  if (!sr.ok) throw new Error(`Outlook send ${sr.status}${scopeErr(sr.status)}`);
}

/** Delete (move to trash). Reversible from the provider's Trash/Deleted Items. */
export async function deleteMessage(id: ProviderId, token: string, messageId: string): Promise<void> {
  if (id === 'google') {
    const r = await tfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/trash`, { method: 'POST', headers: auth(token) });
    if (!r.ok) throw new Error(`Gmail delete ${r.status}${scopeErr(r.status)}`);
    return;
  }
  const r = await tfetch(`https://graph.microsoft.com/v1.0/me/messages/${messageId}`, { method: 'DELETE', headers: auth(token) });
  if (!r.ok) throw new Error(`Outlook delete ${r.status}${scopeErr(r.status)}`);
}

/** Extract a bare address from a "Name <addr>" header value. */
function senderAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim();
}
