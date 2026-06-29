// Typed client for the Anvaya API (NestJS). The web is wired to the real backend through
// this single seam: when NEXT_PUBLIC_API_URL is set, auth + persistence go to the server
// (httpOnly session cookie, credentials: 'include'); when it is not set (e.g. before the
// backend is deployed), the app runs on the in-session OnboardingProvider store. No code
// outside this module needs to know which mode is active.

import type { RegionCode, GuidanceItem, ComplianceNote } from '@anvaya/contracts';

export type { GuidanceItem, ComplianceNote };
/** Governed country-specific guidance for an Information-Library type, served via the federation
 *  (dedapi) channel from org.anvaya.one. */
export interface GuidanceResponse { type: string; country: RegionCode; governedBy: string; items: GuidanceItem[] }
export interface ComplianceResponse { type: string; country: RegionCode; governedBy: string; notes: ComplianceNote[] }

const BASE = process.env['NEXT_PUBLIC_API_URL'];

/** True when a real backend is configured; otherwise the app uses the in-session store. */
export function apiEnabled(): boolean {
  return typeof BASE === 'string' && BASE.length > 0;
}

export interface AuthedPrincipal {
  userId: string;
  region: RegionCode;
  circleId?: string;
  displayName?: string;
}

/** Shape returned by GET /auth/me (the signed-in user + their ACTIVE account). */
export interface MeResponse {
  id: string;
  email: string;
  displayName: string | null;
  region: RegionCode;
  circleId: string | null;
  personId: string | null;
}

/** Read-only preview shown on the public /claim landing (who/which family is being claimed). */
export interface ClaimInfo {
  personName: string;
  email: string | null;
  familyName: string | null;
}

/** A pending connection request addressed to the signed-in user (who's asking, with their photo). */
export interface IncomingRequest {
  id: string;
  fromName: string;
  fromPhoto?: string;
  relationship?: string;
  shareLevel: string;
  createdAt: number;
}

/** Response to a PIN/password reset request: the one-time code to show on screen, whether the
 *  link was emailed, and (when it couldn't be) the link itself as a fallback. */
export interface ResetTicketResponse { code: string; emailed?: { to: string } | { error: string }; link?: string }

/** One of the accounts a login can switch between (e.g. an India account + a UK account). */
export interface AccountSummary {
  circleId: string;
  region: RegionCode;
  label: string;
  isDefault: boolean;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body?.message) message = body.message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as T;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface SignupInput {
  displayName: string;
  email: string;
  password: string;
  region: RegionCode;
  mobile?: string;
  preferredLanguage?: string;
}

export interface RecordFileMeta { id: string; name: string; mime: string; size: number; createdAt?: number }

export interface RecordItem {
  id: string;
  circleId: string;
  category: string;
  type: string;
  entityId?: string | null;
  country?: string | null;
  zone?: string | null;
  title: string;
  data: Record<string, unknown>;
  personId: string | null;
  /** Encryption/access owner: 'circle' (shared) or 'person' (Digital Locker — private). */
  ownerScope?: 'circle' | 'person' | null;
  ownerPersonId?: string | null;
  status?: 'current' | 'historic';
  version?: number;
  supersedesId?: string | null;
  files?: RecordFileMeta[];
  createdAt: number;
  updatedAt: number;
}

export interface CreateRecordInput {
  category: string;
  type: string;
  title: string;
  data?: Record<string, unknown>;
  personId?: string;
  entityId?: string;
  country?: string;
  zone?: string;
  supersedesId?: string;
  /** Keep private to the person (Digital Locker) rather than shared with the family circle. */
  private?: boolean;
}

/** Absolute URL to view/download a record attachment (auth cookie sent automatically). */
export function recordFileUrl(fileId: string): string {
  return `${BASE ?? ''}/records/file/${fileId}`;
}

export type UpDown = 'up' | 'down';
export interface CellsHealth {
  role: string;
  common: UpDown;
  cells: { region: RegionCode; db: UpDown; service: UpDown }[];
}
export interface AuditEntry {
  id: string; region: string; entity: string; operation: string; rowId: string;
  changedBy: string; changedAt: number; entryHash: string; prevEntryHash: string | null;
  beforeHash: string | null; afterHash: string | null;
}
export interface AuditResponse {
  region: RegionCode;
  verification: { ok: boolean; length: number; brokenAt?: number; reason?: string };
  entries: AuditEntry[];
}

