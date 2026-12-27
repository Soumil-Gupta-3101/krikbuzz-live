import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { config } from '../config.js';
import { log } from '../lib/log.js';
import { closePool, getPool } from './pool.js';
import { ensureDemoMatch } from './repos.js';

const BCRYPT_COST = 10;

/**
 * Upsert a seeded user account idempotently.
 * @param {import('pg').Pool} pool
 * @param {{ email: string, password: string, name: string, role: 'admin' | 'fan' }} account
 */
async function upsertSeedUser(pool, { email, password, name, role }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  await pool.query(
    `INSERT INTO users (email, password_hash, name, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO UPDATE
     SET password_hash = EXCLUDED.password_hash,
         name = EXCLUDED.name,
         role = EXCLUDED.role`,
    [email.trim().toLowerCase(), passwordHash, name, role],
  );
}

/**
 * Seed demo match and configured admin/fan accounts idempotently.
 * @param {import('pg').Pool} [pool]
 * @param {typeof config} [envConfig]
 * @returns {Promise<{ seededRoles: string[] }>}
 */
export async function seedDatabase(pool = getPool(), envConfig = config) {
  await ensureDemoMatch(pool);
  /** @type {string[]} */
  const seededRoles = [];

  if (envConfig.ADMIN_EMAIL && envConfig.ADMIN_PASSWORD) {
    await upsertSeedUser(pool, {
      email: envConfig.ADMIN_EMAIL,
      password: envConfig.ADMIN_PASSWORD,
      name: 'Match Admin',
      role: 'admin',
    });
    seededRoles.push('admin');
  }

  if (envConfig.FAN_EMAIL && envConfig.FAN_PASSWORD) {
    await upsertSeedUser(pool, {
      email: envConfig.FAN_EMAIL,
      password: envConfig.FAN_PASSWORD,
      name: 'Test Fan',
      role: 'fan',
    });
    seededRoles.push('fan');
  }

  log('info', 'db_seeded', { accounts: seededRoles });
  return { seededRoles };
}

const isEntrypoint =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  try {
    await seedDatabase();
  } catch (err) {
    log('error', 'db_seed_failed', { message: err?.message ?? 'Unknown error' });
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
