import { describe, expect, it, vi } from 'vitest';
import { createLlmClient } from '../src/ai/llm.js';

describe('LLM client', () => {
  it('uses Groq first when available', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'Great delivery!' } }] }),
    });

    const llm = createLlmClient({
      groqApiKey: 'gsk-test',
      geminiApiKey: 'gemini-test',
      fetchFn,
    });

    const res = await llm.complete({ system: 'sys', user: 'usr' });
    expect(res).toEqual({ text: 'Great delivery!', provider: 'groq' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toContain('api.groq.com');
  });

  it('cools down Groq for 60s on 429 and falls back to Gemini', async () => {
    let now = 10_000;
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Gemini reply' }] } }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Gemini second' }] } }] }),
      });

    const llm = createLlmClient({
      groqApiKey: 'gsk-test',
      geminiApiKey: 'gemini-test',
      fetchFn,
      nowFn: () => now,
    });

    const r1 = await llm.complete({ system: 'sys', user: 'u1' });
    expect(r1).toEqual({ text: 'Gemini reply', provider: 'gemini' });

    // Within 60s cooldown, Groq is skipped directly to Gemini
    now += 30_000;
    const r2 = await llm.complete({ system: 'sys', user: 'u2' });
    expect(r2).toEqual({ text: 'Gemini second', provider: 'gemini' });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('returns null when no keys are configured or both providers fail', async () => {
    const emptyLlm = createLlmClient({ groqApiKey: undefined, geminiApiKey: undefined });
    expect(await emptyLlm.complete({ system: 's', user: 'u' })).toBeNull();

    const failingFetch = vi.fn().mockRejectedValue(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
    const failingLlm = createLlmClient({
      groqApiKey: 'gsk-test',
      geminiApiKey: 'gemini-test',
      fetchFn: failingFetch,
    });
    expect(await failingLlm.complete({ system: 's', user: 'u' })).toBeNull();
  });

  it('sends reasoning_effort low & max_completion_tokens for gpt-oss-20b and thinkingLevel MINIMAL for gemini-3.5', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 400, text: async () => 'bad request' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: '{"allowed":true}' }] } }] }),
      });

    const llm = createLlmClient({
      groqApiKey: 'gsk-test',
      groqModel: 'openai/gpt-oss-20b',
      geminiApiKey: 'gemini-test',
      geminiModel: 'gemini-3.5-flash-lite',
      fetchFn,
    });

    const res = await llm.complete({ system: 'sys', user: 'usr', jsonMode: true, maxTokens: 32 });
    expect(res).toEqual({ text: '{"allowed":true}', provider: 'gemini' });

    const groqBody = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(groqBody.reasoning_effort).toBe('low');
    expect(groqBody.max_completion_tokens).toBeGreaterThanOrEqual(512);
    expect(groqBody.max_tokens).toBeUndefined();

    const geminiBody = JSON.parse(fetchFn.mock.calls[1][1].body);
    expect(geminiBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
  });
});
