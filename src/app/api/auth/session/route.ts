import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { usesPostgres } from '@/storage/database/backend';
import { endPostgresSession, findPostgresUser, startPostgresSession } from '@/storage/database/postgres-auth';

const cookieName = 'workflow_session';
const credentials = z.object({ email: z.string().min(1).max(254), password: z.string().min(1).max(1024) });
const headers = { 'Cache-Control': 'no-store' };

function unavailable() {
  return NextResponse.json({ error: 'PostgreSQL authentication is disabled' }, { status: 404, headers });
}

function authenticationFailure(operation: string, error: unknown) {
  const errorCode = error instanceof Error && 'code' in error ? error.code : undefined;
  const code = typeof errorCode === 'string' && /^[A-Z0-9_]{1,40}$/.test(errorCode) ? errorCode : undefined;
  console.error('PostgreSQL authentication failed', { operation, code });

  if (code === '42P01' || code === '3F000') {
    return NextResponse.json({
      error: '登录数据库尚未初始化，请联系管理员检查 DATABASE_URL 并运行 pnpm db:migrate。',
    }, { status: 503, headers });
  }
  if (code === '42501') {
    return NextResponse.json({
      error: '登录数据库权限不足，请联系管理员检查 DATABASE_URL 对应的数据库账号权限。',
    }, { status: 503, headers });
  }
  return NextResponse.json({
    error: '认证服务暂不可用，请联系管理员检查 PostgreSQL 连接和服务端日志。',
  }, { status: 503, headers });
}

export async function GET(request: NextRequest) {
  if (!usesPostgres()) return unavailable();
  const token = request.cookies.get(cookieName)?.value;
  try {
    const user = await findPostgresUser(token, true);
    return NextResponse.json({ session: user ? { user, access_token: token } : null }, { headers });
  } catch (error) {
    return authenticationFailure('getSession', error);
  }
}

export async function POST(request: NextRequest) {
  if (!usesPostgres()) return unavailable();
  const result = credentials.safeParse(await request.json().catch(() => null));
  if (!result.success) return NextResponse.json({ error: '用户名或密码错误' }, { status: 400, headers });
  try {
    const session = await startPostgresSession(result.data.email, result.data.password);
    if (!session) return NextResponse.json({ error: '用户名或密码错误' }, { status: 401, headers });
    const response = NextResponse.json({ session }, { headers });
    response.cookies.set(cookieName, session.access_token, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
      maxAge: session.expires_in,
    });
    return response;
  } catch (error) {
    return authenticationFailure('signIn', error);
  }
}

export async function DELETE(request: NextRequest) {
  if (!usesPostgres()) return unavailable();
  try {
    await endPostgresSession(request.cookies.get(cookieName)?.value);
    const response = NextResponse.json({ success: true }, { headers });
    response.cookies.delete(cookieName);
    return response;
  } catch (error) {
    return authenticationFailure('signOut', error);
  }
}
