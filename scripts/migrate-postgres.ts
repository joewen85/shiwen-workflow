import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import { closePostgresPool, getPostgresPool } from '../src/storage/database/postgres';

config({ quiet: true });

async function migrate() {
  const client = await getPostgresPool().connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(428052)');
    await client.query(`
      create schema if not exists workflow_auth;
      create table if not exists workflow_auth.migrations (name text primary key);
    `);
    const { rows: [target] } = await client.query(`
      select to_regclass('auth.users') is not null as supabase,
             to_regclass('public.profiles') is not null as initialized,
             exists (select 1 from workflow_auth.migrations) as managed
    `);
    if (target.supabase || (target.initialized && !target.managed)) {
      throw new Error('请使用独立的空数据库初始化 PostgreSQL 模式。');
    }
    const migrations = [
      '202609040001_initial_schema.sql',
      '202609050002_workflows_estimated_time_precision.sql',
      '202609140001_time_units_minutes.sql',
      '202611250001_resource_library.sql',
      '202611270001_resource_library_presentations.sql',
      '202612060001_workbench_task_paging.sql',
    ];

    for (const name of migrations) {
      if ((await client.query('select 1 from workflow_auth.migrations where name = $1', [name])).rowCount) continue;
      let sql = await readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
      sql = sql.replace(/^\s*(begin|commit);\s*$/gim, '');
      if (name === migrations[0]) {
        const boundary = sql.indexOf('create or replace function public.handle_new_user()');
        if (boundary < 0) throw new Error('Cannot locate shared schema');
        sql = sql.slice(0, boundary)
          .replace(' references auth.users(id) on delete cascade', '')
          .replaceAll('extensions.gen_random_uuid()', 'pg_catalog.gen_random_uuid()');
      }
      sql = sql.replace(/^\s*(?:revoke|grant)\b[^;]+;/gim, '')
        .replace(/^(?:insert into|update) storage\.buckets\b[^;]+;/gim, '');
      await client.query(sql);
      await client.query('insert into workflow_auth.migrations(name) values ($1)', [name]);
    }
    await client.query(`
      create table if not exists workflow_auth.accounts (
        id uuid primary key default gen_random_uuid(),
        email text not null unique,
        password_hash text not null,
        metadata jsonb not null default '{}'
      );
      alter table workflow_auth.accounts add column if not exists must_change_password boolean not null default false;
      create table if not exists workflow_auth.sessions (
        token_hash text primary key,
        account_id uuid not null references workflow_auth.accounts(id) on delete cascade,
        expires_at timestamptz not null
      );
      create index if not exists workflow_auth_sessions_account on workflow_auth.sessions(account_id);
      create or replace function workflow_auth.delete_profile_account()
      returns trigger language plpgsql as $$
      begin
        delete from workflow_auth.accounts where id = old.id;
        return old;
      end;
      $$;
      create or replace trigger delete_profile_account
        after delete on public.profiles for each row
        execute function workflow_auth.delete_profile_account();
    `);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

migrate().then(() => console.log('PostgreSQL 数据库初始化完成。')).catch(error => {
  console.error('PostgreSQL migration failed:', error instanceof Error ? error.message : '未知错误');
  process.exitCode = 1;
}).finally(closePostgresPool);
