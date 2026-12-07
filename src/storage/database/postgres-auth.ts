import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { getPostgresPool } from './postgres';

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
    `select a.id, a.email, p.phone, a.metadata as user_metadata,
            jsonb_build_object('must_change_password', a.must_change_password) as app_metadata
     from workflow_auth.sessions s join workflow_auth.accounts a on a.id = s.account_id
     join public.profiles p on p.id = a.id
     where s.token_hash = $1 and s.expires_at > now() and p.is_active
       and ($2 or not a.must_change_password)`,
    [digest(token), allowPasswordChange],
  );
  return result.rows[0] ?? null;
}

export async function startPostgresSession(email: string, password: string) {
  if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 1024) return null;
  const pool = getPostgresPool();
  const result = await pool.query(
    `select a.id, a.email, a.password_hash, p.is_active, p.phone, a.metadata as user_metadata
     from workflow_auth.accounts a join public.profiles p on p.id = a.id where a.email = $1`,
    [email.trim().toLowerCase()],
  );
  const account = result.rows[0];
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
  email: string, password: string, metadata: Record<string, unknown>, firstAccount = false, mustChangePassword = false,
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
    const { rows: [user] } = await client.query(
      'insert into workflow_auth.accounts(email, password_hash, metadata, must_change_password) values ($1, $2, $3, $4) returning id, email',
      [email.trim().toLowerCase(), passwordHash, metadata, mustChangePassword],
    );
    if (firstAccount) {
      await client.query(
        `insert into public.profiles(id, email, username, display_name, phone, role_id)
         values ($1, $2, $3, $4, $5, 'role-super-admin')`,
        [user.id, user.email, metadata.username, metadata.display_name, metadata.phone],
      );
    }
    await client.query('commit');
    return user;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

export async function resetPostgresPassword(userId: string, password: string, mustChangePassword: boolean) {
  const passwordHash = await hashPassword(password);
  const client = await getPostgresPool().connect();
  try {
    await client.query('begin');
    const changed = await client.query(
      `update workflow_auth.accounts a set password_hash = $1, must_change_password = $3
       from public.profiles p where a.id = $2 and p.id = a.id`,
      [passwordHash, userId, mustChangePassword],
    );
    await client.query('delete from workflow_auth.sessions where account_id = $1', [userId]);
    await client.query('commit');
    return Boolean(changed.rowCount);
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