export interface AddressCandidate {
  id?: string; label: string; building?: string; line1?: string; line2?: string; city?: string; locality?: string; district?: string;
  county?: string; state?: string; postcode?: string; pinCode?: string; zip?: string; country?: string;
  placeId?: string; latitude?: number; longitude?: number;
}
export interface AddressLookup { provider: string; configured: boolean; candidates: AddressCandidate[] }
export interface AddressMapConfig { configured: boolean; key?: string }
/** A registered platform account (Common DB user) for the admin Accounts list. */
export interface PlatformAccount {
  id: string; email: string; displayName: string | null; region: RegionCode;
  accountRef: string | null; status: string; accounts: number;
  createdAt: number; lastLogin: number | null; isSelf: boolean;
}

export interface PersonRecord {
  id: string;
  /** Country-specific profile id (e.g. UK-1A2B3C4D). */
  profileRef?: string | null;
  displayName: string | null;
  legalFirstName: string | null;
  surname: string | null;
  maritalName: string | null;
  attributes: Record<string, unknown>;
  /** Whether this person manages their own login. Managed members (false) can be invited to claim. */
  hasAccount?: boolean;
  /** Whether this person is under the age of majority (guardian-managed; cannot self-manage). */
  minor?: boolean;
  /** Server access decision when fetched via /persons/:id: 'full' (self or guardian-of-minor)
   *  or 'basic' (another member — sensitive fields withheld). Absent on /me (always full). */
  access?: 'full' | 'basic';
  /** Field-level CRUD grant for ordinary categories (server-authoritative; client gates its UI). */
  permissions?: CrudGrant;
  /** CRUD grant for higher-sensitivity categories (national IDs, documents, finance, health). */
  sensitivePermissions?: CrudGrant;
  /** Plain-language reason WHY the caller has these permissions (shown on the access panel). */
  permissionRule?: string;
}
/** What the caller may do with a person's data — mirrors @anvaya/domain CrudGrant. */
export interface CrudGrant { view: boolean; create: boolean; edit: boolean; delete: boolean }
export interface ProfileMe {
  user: { id: string; email: string; displayName: string | null; region: RegionCode; accountRef?: string | null };
  person: PersonRecord | null;
  circleId: string | null;
}
export interface PersonPatch {
  displayName?: string; legalFirstName?: string; surname?: string; maritalName?: string;
  attributes?: Record<string, unknown>;
}

export interface ConnectProvider { id: 'google' | 'microsoft'; label: string; configured: boolean; connected: boolean }
export interface ConnectedAccount { id: string; provider: 'google' | 'microsoft' | 'imap'; account: string | null; kind: string }
export interface ImportedContact { name?: string; emails: string[]; phones: string[] }
export interface ImportContactsResult { provider: string; fetched: number; added: number; linked: number; remaining: number; count: number }
export interface MailMessage { id: string; from: string; subject: string; date: string; snippet: string; unread: boolean; account?: string | null; connId?: string; provider?: string; classification?: 'focused' | 'other' }
export interface MailAttachment { id: string; name: string; mime: string; size: number }
export interface MailDetail { id: string; from: string; to: string; cc: string; subject: string; date: string; bodyHtml: string; bodyText: string; attachments: MailAttachment[]; account: string | null; provider: string; connId?: string }
export interface MailResult { provider: string; count: number; messages: MailMessage[] }
export interface Contact { id: string; kind: 'person' | 'company'; partyId: string; name: string; organisation: string; emails: string[]; phones: string[]; domains: string[]; notes: string; shared: boolean; source: string; updatedAt: number; isMember: boolean; verified: boolean }
// Rich, multi-valued contact fields (Outlook/Google-Contacts shape) — mirrors @anvaya/domain.
export interface ContactPoint { label: string; value: string; primary?: boolean }
export interface PostalAddress { label: string; line1?: string; line2?: string; city?: string; state?: string; postcode?: string; country?: string; primary?: boolean }
export interface ContactDetails {
  nameParts?: { prefix?: string; first?: string; middle?: string; last?: string; suffix?: string; nickname?: string };
  emails?: ContactPoint[]; phones?: ContactPoint[]; addresses?: PostalAddress[]; websites?: ContactPoint[]; dates?: ContactPoint[];
  jobTitle?: string; department?: string; companyName?: string; companyId?: string; notes?: string;
}
export interface ContactDetailResponse { id: string; kind: 'person' | 'company'; name: string; shared: boolean; isMember?: boolean; verified?: boolean; domains?: string[]; details: ContactDetails }
// Create/enrich payload — emails/phones may be labelled points or plain strings; everything optional.
export interface ContactInput extends Partial<ContactDetails> { name?: string; domains?: string[]; shared?: boolean }
export type CompanyInput = ContactInput;

