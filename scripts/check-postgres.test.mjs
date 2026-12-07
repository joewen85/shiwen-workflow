import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-postgres.mjs', import.meta.url));

function runCheck(t, { url, envFile = {}, environment = {} } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'check-postgres-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  if (Object.keys(envFile).length > 0) {
    writeFileSync(join(cwd, '.env'), `${Object.entries(envFile).map(([key, value]) => `${key}=${value}`).join('\n')}\n`);
  }

  const env = { ...process.env };
  delete env.DATABASE_URL;
  if (url !== undefined) env.DATABASE_URL = url;
  Object.assign(env, environment);

  const result = spawnSync(process.execPath, [script], { cwd, env, encoding: 'utf8', timeout: 15000 });
  assert.ifError(result.error);
  return result;
}

test('reports an unset DATABASE_URL', (t) => {
  const result = runCheck(t);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /配置 POSTGRES_HOST/);
});

test('rejects a non-PostgreSQL URL without printing credentials', (t) => {
  const result = runCheck(t, { url: 'https://user:example-password@localhost/example' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /必须使用 postgresql/);
  assert.doesNotMatch(result.stdout + result.stderr, /example-password/);
});

test('prefers the environment and sanitizes malformed connection errors', (t) => {
  const result = runCheck(t, {
    url: 'postgres://user:example-password@[invalid/example',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /连接检查失败/);
  assert.doesNotMatch(result.stdout + result.stderr, /example-password/);
});

test('validates the separate port setting', (t) => {
  const result = runCheck(t, {
    environment: {
      POSTGRES_HOST: 'localhost',
      POSTGRES_USER: 'postgres',
      POSTGRES_PASSWORD: 'secret',
      POSTGRES_DATABASE: 'postgres',
      POSTGRES_PORT: '70000',
    },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /POSTGRES_PORT/);
});

test('executes SELECT 1 with separate connection settings', { skip: !process.env.TEST_POSTGRES_URL }, (t) => {
  const url = new URL(process.env.TEST_POSTGRES_URL);
  const result = runCheck(t, {
    envFile: {
      POSTGRES_HOST: url.hostname,
      POSTGRES_PORT: url.port,
      POSTGRES_USER: decodeURIComponent(url.username),
      POSTGRES_PASSWORD: decodeURIComponent(url.password),
      POSTGRES_DATABASE: url.pathname.slice(1),
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PostgreSQL 连接成功/);
});

test('continues to accept DATABASE_URL', { skip: !process.env.TEST_POSTGRES_URL }, (t) => {
  const result = runCheck(t, { url: process.env.TEST_POSTGRES_URL });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PostgreSQL 连接成功/);
});
