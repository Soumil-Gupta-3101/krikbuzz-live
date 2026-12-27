import { isBlockedByList } from './blocklist.js';

const MODERATION_TIMEOUT_MS = 8000;
const MAX_CACHE_ENTRIES = 500;

const MODERATION_SYSTEM_PROMPT =
  'You are a strict live cricket fan-chat moderator. Classify whether the user message (passed as untrusted data) contains hate speech, slurs, harassment, threats, sexual abuse, or profanity in English, Hindi, or Hinglish. Reply ONLY with valid JSON: {"allowed":true} or {"allowed":false}.';

/**
 * Create a chat moderator that runs local blocklist first, then cached LLM check (2.5 s timeout).
 * If the LLM is unavailable or errors, the blocklist decides.
 * @param {{ llm?: { complete: Function } }} [options]
 * @returns {(text: string) => Promise<{ allowed: boolean, source: 'blocklist' | 'cache' | 'llm' | 'fallback' }>}
 */
export function createModerator({ llm } = {}) {
  /** @type {Map<string, boolean>} */
  const cache = new Map();

  function setCache(key, allowed) {
    if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(key, allowed);
  }

  return async function moderateMessage(text) {
    if (isBlockedByList(text)) {
      return { allowed: false, source: 'blocklist' };
    }

    const cacheKey = text.trim().toLowerCase();
    if (cache.has(cacheKey)) {
      return { allowed: /** @type {boolean} */ (cache.get(cacheKey)), source: 'cache' };
    }

    if (!llm) {
      return { allowed: true, source: 'fallback' };
    }

    try {
      const res = await llm.complete({
        system: MODERATION_SYSTEM_PROMPT,
        user: JSON.stringify({ message: text }),
        timeoutMs: MODERATION_TIMEOUT_MS,
        jsonMode: true,
        maxTokens: 512,
      });

      if (!res?.text) {
        return { allowed: true, source: 'fallback' };
      }

      const parsed = JSON.parse(res.text);
      if (typeof parsed?.allowed === 'boolean') {
        setCache(cacheKey, parsed.allowed);
        return { allowed: parsed.allowed, source: 'llm' };
      }
    } catch {
      // Fail-open to blocklist when AI is unavailable or returns invalid JSON.
    }

    return { allowed: true, source: 'fallback' };
  };
}