// Family — a relative with a DERIVED kinship label (English + Indian term) and gender.
export interface Relative { personId: string; name: string; gender: string; photo?: string; generation?: number; label?: string; hindi?: string; relationship?: string; documents?: number; region?: RegionCode }
export interface FamilyGraphNode { personId: string; name: string; photo?: string; gender: string; generation: number; label: string; isYou: boolean }
export interface FamilyGraphEdge { from: string; to: string; type: 'parent' | 'spouse' | 'sibling'; step?: boolean }
export interface FamilyGraph { nodes: FamilyGraphNode[]; edges: FamilyGraphEdge[] }
export type AddFlow = 'immediate' | 'extended' | 'social';
export interface AddRelativeInput {
  flow: AddFlow;
  name: string;
  gender?: 'male' | 'female' | 'other' | 'unknown';
  relationshipType?: string;
  relatedToPersonId?: string;
  socialLabel?: string;
  emails?: string[];
  phones?: string[];
  dob?: string;
  countryOfBirth?: string;
  linkToPersonId?: string;
  /** Member's residency region — where their record is stored (cross-region family). */
  region?: RegionCode;
}
export interface AddRelativeResult { personId: string; decision: 'link_existing' | 'auto_merge' | 'confirm' | 'create_new'; possibleMatches: string[]; reused: boolean }
export interface RelativeDetail {
  personId: string; displayName: string; legalFirstName: string | null; surname: string | null; maritalName: string | null;
  gender: string; assuranceLevel: string; hasAccount: boolean; emails: string[]; phones: string[];
  dob?: string; countryOfBirth?: string; countryOfResidence?: string; region?: RegionCode; label?: string; hindi?: string; relationship?: string; since?: number;
}

// Per-fabric configuration management (data sources + typed connection config).
export interface ConfigFieldDef { key: string; label: string; type?: string; secret?: boolean; required?: boolean; placeholder?: string }
export interface ConnectionTypeDef { kind: string; label: string; group: string; fields: ConfigFieldDef[] }
export interface ConfigMeta { fabrics: string[]; connectionTypes: ConnectionTypeDef[] }
export interface DataSourceConfigEntry { key: string; secret: boolean; status: string; set: boolean; updatedAt: number; value?: string; readOnly?: boolean }
export interface DataSourceItem { id: string; kind: string; name: string; status: string; updatedAt: number; type: ConnectionTypeDef | null; config: DataSourceConfigEntry[]; system?: boolean }
export interface DataSourcesResponse { fabric: string; sources: DataSourceItem[] }
export interface ValidationPatternItem { id: string; name: string; pattern: string; example: string; message: string; status: string; updatedAt: number }
export interface PatternsResponse { fabric: string; patterns: ValidationPatternItem[] }
export interface EntityItem { id: string; name: string; label: string; description: string; status: string; sequence: number; updatedAt: number }
// Admin-built quick-card layout: which fields, order, width; an optional photo field; style.
// A template field is either a record field (key/label/width) or a SECTION HEADING (heading:true,
// label = the heading text) used to structure the card.
export interface TemplateField { key: string; label?: string; width: 'full' | 'half'; heading?: boolean }
export interface TemplateViews { quick: boolean; details: boolean; edit: boolean }
// `mode` chooses how the quick card is built: the structured FIELDS builder, or a free-form
// HTML template (admin-authored) where {{fieldKey}} tokens are replaced with the record's values.
export interface TemplateLayout {
  style: 'document' | 'card';
  mode?: 'fields' | 'html';
  columns?: 1 | 2 | 3;
  heroField?: string;
  fields: TemplateField[];
  html?: string;
  views?: TemplateViews;
}
export interface ViewTemplate { id: string; entityId: string; name: string; layout: TemplateLayout; isQuickCard: boolean; status: string; updatedAt: number }
export interface AuthoredField {
  id: string; entityId: string; name: string; label: string; dataType: string; controlType: string;
  validationPatternId: string; category: string; required: boolean; readOnly: boolean;
  isPrimaryKey: boolean; isForeignKey: boolean; isUnique: boolean; fkEntityId: string;
  securityLevel: string; info: string; defaultValue: string; options: string[]; controlOptions: Record<string, unknown>; sequence: number; status: string; updatedAt: number;
}
export interface FieldInput {
  name: string; label: string; dataType: string; controlType: string; validationPatternId?: string;
  category?: string; required?: boolean; readOnly?: boolean; isPrimaryKey?: boolean; isForeignKey?: boolean; isUnique?: boolean; fkEntityId?: string;
  securityLevel?: string; info?: string; defaultValue?: string; options?: string[];
}

