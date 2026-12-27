import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

/** @type {pg.Pool | null} */
let poolInstance = null;

/**
 * Determine whether SSL should be enabled for the given connection string.
 * Supabase and hosted Postgres require SSL; local Postgres typically does not.
 * @param {string} connectionString
 * @returns {boolean | { rejectUnauthorized: boolean }}
 */
function resolveSsl(connectionString) {
  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  if (isLocal || connectionString.includes('sslmode=disable')) {
    return false;
  }
  return { rejectUnauthorized: false };
}

/**
 * Get or create the shared Postgres connection pool.
 * @param {string} [connectionString]
 * @returns {pg.Pool}
 */
export function getPool(connectionString = config.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to connect to Postgres');
  }
  if (!poolInstance) {
    poolInstance = new Pool({
      connectionString,
      ssl: resolveSsl(connectionString),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return poolInstance;
}

/**
 * Close the shared Postgres connection pool if open.
 * @returns {Promise<void>}
 */
export async function closePool() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
