import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { signAuthToken } from '../src/auth/routes.js';
import { createModerator } from '../src/chat/moderation.js';

function createMemoryChatPool() {
  const messages = [];
  let nextId = 1;

  return {
    messages,
    async query(sql, params = []) {
      if (sql.includes('FROM chat_messages c')) {
        const limit = Number(params[1] ?? 50);
        return {
          rows: messages
            .filter((m) => m.match_id === params[0])
            .slice(-limit)
            .reverse(),
        };
      }
      if (sql.includes('INSERT INTO chat_messages')) {
        const [match_id, user_id, text] = params;
        const row = {
          id: nextId++,
          match_id,
          user_id,
          user_name: `Fan ${user_id}`,
          text,
          created_at: new Date(),
        };
        messages.push(row);
        return { rows: [row] };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

describe('chat API and rate limit', () => {
  const jwtSecret = 'test-jwt-secret-at-least-32-chars-long';

  it('requires auth to post, validates 1..280 chars, and returns chat history publicly', async () => {
    const pool = createMemoryChatPool();
    const app = createApp({ pool, simulator: /** @type {any} */ ({ getSnapshot: () => ({}), getBallsSince: () => [] }), jwtSecret });
    const token = signAuthToken({ id: 'fan-1', role: 'fan' }, jwtSecret);

    const unauth = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello' });
    expect(unauth.status).toBe(401);

    const tooLong = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'a'.repeat(281) });
    expect(tooLong.status).toBe(400);

    const ok = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'What a shot!' });
    expect(ok.status).toBe(201);
    expect(ok.body.message.text).toBe('What a shot!');

    const hist = await request(app).get('/api/matches/demo/chat');
    expect(hist.status).toBe(200);
    expect(hist.body.messages).toHaveLength(1);
    expect(hist.body.messages[0].text).toBe('What a shot!');
  });

  it('blocks the 6th message within 10 seconds with 429', async () => {
    const pool = createMemoryChatPool();
    const app = createApp({ pool, simulator: /** @type {any} */ ({ getSnapshot: () => ({}), getBallsSince: () => [] }), jwtSecret });
    const token = signAuthToken({ id: 'fan-spam', role: 'fan' }, jwtSecret);

    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `msg ${i}` });
      expect(res.status).toBe(201);
    }

    const sixth = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'msg 6' });
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('RATE_LIMITED');
  });

  it('blocks English and Hindi/Hinglish abuse with 422 without storing or broadcasting', async () => {
    const pool = createMemoryChatPool();
    const onChatMessage = vi.fn();
    const llm = { complete: vi.fn().mockResolvedValue({ text: '{"allowed":true}' }) };
    const moderateMessage = createModerator({ llm });

    const app = createApp({
      pool,
      simulator: /** @type {any} */ ({ getSnapshot: () => ({}), getBallsSince: () => [] }),
      jwtSecret,
      moderateMessage,
      onChatMessage,
    });
    const token = signAuthToken({ id: 'fan-abuse', role: 'fan' }, jwtSecret);

    const eng = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'You are an asshole' });
    expect(eng.status).toBe(422);
    expect(eng.body.error.code).toBe('CHAT_BLOCKED');

    const hinglish = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'kya chutiya bowling hai' });
    expect(hinglish.status).toBe(422);

    expect(pool.messages).toHaveLength(0);
    expect(onChatMessage).not.toHaveBeenCalled();
  });

  it('blocks LLM-flagged abuse with 422 and falls back to blocklist during AI outage', async () => {
    const pool = createMemoryChatPool();
    const onChatMessage = vi.fn();
    const llm = {
      complete: vi
        .fn()
        .mockResolvedValueOnce({ text: '{"allowed":false}' })
        .mockRejectedValueOnce(new Error('AI outage')),
    };
    const moderateMessage = createModerator({ llm });

    const app = createApp({
      pool,
      simulator: /** @type {any} */ ({ getSnapshot: () => ({}), getBallsSince: () => [] }),
      jwtSecret,
      moderateMessage,
      onChatMessage,
    });
    const token = signAuthToken({ id: 'fan-llm', role: 'fan' }, jwtSecret);

    // Subtle abuse caught by LLM -> 422
    const subtle = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'subtle toxic threat' });
    expect(subtle.status).toBe(422);
    expect(onChatMessage).not.toHaveBeenCalled();

    // During AI outage, clean message is allowed (201) and broadcast
    const clean = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Great match!' });
    expect(clean.status).toBe(201);
    expect(onChatMessage).toHaveBeenCalledTimes(1);
  });
});