export const api = {
  // Incoming connection requests addressed to the signed-in user (who's asking + their photo).
  requests: {
    incoming: () => call<IncomingRequest[]>('/requests/incoming'),
    accept: (id: string) => call<{ ok: true }>(`/requests/${id}/accept`, { method: 'POST' }),
    decline: (id: string) => call<{ ok: true }>(`/requests/${id}/decline`, { method: 'POST' }),
  },
  profile: {
    me: () => call<ProfileMe>('/me'),
    person: (personId: string) => call<PersonRecord>(`/persons/${personId}`),
    update: (personId: string, patch: PersonPatch) =>
      call<{ ok: true; duplicateWarning?: string }>(`/persons/${personId}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  },
  // Connect external accounts (production OAuth) and import their contacts.
  connect: {
    providers: () => call<ConnectProvider[]>('/connect/providers'),
    start: (provider: string) => call<{ url: string }>(`/connect/${provider}/start`),
    accounts: () => call<ConnectedAccount[]>('/connect/accounts'),
    disconnect: (id: string) => call<{ ok: true }>(`/connect/account/${id}`, { method: 'DELETE' }),
    accountsHealth: () => call<{ accounts: Array<{ id: string; account: string | null; provider: string; status: string; canSend: boolean; note: string }>; needReconnect: number }>('/connect/accounts/health', { method: 'POST' }),
    importContacts: (provider: string) => call<ImportContactsResult>(`/connect/${provider}/import-contacts`, { method: 'POST' }),
    mail: (provider: string) => call<MailResult>(`/connect/${provider}/mail`, { method: 'POST' }),
    mailAll: (opts?: { folder?: string; connId?: string; folderId?: string }) => call<{ count: number; messages: MailMessage[]; sources?: Array<{ account: string | null; provider: string; count: number; error?: string }>; debug?: { region: string; circleId: string; rowsForCircle: number; rowsInRegion: number; circlesInRegion: string[] } }>('/connect/mail/all', { method: 'POST', body: JSON.stringify({ folder: opts?.folder ?? 'inbox', ...(opts?.connId ? { connId: opts.connId } : {}), ...(opts?.folderId ? { folderId: opts.folderId } : {}) }) }),
    folders: () => call<{ accounts: Array<{ connId: string; account: string | null; provider: string; folders: Array<{ id: string; name: string }> }> }>('/connect/folders', { method: 'POST' }),
    addImap: (body: { email: string; password: string; host?: string; port?: number }) =>
      call<{ ok: true; account: string }>('/connect/imap', { method: 'POST', body: JSON.stringify(body) }),
    message: (body: { account: string | null; id: string; connId?: string }) =>
      call<MailDetail>('/connect/message', { method: 'POST', body: JSON.stringify(body) }),
    attachment: (body: { account: string | null; id: string; attachmentId: string; connId?: string }) =>
      call<{ dataBase64: string }>('/connect/attachment', { method: 'POST', body: JSON.stringify(body) }),
    send: (body: { account?: string | null; connId?: string; to: string; cc?: string; bcc?: string; subject: string; html: string }) =>
      call<{ ok: true }>('/connect/send', { method: 'POST', body: JSON.stringify(body) }),
    reply: (body: { account?: string | null; connId?: string; id: string; mode: 'reply' | 'reply_all' | 'forward'; html: string; to?: string; cc?: string; bcc?: string }) =>
      call<{ ok: true }>('/connect/reply', { method: 'POST', body: JSON.stringify(body) }),
    deleteMail: (body: { account?: string | null; connId?: string; id: string }) =>
      call<{ ok: true }>('/connect/delete', { method: 'POST', body: JSON.stringify(body) }),
  },
  // Contacts — the family address book (external people/orgs). Personal by default, shareable to
  // the whole family circle. Family MEMBERS are managed under Family, not here.
  contacts: {
    list: () => call<{ count: number; contacts: Contact[] }>('/contacts'),
    get: (id: string) => call<ContactDetailResponse>(`/contacts/${id}`),
    create: (body: ContactInput) => call<{ ok: true; id: string; deduped: boolean }>('/contacts', { method: 'POST', body: JSON.stringify(body) }),
    createCompany: (body: CompanyInput) => call<{ ok: true; id: string; deduped: boolean }>('/contacts/company', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Partial<ContactDetails> & { shared?: boolean }) => call<{ ok: true }>(`/contacts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    remove: (id: string) => call<{ ok: true }>(`/contacts/${id}`, { method: 'DELETE' }),
    fromEmail: (body: { name?: string; email: string; account?: string | null; shared?: boolean }) =>
      call<{ ok: true; id: string; deduped: boolean }>('/contacts/from-email', { method: 'POST', body: JSON.stringify(body) }),
    duplicates: () => call<{ count: number; groups: Array<{ name: string; people: Array<{ id: string; name: string; emails: string[]; phones: string[]; isMember: boolean }> }> }>('/contacts/duplicates'),
    merge: (keepId: string, mergeId: string) => call<{ ok: true }>('/contacts/merge', { method: 'POST', body: JSON.stringify({ keepId, mergeId }) }),
  },
  // Family — members of the circle on the relationship-EDGE model. Kinship labels (father-in-law,
  // mama, cousin…) are DERIVED server-side, never stored. Adding a member runs the identity-
  // resolution gate (Principle 0): an existing real human is reused, never duplicated.
  family: {
    relatives: (circleId: string) =>
      call<Relative[]>(`/circles/${circleId}/members/relatives`),
    graph: (circleId: string) =>
      call<FamilyGraph>(`/circles/${circleId}/members/graph`),
    memberDetail: (circleId: string, personId: string) =>
      call<RelativeDetail>(`/circles/${circleId}/members/${personId}/detail`),
    members: (circleId: string) =>
      call<Array<{ personId: string; role: string; relationship: string | null; scope: string[]; since: number; name: string }>>(`/circles/${circleId}/members`),
    addRelative: (circleId: string, body: AddRelativeInput) =>
      call<AddRelativeResult>(`/circles/${circleId}/members/relatives`, { method: 'POST', body: JSON.stringify(body) }),
    marriage: (circleId: string, body: { aId: string; bId: string; at?: number }) =>
      call<{ edgeId: string }>(`/circles/${circleId}/members/marriage`, { method: 'POST', body: JSON.stringify(body) }),
    divorce: (circleId: string, body: { aId: string; bId: string; at?: number }) =>
      call<{ ok: true }>(`/circles/${circleId}/members/divorce`, { method: 'POST', body: JSON.stringify(body) }),
    invite: (circleId: string, personId: string) =>
      call<{ token: string; claimPath: string; expiresAt: number; emailed?: { to: string; via?: string } | { error: string } }>(`/circles/${circleId}/members/${personId}/invite`, { method: 'POST' }),
    // Provision a managed account for a member (reserves identity / prevents duplicate accounts).
    provisionAccount: (circleId: string, personId: string, shareLevel?: 'basic' | 'full') =>
      call<{ status: 'created' | 'already' | 'link_requested' | 'no_email' }>(`/circles/${circleId}/members/${personId}/account`, { method: 'POST', body: JSON.stringify({ shareLevel }) }),
    // Disconnect a member/friend: removes them from the roster + deactivates relationship edges,
    // but KEEPS their profile and documents (re-add the same relationship later to reconnect).
    disconnect: (circleId: string, personId: string) =>
      call<{ ok: true; deactivated: number }>(`/circles/${circleId}/members/${personId}`, { method: 'DELETE' }),
    invites: (circleId: string) =>
      call<Array<{ id: string; toPersonId: string | null; toName: string; state: string; expiresAt: number | null; createdAt: number }>>(`/circles/${circleId}/members/invites`),
    revokeInvite: (circleId: string, id: string) =>
      call<{ ok: true }>(`/circles/${circleId}/members/invites/${id}/revoke`, { method: 'POST' }),
  },
  // Platform Admin → Configuration management: per-fabric data sources + typed connection
  // config (DB/API/address/OAuth/storage). Platform admin only.
  admin: {
    whoami: () => call<{ isPlatformAdmin: boolean; adminEmail: string | null }>('/admin/whoami'),
    // Platform accounts — every registered login, with hold (suspend) / reactivate / delete.
    accounts: () => call<PlatformAccount[]>('/admin/accounts'),
    setAccountStatus: (id: string, status: 'active' | 'suspended') =>
      call<{ ok: true; status: string }>(`/admin/accounts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    deleteAccount: (id: string) => call<{ ok: true; purged?: number }>(`/admin/accounts/${id}`, { method: 'DELETE' }),
    // Reset an account's password (admin support action) — hashed server-side, never stored plain.
    setAccountPassword: (id: string, password: string) =>
      call<{ ok: true }>(`/admin/accounts/${id}/password`, { method: 'PATCH', body: JSON.stringify({ password }) }),
    // Factory reset (testing) — delete ALL accounts + family data across every cell. Irreversible.
    resetAll: () => call<{ ok: true }>('/admin/reset', { method: 'POST' }),
    securityPinStatus: () => call<{ configured: boolean }>('/admin/security/pin'),
    setSecurityPin: (pin: string) => call<{ ok: true }>('/admin/security/pin', { method: 'PUT', body: JSON.stringify({ pin }) }),
    clearSecurityPin: () => call<{ ok: true }>('/admin/security/pin', { method: 'DELETE' }),
    verifySecurityPin: (pin: string) => call<{ ok: boolean }>('/admin/security/pin/verify', { method: 'POST', body: JSON.stringify({ pin }) }),
    otpStatus: () => call<{ enrolled: boolean; active: boolean }>('/admin/security/otp'),
    otpEnroll: () => call<{ secret: string; otpauthUri: string }>('/admin/security/otp/enroll', { method: 'POST' }),
    otpActivate: (code: string) => call<{ ok: true }>('/admin/security/otp/activate', { method: 'POST', body: JSON.stringify({ code }) }),
    otpVerify: (code: string) => call<{ ok: boolean; enrolled: boolean }>('/admin/security/otp/verify', { method: 'POST', body: JSON.stringify({ code }) }),
    otpDisable: (code: string) => call<{ ok: true }>('/admin/security/otp', { method: 'DELETE', body: JSON.stringify({ code }) }),
    configMeta: () => call<ConfigMeta>('/admin/config/meta'),
    dataSources: (fabric: string) => call<DataSourcesResponse>(`/admin/datasources?fabric=${fabric}`),
    addDataSource: (fabric: string, kind: string, name: string) =>
      call<{ ok: true; id: string }>(`/admin/datasources?fabric=${fabric}`, { method: 'POST', body: JSON.stringify({ kind, name }) }),
    setConfig: (fabric: string, id: string, key: string, value: string) =>
      call<{ ok: true }>(`/admin/datasources/${id}/config/${key}?fabric=${fabric}`, { method: 'PUT', body: JSON.stringify({ value }) }),
    setSourceStatus: (fabric: string, id: string, status: string) =>
      call<{ ok: true }>(`/admin/datasources/${id}/status?fabric=${fabric}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    removeDataSource: (fabric: string, id: string) =>
      call<{ ok: true }>(`/admin/datasources/${id}?fabric=${fabric}`, { method: 'DELETE' }),
    patterns: (fabric: string) => call<PatternsResponse>(`/admin/patterns?fabric=${fabric}`),
    setPattern: (fabric: string, id: string, body: { name: string; pattern: string; example: string; message: string }) =>
      call<{ ok: true }>(`/admin/patterns/${id}?fabric=${fabric}`, { method: 'PUT', body: JSON.stringify(body) }),
    deletePattern: (fabric: string, id: string) =>
      call<{ ok: true }>(`/admin/patterns/${id}?fabric=${fabric}`, { method: 'DELETE' }),
    entities: (fabric: string) => call<{ fabric: string; entities: EntityItem[] }>(`/admin/entities?fabric=${fabric}`),
    setEntity: (fabric: string, id: string, body: { name: string; label: string; description?: string }) =>
      call<{ ok: true }>(`/admin/entities/${id}?fabric=${fabric}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteEntity: (fabric: string, id: string) =>
      call<{ ok: true }>(`/admin/entities/${id}?fabric=${fabric}`, { method: 'DELETE' }),
    fields: (fabric: string, entityId: string) =>
      call<{ fields: AuthoredField[] }>(`/admin/entities/${entityId}/fields?fabric=${fabric}`),
    setField: (fabric: string, entityId: string, body: FieldInput) =>
      call<{ ok: true; id: string }>(`/admin/entities/${entityId}/fields/${body.name}?fabric=${fabric}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteField: (fabric: string, entityId: string, fieldId: string) =>
      call<{ ok: true }>(`/admin/entities/${entityId}/fields/${fieldId}?fabric=${fabric}`, { method: 'DELETE' }),
    templates: (fabric: string, entity?: string) =>
      call<{ templates: ViewTemplate[] }>(`/admin/templates?fabric=${fabric}${entity ? `&entity=${entity}` : ''}`),
    setTemplate: (fabric: string, id: string, body: { entityId: string; name: string; layout: TemplateLayout; isQuickCard: boolean }) =>
      call<{ ok: true }>(`/admin/templates/${id}?fabric=${fabric}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteTemplate: (fabric: string, id: string) =>
      call<{ ok: true }>(`/admin/templates/${id}?fabric=${fabric}`, { method: 'DELETE' }),
  },
  // Read the active quick-card template for an entity in a region (any signed-in user).
  templates: {
    quickCard: (entity: string, region: string) =>
      call<{ template: ViewTemplate | null }>(`/templates/quick-card?entity=${entity}&region=${region}`),
  },
  address: {
    lookup: (q: string, region?: RegionCode) => call<AddressLookup>(`/address/lookup?q=${encodeURIComponent(q)}${region ? `&region=${region}` : ''}`),
    // Resolve a Google Places prediction (place id) to its full structured address.
    resolve: (placeId: string, region?: RegionCode) => call<{ candidate: AddressCandidate | null }>(`/address/resolve?placeId=${encodeURIComponent(placeId)}${region ? `&region=${region}` : ''}`),
    // Reverse-geocode a map pin's coordinates to a full structured address.
    reverse: (lat: number, lng: number, region?: RegionCode) => call<{ candidate: AddressCandidate | null }>(`/address/reverse?lat=${lat}&lng=${lng}${region ? `&region=${region}` : ''}`),
    // Whether an interactive Google map is configured for this region (+ the browser key if so).
    mapConfig: (region?: RegionCode) => call<AddressMapConfig>(`/address/map-config${region ? `?region=${region}` : ''}`),
    // Provider + (with probe) a LIVE check of the Google key — confirms Places works end-to-end.
    provider: (region?: RegionCode, probe?: boolean) =>
      call<{ region: RegionCode; provider: string; configured: boolean; google?: { ok: boolean; status: string; message?: string } }>(`/address/provider?${region ? `region=${region}&` : ''}${probe ? 'probe=1' : ''}`),
  },
  ops: {
    cells: () => call<CellsHealth>('/ops/cells'),
    audit: (region?: string, entity?: string, op?: string) => {
      const q = new URLSearchParams();
      if (region) q.set('region', region);
      if (entity) q.set('entity', entity);
      if (op) q.set('op', op);
      const qs = q.toString();
      return call<AuditResponse>(`/ops/audit${qs ? `?${qs}` : ''}`);
    },
  },
  // Per-user security PIN (gates revealing sensitive fields like date of birth). Set via an
  // email-verified reset: request mints a one-time code (shown on screen) + a link emailed to the
  // registered address; the public reset endpoint completes it (token + code + new PIN).
  security: {
    pinStatus: () => call<{ configured: boolean }>('/security/pin'),
    verifyPin: (pin: string) => call<{ ok: boolean; configured: boolean }>('/security/pin/verify', { method: 'POST', body: JSON.stringify({ pin }) }),
    // PIN reset (email-verified): request → code on screen + emailed link; complete on the public page.
    resetRequest: () => call<ResetTicketResponse>('/security/pin/reset-request', { method: 'POST' }),
    // Password reset — same email-verified flow.
    passwordResetRequest: () => call<ResetTicketResponse>('/security/password/reset-request', { method: 'POST' }),
    resetInfo: (token: string) => call<{ valid: boolean; kind?: 'pin' | 'password' }>(`/public/security/reset?token=${encodeURIComponent(token)}`),
    resetPin: (token: string, code: string, pin: string) => call<{ ok: true }>('/public/security/pin/reset', { method: 'POST', body: JSON.stringify({ token, code, pin }) }),
    resetPassword: (token: string, code: string, password: string) => call<{ ok: true }>('/public/security/password/reset', { method: 'POST', body: JSON.stringify({ token, code, password }) }),
  },
  signup: (input: SignupInput) => call<AuthedPrincipal>('/auth/signup', { method: 'POST', body: JSON.stringify(input) }),
  login: (email: string, password: string) => call<AuthedPrincipal>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => call<{ ok: true }>('/auth/logout', { method: 'POST' }),
  me: () => call<MeResponse>('/auth/me'),
  setRegion: (region: RegionCode) => call<{ region: RegionCode }>('/auth/region', { method: 'POST', body: JSON.stringify({ region }) }),
  // Multi-account: one login can own several region-accounts and switch between them.
  accounts: () => call<AccountSummary[]>('/auth/accounts'),
  addAccount: (region: RegionCode, label?: string) =>
    call<MeResponse>('/auth/accounts', { method: 'POST', body: JSON.stringify({ region, label }) }),
  switchAccount: (circleId: string) =>
    call<MeResponse>('/auth/switch', { method: 'POST', body: JSON.stringify({ circleId }) }),
  // Claim: a managed family member provisions their own login from an emailed invite (public).
  claimInfo: (token: string) =>
    call<ClaimInfo>(`/claim/info?token=${encodeURIComponent(token)}`),
  claim: (token: string, password: string) =>
    call<MeResponse>('/claim', { method: 'POST', body: JSON.stringify({ token, password }) }),
  records: {
    list: (category?: string, type?: string, history?: boolean) => {
      const q = new URLSearchParams();
      if (category) q.set('category', category);
      if (type) q.set('type', type);
      if (history) q.set('history', '1');
      const qs = q.toString();
      return call<RecordItem[]>(`/records${qs ? `?${qs}` : ''}`);
    },
    counts: () => call<Record<string, number>>('/records/counts'),
    create: (input: CreateRecordInput) => call<RecordItem>('/records', { method: 'POST', body: JSON.stringify(input) }),
    update: (id: string, body: { title?: string; data?: Record<string, unknown> }) =>
      call<RecordItem>(`/records/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    extract: (body: { type: string; country: string; imageBase64: string; mime: string; fields: { key: string; label: string }[] }) =>
      call<{ configured: boolean; provider?: string; fields: Record<string, string>; error?: string }>('/records/extract', { method: 'POST', body: JSON.stringify(body) }),
    remove: (id: string) => call<{ ok: true }>(`/records/${id}`, { method: 'DELETE' }),
    addFile: (recordId: string, file: { name: string; mime: string; size: number; dataBase64: string }) =>
      call<RecordFileMeta>(`/records/${recordId}/files`, { method: 'POST', body: JSON.stringify(file) }),
  },
  // Governed country-specific guidance (org.anvaya.one via the dedapi federation channel).
  federation: {
    guidance: (type: string, country?: string) => {
      const q = new URLSearchParams({ type });
      if (country) q.set('country', country);
      return call<GuidanceResponse>(`/federation/guidance?${q.toString()}`);
    },
    compliance: (type: string, country?: string) => {
      const q = new URLSearchParams({ type });
      if (country) q.set('country', country);
      return call<ComplianceResponse>(`/federation/compliance?${q.toString()}`);
    },
    // Validate a draft record/profile against the governed rules (org.anvaya.one) before saving.
    validateProfile: (type: string, country: string, payload: Record<string, unknown>) =>
      call<{ valid: boolean; issues: { field?: string; message: string }[] }>('/federation/validate-profile', { method: 'POST', body: JSON.stringify({ type, country, payload }) }),
    // Company search/select via the governed dedapi channel (org.anvaya.one → Companies House for UK).
    // Used by the reusable Company control across the library — no free-text company names.
    orgSearch: (q: string, country?: string) => {
      const params = new URLSearchParams({ q });
      if (country) params.set('country', country);
      return call<{ query: string; results: OrgHit[] }>(`/federation/org/search?${params.toString()}`);
    },
  },
};

// A verified organisation returned by the governed company search (dedapi → Companies House).
export interface OrgHit { ref: string; name: string; domains: string[]; sector: string | null; country: string | null; verified: boolean }
