// LLM access for the Fabric — a self-hosted Ollama (or any OpenAI-compatible /chat/completions
// endpoint). Endpoint + bearer token + model are resolved PER FABRIC from admin config (the
// `ollama` data source); nothing is hard-coded and the token is sealed at rest by SettingsService.

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface LlmConfig { endpoint: string; apiKey: string; model: string }

/** Call an OpenAI-compatible chat-completions endpoint. Returns the assistant text or an error. */
export async function chatComplete(cfg: LlmConfig, messages: ChatMessage[]): Promise<{ text: string | null; error: string | null }> {
  if (!cfg.endpoint) return { text: null, error: 'no endpoint configured' };
  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}) },
      body: JSON.stringify({ model: cfg.model || 'gemma2:2b', messages }),
    });
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json() as { error?: { message?: string } | string }; detail = typeof j.error === 'string' ? j.error : j.error?.message ?? ''; } catch { /* non-JSON */ }
      return { text: null, error: `LLM endpoint ${res.status}${detail ? ': ' + detail : ''}` };
    }
    const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return { text: j.choices?.[0]?.message?.content ?? '', error: null };
  } catch (e) {
    return { text: null, error: `network: ${e instanceof Error ? e.message : 'request failed'}` };
  }
}
