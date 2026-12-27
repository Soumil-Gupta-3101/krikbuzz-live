import { config } from '../config.js';
import { log } from '../lib/log.js';

const COOLDOWN_MS = 60_000;
const DEFAULT_GROQ_MODEL = 'llama-3.1-8b-instant';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

/**
 * Create an LLM client that tries Groq first, then Google Gemini,
 * with per-provider 60 s cooldown on 429 or timeout.
 * @param {{
 *   groqApiKey?: string,
 *   groqModel?: string,
 *   geminiApiKey?: string,
 *   geminiModel?: string,
 *   fetchFn?: typeof fetch,
 *   nowFn?: () => number,
 * }} [options]
 */
export function createLlmClient({
  groqApiKey = config.GROQ_API_KEY,
  groqModel = config.GROQ_MODEL || DEFAULT_GROQ_MODEL,
  geminiApiKey = config.GEMINI_API_KEY,
  geminiModel = config.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fetchFn = fetch,
  nowFn = () => Date.now(),
} = {}) {
  const cooldownUntil = {
    groq: 0,
    gemini: 0,
  };

  function isCoolingDown(provider) {
    return nowFn() < cooldownUntil[provider];
  }

  function markCooldown(provider, reason) {
    cooldownUntil[provider] = nowFn() + COOLDOWN_MS;
    log('warn', 'llm_provider_cooldown', { provider, reason, cooldownMs: COOLDOWN_MS });
  }

  async function callGroq({ system, user, timeoutMs, jsonMode, maxTokens }) {
    const res = await fetchFn('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqApiKey}`,
      },
      body: JSON.stringify({
        model: groqModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.2,
        max_tokens: maxTokens,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 429) {
      markCooldown('groq', 'rate_limit_429');
      return null;
    }
    if (!res.ok) {
      log('warn', 'llm_provider_error', { provider: 'groq', status: res.status });
      return null;
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    return text ? { text, provider: 'groq' } : null;
  }

  async function callGemini({ system, user, timeoutMs, jsonMode, maxTokens }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: maxTokens,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 429) {
      markCooldown('gemini', 'rate_limit_429');
      return null;
    }
    if (!res.ok) {
      log('warn', 'llm_provider_error', { provider: 'gemini', status: res.status });
      return null;
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text ? { text, provider: 'gemini' } : null;
  }

  /**
   * Generate a completion using Groq then Gemini. Returns null if unavailable.
   * @param {{ system: string, user: string, timeoutMs?: number, jsonMode?: boolean, maxTokens?: number }} params
   * @returns {Promise<{ text: string, provider: 'groq' | 'gemini' } | null>}
   */
  async function complete({ system, user, timeoutMs = 4000, jsonMode = false, maxTokens = 300 }) {
    if (groqApiKey && !isCoolingDown('groq')) {
      try {
        const res = await callGroq({ system, user, timeoutMs, jsonMode, maxTokens });
        if (res) return res;
      } catch (err) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          markCooldown('groq', 'timeout');
        } else {
          log('warn', 'llm_call_failed', { provider: 'groq', message: err?.message ?? 'Error' });
        }
      }
    }

    if (geminiApiKey && !isCoolingDown('gemini')) {
      try {
        const res = await callGemini({ system, user, timeoutMs, jsonMode, maxTokens });
        if (res) return res;
      } catch (err) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          markCooldown('gemini', 'timeout');
        } else {
          log('warn', 'llm_call_failed', { provider: 'gemini', message: err?.message ?? 'Error' });
        }
      }
    }

    return null;
  }

  return { complete };
}
