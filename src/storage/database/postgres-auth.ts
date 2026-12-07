import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { getPostgresPool } from './postgres';
import { usernameToInternalEmail } from '../../lib/internal-account';

const profileMetadata = `a.metadata || jsonb_build_object(
  'username', p.username, 'display_name', p.display_name,
  'full_name', p.display_name, 'name', p.display_name, 'phone', p.phone
)`;

const deriveKey = promisify(scrypt);
const sessionLifetime = 60 * 60 * 24 * 7;
const validToken = /^[A-Za-z0-9_-]{43}$/;

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

async function hashPassword(password: string) {
  if (typeof password !== 'string' || password.length < 6 || password.length > 1024) {
    throw new Error('密码长度必须为 6 到 1024 位');
  }
  const salt = randomBytes(16).toString('hex');
  const hash = await deriveKey(password, salt, 64) as Buffer;
  return salt + ':' + hash.toString('hex');
}

export async function findPostgresUser(token?: string | null, allowPasswordChange = false) {
  if (!token || !validToken.test(token)) return null;
  const result = await getPostgresPool().query(
    `select a.id, a.email, p.phone, ${profileMetadata} as user_metadata,
            jsonb_build_object('must_change_password', a.must_change_password) as app_metadata
     from workflow_auth.sessions s join workflow_auth.accounts a on a.id = s.account_id
     join public.profiles p on p.id = a.id
     where s.token_hash = $1 and s.expires_at > now() and p.is_active
       and ($2 or not a.must_change_password)`,
    [digest(token), allowPasswordChange],
  );
  return result.rows[0] ?? null;
}

export async function startPostgresSession(identifier: string, password: string) {
  if (typeof identifier !== 'string' || identifier.length > 254 || typeof password !== 'string' || password.length > 1024) return null;
  const pool = getPostgresPool();
  const login = identifier.trim().normalize('NFKC').toLowerCase();
  const result = await pool.query(
    `select a.id, a.email, a.password_hash, p.is_active, p.phone, ${profileMetadata} as user_metadata
     from workflow_auth.accounts a join public.profiles p on p.id = a.id
     where case when $2 then a.email = $1
       else lower(normalize(btrim(p.username), NFKC)) = $1 end
       and ($2 or (select count(*) from public.profiles q
         where lower(normalize(btrim(q.username), NFKC)) = $1) = 1)
     limit 2`,
    [login, login.includes('@')],
  );
  const account = result.rowCount === 1 ? result.rows[0] : null;
  const [salt, hash] = (account?.password_hash ?? '0'.repeat(32) + ':' + '0'.repeat(128)).split(':');
  const key = await deriveKey(password, salt, 64) as Buffer;
  if (!timingSafeEqual(Buffer.from(hash, 'hex'), key) || !account?.is_active) return null;

  const access_token = randomBytes(32).toString('base64url');
  const inserted = await pool.query(
    `with account as (
       select id, must_change_password from workflow_auth.accounts
       where id = $2 and password_hash = $4 for share
     ), inserted as (
       insert into workflow_auth.sessions (token_hash, account_id, expires_at)
       select $1, id, now() + $3 * interval '1 second' from account returning account_id
     )
     select must_change_password from account join inserted on account.id = inserted.account_id`,
    [digest(access_token), account.id, sessionLifetime, account.password_hash],
  );
  if (!inserted.rowCount) return null;
  return {
    access_token, expires_in: sessionLifetime, token_type: 'bearer',
    user: {
      id: account.id, email: account.email, phone: account.phone, user_metadata: account.user_metadata,
      app_metadata: { must_change_password: inserted.rows[0].must_change_password },
    },
  };
}

export async function endPostgresSession(token?: string | null) {
  if (token && validToken.test(token)) {
    await getPostgresPool().query('delete from workflow_auth.sessions where token_hash = $1', [digest(token)]);
  }
}

