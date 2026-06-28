// Connection-type catalogue — the metadata that describes EVERY kind of data source a fabric
// can connect to, and the typed configuration each kind needs (connection strings, URLs,
// keys, credentials …). This is schema/metadata (not business data): the admin picks a type
// and the UI renders the right fields. NOTHING is hard-coded in env — all configuration is
// entered per fabric and stored encrypted. Add new connection types here.

export interface ConfigFieldDef {
  key: string;
  label: string;
  /** Rendering/validation hint. */
  type?: 'text' | 'password' | 'number' | 'url' | 'boolean';
  /** Stored encrypted and never returned to the client. */
  secret?: boolean;
  required?: boolean;
  placeholder?: string;
}

export interface ConnectionTypeDef {
  kind: string;
  label: string;
  group: 'Database' | 'API' | 'Address' | 'Contacts' | 'Storage' | 'Messaging' | 'AI & OCR' | 'Federation';
  /** What the platform uses this kind for internally (resolution), if any. */
  fields: ConfigFieldDef[];
}

export const CONNECTION_TYPES: ConnectionTypeDef[] = [
  // --- Databases ---
  { kind: 'postgres', label: 'PostgreSQL', group: 'Database', fields: [
    { key: 'connection_string', label: 'Connection string', type: 'password', secret: true, placeholder: 'postgres://user:pass@host:5432/db' },
    { key: 'host', label: 'Host' }, { key: 'port', label: 'Port', type: 'number' },
    { key: 'database', label: 'Database' }, { key: 'user', label: 'User' },
    { key: 'password', label: 'Password', type: 'password', secret: true }, { key: 'ssl', label: 'Use SSL', type: 'boolean' },
  ] },
  { kind: 'mysql', label: 'MySQL / MariaDB', group: 'Database', fields: [
    { key: 'connection_string', label: 'Connection string', type: 'password', secret: true, placeholder: 'mysql://user:pass@host:3306/db' },
    { key: 'host', label: 'Host' }, { key: 'port', label: 'Port', type: 'number' },
    { key: 'database', label: 'Database' }, { key: 'user', label: 'User' }, { key: 'password', label: 'Password', type: 'password', secret: true },
  ] },
  { kind: 'mssql', label: 'SQL Server', group: 'Database', fields: [
    { key: 'connection_string', label: 'Connection string', type: 'password', secret: true },
    { key: 'host', label: 'Host' }, { key: 'port', label: 'Port', type: 'number' }, { key: 'database', label: 'Database' },
    { key: 'user', label: 'User' }, { key: 'password', label: 'Password', type: 'password', secret: true },
  ] },
  { kind: 'mongodb', label: 'MongoDB', group: 'Database', fields: [
    { key: 'connection_string', label: 'Connection URI', type: 'password', secret: true, placeholder: 'mongodb+srv://…' },
  ] },
  // --- APIs ---
  { kind: 'rest_api', label: 'REST API', group: 'API', fields: [
    { key: 'base_url', label: 'Base URL', type: 'url', required: true, placeholder: 'https://api.example.com' },
    { key: 'api_key', label: 'API key', type: 'password', secret: true },
    { key: 'auth_header', label: 'Auth header name', placeholder: 'Authorization' },
    { key: 'bearer_token', label: 'Bearer token', type: 'password', secret: true },
  ] },
  { kind: 'graphql', label: 'GraphQL API', group: 'API', fields: [
    { key: 'endpoint', label: 'Endpoint URL', type: 'url', required: true }, { key: 'bearer_token', label: 'Bearer token', type: 'password', secret: true },
  ] },
  { kind: 'soap', label: 'SOAP / WSDL', group: 'API', fields: [
    { key: 'wsdl_url', label: 'WSDL URL', type: 'url', required: true }, { key: 'username', label: 'Username' }, { key: 'password', label: 'Password', type: 'password', secret: true },
  ] },
  // --- Address providers (used by the address control, per fabric) ---
  { kind: 'google_maps', label: 'Google Maps (address — India / US)', group: 'Address', fields: [
    { key: 'api_key', label: 'Server key (no referrer restriction — for address search)', type: 'password', secret: true, required: true },
    { key: 'browser_key', label: 'Browser key (HTTP-referrer restricted to anvaya.one — for the map picker; optional, falls back to the server key)', type: 'password', secret: true },
  ] },
  { kind: 'ideal_postcodes', label: 'Ideal Postcodes (address — UK house-level)', group: 'Address', fields: [
    { key: 'api_key', label: 'API key', type: 'password', secret: true, required: true },
  ] },
  // --- Document OCR / AI vision (auto-fill a record from a photo of the document) ---
  // Default is FREE in-process Tesseract (no key). Add a key only to switch to a cloud vision model.
  { kind: 'document_ai', label: 'Document OCR / AI vision (auto-fill from a photo)', group: 'AI & OCR', fields: [
    { key: 'provider', label: 'Provider (tesseract = free default · openai · anthropic)', placeholder: 'tesseract' },
    { key: 'api_key', label: 'API key (only for openai / anthropic)', type: 'password', secret: true },
    { key: 'model', label: 'Model (cloud only)', placeholder: 'gpt-4o-mini / claude-3-5-sonnet-latest' },
    { key: 'endpoint', label: 'API endpoint (optional override)', type: 'url' },
  ] },
  // --- LLM (self-hosted Ollama / any OpenAI-compatible chat endpoint), per fabric ---
  { kind: 'ollama', label: 'Ollama / OpenAI-compatible LLM (self-hosted)', group: 'AI & OCR', fields: [
    { key: 'endpoint', label: 'Chat completions endpoint', type: 'url', required: true, placeholder: 'https://dslm.shital.org.uk:8443/api/chat/completions' },
    { key: 'api_key', label: 'Bearer token', type: 'password', secret: true },
    { key: 'model', label: 'Model', placeholder: 'gemma2:2b' },
  ] },
  // --- Federation: PRIVILEGED, trusted inter-platform link (NOT an external 3rd-party source) ---
  // The connection to the separate Organisation platform (org.Anvaya.one). Until its endpoint is
  // configured here, the fabric serves a built-in org-mock so the federation seam works end-to-end.
  { kind: 'org_federation', label: 'Organisation platform (federation — privileged)', group: 'Federation', fields: [
    { key: 'endpoint', label: 'Org platform federation endpoint', type: 'url', placeholder: 'https://api.org.anvaya.one/federation/org' },
    { key: 'api_key', label: 'Federation bearer token', type: 'password', secret: true },
  ] },
  // Companies House — the authoritative UK company registry (free API). Verifies companies by NAME
  // or number (CH has no website/domain data). Configure the free API key to switch verification on.
  { kind: 'companies_house', label: 'Companies House (UK registry — federation)', group: 'Federation', fields: [
    { key: 'api_key', label: 'Companies House REST API key', type: 'password', secret: true, required: true },
    { key: 'base_url', label: 'API base (optional override)', type: 'url', placeholder: 'https://api.company-information.service.gov.uk' },
  ] },
  // --- Contacts import (OAuth, per fabric) ---
  { kind: 'google_oauth', label: 'Google OAuth (Gmail contacts)', group: 'Contacts', fields: [
    { key: 'client_id', label: 'Client ID', required: true }, { key: 'client_secret', label: 'Client secret', type: 'password', secret: true, required: true },
    { key: 'redirect_base', label: 'OAuth redirect base (API URL)', type: 'url', placeholder: 'https://api.anvaya.one' },
    { key: 'app_base', label: 'App base (web URL)', type: 'url', placeholder: 'https://anvaya.one' },
  ] },
  { kind: 'microsoft_oauth', label: 'Microsoft OAuth (Outlook contacts)', group: 'Contacts', fields: [
    { key: 'client_id', label: 'Client ID', required: true }, { key: 'client_secret', label: 'Client secret', type: 'password', secret: true, required: true },
    { key: 'redirect_base', label: 'OAuth redirect base (API URL)', type: 'url', placeholder: 'https://api.anvaya.one' },
    { key: 'app_base', label: 'App base (web URL)', type: 'url', placeholder: 'https://anvaya.one' },
  ] },
  // --- Storage & messaging ---
  { kind: 's3', label: 'S3-compatible storage', group: 'Storage', fields: [
    { key: 'endpoint', label: 'Endpoint', type: 'url' }, { key: 'region', label: 'Region' }, { key: 'bucket', label: 'Bucket' },
    { key: 'access_key_id', label: 'Access key ID', secret: true }, { key: 'secret_access_key', label: 'Secret access key', type: 'password', secret: true },
  ] },
  { kind: 'sftp', label: 'SFTP', group: 'Storage', fields: [
    { key: 'host', label: 'Host', required: true }, { key: 'port', label: 'Port', type: 'number' }, { key: 'username', label: 'Username' },
    { key: 'password', label: 'Password', type: 'password', secret: true }, { key: 'private_key', label: 'Private key', type: 'password', secret: true },
  ] },
  { kind: 'smtp', label: 'SMTP email (platform relay — system mail e.g. reset links)', group: 'Messaging', fields: [
    { key: 'host', label: 'Host (Gmail: smtp.gmail.com)', required: true, placeholder: 'smtp.gmail.com' },
    { key: 'port', label: 'Port (587 = STARTTLS, 465 = SSL)', type: 'number', placeholder: '587' },
    { key: 'username', label: 'Username (your Gmail address)', placeholder: 'name@gmail.com' },
    { key: 'password', label: 'App password (Google: 16-char app password, not your login password)', type: 'password', secret: true },
    { key: 'from', label: 'From address (defaults to the username)', placeholder: 'name@gmail.com' },
  ] },
];

// Record WHICH external account each integration uses (e.g. kammelaraj@gmail.com for Gmail, the
// Ideal Postcodes account email). Stored against the data source for traceability/management;
// non-secret. Added to every non-database integration so it's captured consistently. Databases
// already carry their own user field.
const ACCOUNT_FIELD: ConfigFieldDef = { key: 'account', label: 'Account used for this integration (email / login)', placeholder: 'name@example.com' };
for (const t of CONNECTION_TYPES) {
  if (t.group !== 'Database' && !t.fields.some((f) => f.key === 'account')) t.fields.unshift(ACCOUNT_FIELD);
}

const BY_KIND = new Map(CONNECTION_TYPES.map((t) => [t.kind, t]));
export const connectionType = (kind: string): ConnectionTypeDef | undefined => BY_KIND.get(kind);
export const isConnectionKind = (kind: string): boolean => BY_KIND.has(kind);
export const isSecretField = (kind: string, key: string): boolean =>
  Boolean(BY_KIND.get(kind)?.fields.find((f) => f.key === key)?.secret);
