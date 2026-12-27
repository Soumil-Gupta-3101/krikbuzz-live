import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

function createMemoryUserPool() {
  /** @type {Array<{ id: string, email: string, password_hash: string, name: string, role: string }>} */
  const users = [];

  return {
    async query(sql, params = []) {
      if (sql.includes('INSERT INTO users')) {
        const [email, password_hash, name, role] = params;
        if (users.some((u) => u.email === email)) {
          throw Object.assign(new Error('duplicate email'), { code: '23505' });
        }
        const user = {
          id: crypto.randomUUID(),
          email,
          password_hash,
          name,
          role,
        };
        users.push(user);
        return { rows: [{ id: user.id, email: user.email, name: user.name, role: user.role }] };
      }
      if (sql.includes('FROM users') && sql.includes('WHERE email = $1')) {
        const found = users.find((u) => u.email === params[0]);
        return { rows: found ? [found] : [] };
      }
      if (sql.includes('FROM users') && sql.includes('WHERE id = $1')) {
        const found = users.find((u) => u.id === params[0]);
        return {
          rows: found
            ? [{ id: found.id, email: found.email, name: found.name, role: found.role }]
            : [],
        };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

describe('auth signup and login', () => {
  const jwtSecret = 'test-jwt-secret-at-least-32-chars-long';

  it('signs up a fan, ignores injected role, lowercases email, and omits passwordHash', async () => {
    const pool = createMemoryUserPool();
    const app = createApp({ pool, jwtSecret });

    const res = await request(app).post('/api/auth/signup').send({
      email: 'FanUser@Example.COM',
      password: 'password123',
      name: 'Fan User',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toEqual({
      id: expect.any(String),
      email: 'fanuser@example.com',
      name: 'Fan User',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password_hash).toBeUndefined();
  });

  it('rejects duplicate email with 409', async () => {
    const pool = createMemoryUserPool();
    const app = createApp({ pool, jwtSecret });

    await request(app).post('/api/auth/signup').send({
      email: 'dup@example.com',
      password: 'password123',
      name: 'First',
    });

    const dup = await request(app).post('/api/auth/signup').send({
      email: 'DUP@example.com',
      password: 'password123',
      name: 'Second',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_EXISTS');
  });

  it('logs in with valid credentials and rejects wrong password with 401', async () => {
    const pool = createMemoryUserPool();
    const app = createApp({ pool, jwtSecret });

    await request(app).post('/api/auth/signup').send({
      email: 'login@example.com',
      password: 'correct-password',
      name: 'Login User',
    });

    const ok = await request(app).post('/api/auth/login').send({
      email: 'LOGIN@example.com',
      password: 'correct-password',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.user.email).toBe('login@example.com');
    expect(ok.body.user.passwordHash).toBeUndefined();

    const bad = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'wrong-password',
    });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});
