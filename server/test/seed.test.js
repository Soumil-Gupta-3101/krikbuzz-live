import { describe, expect, it, vi } from 'vitest';
import { seedDatabase } from '../src/db/seed.js';

describe('database seed', () => {
  it('seeds demo match and upserts admin and fan accounts idempotently', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const pool = { query };

    const res1 = await seedDatabase(pool, {
      ADMIN_EMAIL: 'Admin@Example.com',
      ADMIN_PASSWORD: 'admin-password-123',
      FAN_EMAIL: 'Fan@Example.com',
      FAN_PASSWORD: 'fan-password-123',
    });
    expect(res1.seededRoles).toEqual(['admin', 'fan']);
    // 1 ensureDemoMatch + 2 user upserts
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[1][1][0]).toBe('admin@example.com');
    expect(query.mock.calls[1][1][3]).toBe('admin');
    expect(query.mock.calls[2][1][0]).toBe('fan@example.com');
    expect(query.mock.calls[2][1][3]).toBe('fan');

    // Safe to run repeatedly
    const res2 = await seedDatabase(pool, {
      ADMIN_EMAIL: 'Admin@Example.com',
      ADMIN_PASSWORD: 'admin-password-123',
      FAN_EMAIL: 'Fan@Example.com',
      FAN_PASSWORD: 'fan-password-123',
    });
    expect(res2.seededRoles).toEqual(['admin', 'fan']);
  });
});
