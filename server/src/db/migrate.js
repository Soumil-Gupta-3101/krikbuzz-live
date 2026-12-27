import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { closePool, getPool } from './pool.js';
import { log } from '../lib/log.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

/**
 * Apply schema.sql idempotently to the configured database.
 * @param {import('pg').Pool} [pool]
 * @returns {Promise<void>}
 */
export async function runMigrations(pool = getPool()) {
  const sql = await fs.readFile(SCHEMA_PATH, 'utf8');
  await pool.query(sql);
  log('info', 'db_migrated');
}

const isEntrypoint =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  try {
    await runMigrations();
  } catch (err) {
    log('error', 'db_migrate_failed', { message: err?.message ?? 'Unknown error' });
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
