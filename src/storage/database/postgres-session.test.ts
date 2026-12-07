import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { DELETE, GET, POST } from '../../app/api/auth/session/route';
import { closePostgresPool, getPostgresPool } from './postgres';

test('session routes return safe diagnostics when the PostgreSQL query fails', async (t) => {
  const environment = {
    DATABASE_URL: 'postgresql://test:secret@localhost/test',
    COZE_SUPABASE_URL: '',
    COZE_SUPABASE_ANON_KEY: '',
  };
  const previous = Object.fromEntries(Object.keys(environment).map(key => [key, process.env[key]]));
  Object.assign(process.env, environment);
  t.after(async () => {
    await closePostgresPool();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const log = t.mock.method(console, 'error', () => {});
  let code = '42P01';
  t.mock.method(getPostgresPool(), 'query', async () => {
    throw Object.assign(new Error('Sensitive database details'), { code });
  });

  const url = 'http://localhost/api/auth/session';
  const cookie = { cookie: 'workflow_session=' + 'a'.repeat(43) };
  const cases = [
    ['42P01', () => POST(new NextRequest(url, {
      method: 'POST', body: JSON.stringify({ email: 'admin@example.test', password: 'example-password' }),
    })), /db:migrate/, 'signIn'],
    ['42501', () => GET(new NextRequest(url, { headers: cookie })), /权限不足/, 'getSession'],
    ['ECONNREFUSED', () => DELETE(new NextRequest(url, { method: 'DELETE', headers: cookie })), /PostgreSQL 连接/, 'signOut'],
  ] as const;

  for (const [failureCode, request, message, operation] of cases) {
    code = failureCode;
    const response = await request();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('set-cookie'), null);
    const body = await response.text();
    assert.match(body, message);
    assert.doesNotMatch(body, /Sensitive database details|example-password/);
    assert.deepEqual(log.mock.calls.at(-1)?.arguments, ['PostgreSQL authentication failed', { operation, code }]);
  }
});
