// Document OCR / vision extraction — turn a photo of a document into the record's field values.
// Provider-agnostic, with a FREE default:
//   * tesseract (DEFAULT) — open-source OCR running IN-PROCESS; the image never leaves the box and
//     there is no API key or per-call cost. Text is mapped to fields via MRZ parsing (passports) +
//     best-effort label matching.
//   * openai / anthropic (OPTIONAL) — higher-accuracy vision models; enabled per fabric by adding
//     an API key in Configuration management. Asked to return ONLY a JSON object keyed by field keys.
// Credentials/model/endpoint are resolved PER FABRIC from admin config (never env). Values are
// always shown for the user to VERIFY before saving.

import { parseTd3 } from '@anvaya/domain';

export interface ExtractField { key: string; label: string }
export interface ExtractInput {
  provider: string; apiKey: string; model: string; endpoint?: string;
  imageBase64: string; mime: string; docType: string; fields: ExtractField[];
}

function buildPrompt(docType: string, fields: ExtractField[]): string {
  const lines = fields.map((f) => `- ${f.key}: ${f.label}`).join('\n');
  return [
    `You are reading a photo/scan of a "${docType.replace(/_/g, ' ')}" document.`,
    'Extract the following fields. Return ONLY a single minified JSON object whose keys are EXACTLY these keys',
    '(no extra keys, no commentary). Use the exact text from the document; for dates use YYYY-MM-DD;',
    'use an empty string "" if a field is not visible. Fields:',
    lines,
  ].join('\n');
}

function parseJsonObject(text: string, fields: ExtractField[]): Record<string, string> {
  const m = text.match(/\{[\s\S]*\}/);
  let obj: Record<string, unknown> = {};
  if (m) { try { obj = JSON.parse(m[0]) as Record<string, unknown>; } catch { obj = {}; } }
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = obj[f.key];
    if (v != null && String(v).trim() !== '') out[f.key] = String(v).trim();
  }
  return out;
}

export async function extractFields(input: ExtractInput): Promise<Record<string, string>> {
  const provider = (input.provider || 'tesseract').toLowerCase();

  // FREE default — local Tesseract OCR. No key, no network, no per-call cost.
  if (provider === 'tesseract') return extractWithTesseract(input);

  const prompt = buildPrompt(input.docType, input.fields);
  const dataUrl = `data:${input.mime};base64,${input.imageBase64}`;

  if (provider === 'anthropic') {
    const url = input.endpoint || 'https://api.anthropic.com/v1/messages';
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': input.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: input.model || 'claude-3-5-sonnet-latest', max_tokens: 1024,
        messages: [{ role: 'user', content: [
          { type: 'text', text: prompt },
          { type: 'image', source: { type: 'base64', media_type: input.mime, data: input.imageBase64 } },
        ] }],
      }),
    });
    if (!res.ok) throw new Error(await providerError('Anthropic', res));
    const json = await res.json() as { content?: Array<{ text?: string }> };
    return parseJsonObject(json.content?.map((c) => c.text ?? '').join('') ?? '', input.fields);
  }

  // OpenAI-compatible chat completions (default). response_format forces valid JSON so the field
  // parse can't fail on prose; temperature 0 keeps extraction deterministic.
  const url = input.endpoint || 'https://api.openai.com/v1/chat/completions';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${input.apiKey}` },
    body: JSON.stringify({
      model: input.model || 'gpt-4o-mini', temperature: 0, max_tokens: 1024,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: dataUrl } },
      ] }],
    }),
  });
  if (!res.ok) throw new Error(await providerError('OpenAI', res));
  const json = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  return parseJsonObject(json.choices?.[0]?.message?.content ?? '', input.fields);
}

/** Human-readable error from a failed provider response (status + API message), so the user sees
 *  WHY it failed (bad key, unknown model, rate limit) rather than a bare status code. */
async function providerError(name: string, res: Response): Promise<string> {
  let detail = '';
  try {
    const body = await res.json() as { error?: { message?: string } };
    detail = body?.error?.message ? `: ${body.error.message}` : '';
  } catch { /* non-JSON body */ }
  if (res.status === 401) return `${name} rejected the API key (401) — check the key in Configuration management.`;
  if (res.status === 404) return `${name} model not found (404)${detail} — check the model name.`;
  if (res.status === 429) return `${name} rate limit / quota exceeded (429)${detail}.`;
  return `${name} error (${res.status})${detail}`;
}

// --- Free, in-process Tesseract OCR -------------------------------------------------------------
// Runs the open-source engine locally (WASM) — the image never leaves the server. Lower accuracy
// on messy phone photos than the cloud vision models, but free + private; the user verifies.
async function extractWithTesseract(input: ExtractInput): Promise<Record<string, string>> {
  const { createWorker } = await import('tesseract.js');
  // Cache the language data on disk so it's downloaded at most once.
  const worker = await createWorker('eng', 1, { cachePath: '/tmp/anvaya-tesseract' });
  try {
    const { data } = await worker.recognize(Buffer.from(input.imageBase64, 'base64'));
    return mapTextToFields(data.text ?? '', input.fields, input.docType);
  } finally {
    await worker.terminate();
  }
}

/** Map raw OCR text onto the requested fields: MRZ (passports) first, then label matching. */
function mapTextToFields(text: string, fields: ExtractField[], _docType: string): Record<string, string> {
  const out: Record<string, string> = {};
  // 1) Machine-readable zone (passports / TD3 IDs) — the most reliable signal.
  const mrz = findMrz(text);
  if (mrz) {
    const r = parseTd3(mrz);
    if (r) {
      const m: Record<string, string> = {
        passportNo: r.passportNumber, surname: r.surname, givenNames: r.givenNames,
        nationality: r.nationality, dateOfBirth: r.dateOfBirth, sex: r.sex,
        dateOfExpiry: r.dateOfExpiry, countryCode: r.issuingCountry, mrz,
      };
      for (const f of fields) if (m[f.key]) out[f.key] = m[f.key]!;
    }
  }
  // 2) Best-effort label matching for the remaining fields.
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const f of fields) {
    if (out[f.key]) continue;
    const v = matchByLabel(lines, f.label);
    if (v) out[f.key] = v;
  }
  return out;
}

/** Find the last two MRZ-looking lines (uppercase A–Z/0–9/`<`, ~30–44 chars, containing `<`). */
function findMrz(text: string): string | null {
  const cand = text.split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, '').toUpperCase())
    .filter((l) => l.length >= 28 && l.length <= 46 && /^[A-Z0-9<]+$/.test(l) && l.includes('<'));
  return cand.length >= 2 ? cand.slice(-2).join('\n') : null;
}

/** Pull a value for a field by locating its label on a line and taking the trailing text. */
function matchByLabel(lines: string[], label: string): string | null {
  const words = label.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2);
  if (!words.length) return null;
  for (const line of lines) {
    const lower = line.toLowerCase();
    const hits = words.filter((w) => lower.includes(w)).length;
    if (hits < Math.ceil(words.length / 2)) continue;
    let v: string;
    const colon = line.indexOf(':');
    if (colon >= 0) {
      v = line.slice(colon + 1).trim();
    } else {
      let rest = line;
      for (const w of words) rest = rest.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '');
      v = rest.replace(/[:\-–]/g, ' ').replace(/\s+/g, ' ').trim();
    }
    if (v && v.length <= 48 && /[a-z0-9]/i.test(v)) return v;
  }
  return null;
}