export async function createPostgresAccount(
  email: string, password: string, metadata: Record<string, unknown>, firstAccount = false, mustChangePassword = false, roleId = 'role-user',
) {
  const passwordHash = await hashPassword(password);
  const client = await getPostgresPool().connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(428051)');
    if (firstAccount && (await client.query('select 1 from public.profiles limit 1')).rowCount) {
      await client.query('rollback');
      return null;
    }
    if (typeof metadata.username === 'string' && (await client.query(
      'select 1 from public.profiles where lower(normalize(btrim(username), NFKC)) = $1 limit 1',
      [metadata.username.trim().normalize('NFKC').toLowerCase()],
    )).rowCount) {
      throw new PostgresAccountConflict('用户名已存在');
    }
    const loginEmail = email.trim().toLowerCase();
    const { rows: [user] } = await client.query(
      `insert into public.profiles(id, email, username, display_name, phone, role_id)
       values (gen_random_uuid(), $1, $2, $3, $4, $5) returning id, email`,
      [loginEmail, metadata.username, metadata.display_name, metadata.phone, firstAccount ? 'role-super-admin' : roleId],
    );
    await client.query(
      `insert into workflow_auth.accounts(id, email, password_hash, metadata, must_change_password)
       values ($1, $2, $3, $4, $5)`,
      [user.id, user.email, passwordHash, metadata, mustChangePassword],
    );
    await client.query('commit');
    return user;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

export class PostgresAccountConflict extends Error {}

export async function resetPostgresPassword(
  userId: string, password: string, mustChangePassword: boolean, requireSuperAdmin = false,
) {
  const passwordHash = await hashPassword(password);
  const client = await getPostgresPool().connect();
  try {
    await client.query('begin');
    const { rows: [profile] } = await client.query(
      `select p.username, p.display_name, p.phone, p.email
       from public.profiles p left join public.roles r on r.id = p.role_id
       where p.id = $1 and (not $2 or (p.is_active and r.name = 'super_admin')) for update of p`,
      [userId, requireSuperAdmin],
    );
    if (!profile) {
      await client.query('rollback');
      return false;
    }

    const changed = await client.query(
      `update workflow_auth.accounts set password_hash = $2, must_change_password = $3 where id = $1`,
      [userId, passwordHash, mustChangePassword],
    );
    if (!changed.rowCount) {
      const username = profile.username?.trim();
      const email = profile.email?.trim().toLowerCase();
      const loginEmail = email && /^[^\s@]+@[^\s@]+$/.test(email) && email.length <= 254
        ? email : username ? usernameToInternalEmail(username) : null;
      if (!loginEmail) throw new PostgresAccountConflict('该用户缺少可用于登录的用户名和邮箱');
      const inserted = await client.query(
        `insert into workflow_auth.accounts(id, email, password_hash, must_change_password)
         values ($1, $2, $3, $4) on conflict (email) do nothing`,
        [userId, loginEmail, passwordHash, mustChangePassword],
      );
      if (!inserted.rowCount) throw new PostgresAccountConflict('登录邮箱已被其他认证账号占用，请核对账号归属');
    }
    await client.query('delete from workflow_auth.sessions where account_id = $1', [userId]);
    await client.query('commit');
    return true;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

export async function changePostgresPassword(token: string | undefined, password: string, required = false) {
  const user = await findPostgresUser(token, required);
  if (!user || user.app_metadata.must_change_password !== required) return false;

  const passwordHash = await hashPassword(password);
  const client = await getPostgresPool().connect();
  try {
    await client.query('begin');
    const { rows: [account] } = await client.query(
      `select password_hash, must_change_password from workflow_auth.accounts where id = $1 for update`,
      [user.id],
    );
    const tokenHash = digest(token!);
    const session = await client.query(
      `select 1 from workflow_auth.sessions s join public.profiles p on p.id = s.account_id
       where s.token_hash = $1 and s.account_id = $2 and s.expires_at > now() and p.is_active`,
      [tokenHash, user.id],
    );
    if (!session.rowCount || account?.must_change_password !== required) {
      await client.query('rollback');
      return false;
    }

    if (required) {
      const [salt, hash] = account.password_hash.split(':');
      const key = await deriveKey(password, salt, 64) as Buffer;
      if (timingSafeEqual(Buffer.from(hash, 'hex'), key)) {
        await client.query('rollback');
        return 'same-password';
      }
    }
    await client.query(
      'update workflow_auth.accounts set password_hash = $1, must_change_password = false where id = $2',
      [passwordHash, user.id],
    );
    await client.query(
      'delete from workflow_auth.sessions where account_id = $1 and ($2 or token_hash <> $3)',
      [user.id, required, tokenHash],
    );
    await client.query('commit');
    return true;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
