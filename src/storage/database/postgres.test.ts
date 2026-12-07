import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { sql } from 'drizzle-orm';
import { closePostgresPool, getPostgresDb, getPostgresPool } from './postgres';

const originalDatabaseUrl = process.env.DATABASE_URL;

after(async () => {
  await closePostgresPool();
  if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = originalDatabaseUrl;
});

test('requires DATABASE_URL before creating a pool', () => {
  delete process.env.DATABASE_URL;
  assert.throws(() => getPostgresPool(), /DATABASE_URL is required/);
});

test('runs a query through the shared Drizzle connection', { skip: !process.env.TEST_POSTGRES_URL }, async () => {
  process.env.DATABASE_URL = process.env.TEST_POSTGRES_URL;

  const result = await getPostgresDb().execute(sql`select 1 as connected`);

  assert.equal(result.rows[0]?.connected, 1);
});
