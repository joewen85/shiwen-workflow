import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './shared/schema';

let pool: Pool | undefined;
let database: NodePgDatabase<typeof schema> | undefined;

export function getPostgresPool(): Pool {
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for PostgreSQL mode.');
  }

  pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  pool.on('error', () => {
    console.error('Unexpected PostgreSQL pool error');
  });

  return pool;
}

export function getPostgresDb(): NodePgDatabase<typeof schema> {
  database ??= drizzle(getPostgresPool(), { schema });
  return database;
}

export async function closePostgresPool(): Promise<void> {
  if (!pool) return;

  await pool.end();
  pool = undefined;
  database = undefined;
}
