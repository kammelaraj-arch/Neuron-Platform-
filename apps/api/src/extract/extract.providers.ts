// Document OCR / vision extraction — turn a photo of a document into the record's field values.
// Provider-agnostic: supports an OpenAI-compatible chat-completions vision API and Anthropic's
// messages API. Credentials/model/endpoint are resolved PER FABRIC from admin config (never env).
// The model is asked to return ONLY a JSON object keyed by the requested field keys, so the
// result maps straight onto the capture form. Values are always shown for the user to VERIFY.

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
  const prompt = buildPrompt(input.docType, input.fields);
  const dataUrl = `data:${input.mime};base64,${input.imageBase64}`;
  const provider = (input.provider || 'openai').toLowerCase();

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
    if (!res.ok) throw new Error(`Vision provider error (${res.status})`);
    const json = await res.json() as { content?: Array<{ text?: string }> };
    return parseJsonObject(json.content?.map((c) => c.text ?? '').join('') ?? '', input.fields);
  }

  // OpenAI-compatible chat completions (default).
  const url = input.endpoint || 'https://api.openai.com/v1/chat/completions';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${input.apiKey}` },
    body: JSON.stringify({
      model: input.model || 'gpt-4o-mini', temperature: 0, max_tokens: 1024,
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: dataUrl } },
      ] }],
    }),
  });
  if (!res.ok) throw new Error(`Vision provider error (${res.status})`);
  const json = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  return parseJsonObject(json.choices?.[0]?.message?.content ?? '', input.fields);
}
