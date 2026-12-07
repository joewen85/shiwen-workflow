import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { usesPostgres } from '@/storage/database/backend';
import { PostgresAccountConflict, resetPostgresPassword } from '@/storage/database/postgres-auth';
import { isActiveSuperAdmin } from '@/storage/database/super-admin';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const input = z.object({
  id: z.uuid(),
  password: z.string().min(6).max(1024),
  must_change_password: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  const token = request.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  try {
    const { data: { user }, error } = await getSupabaseClient(token).auth.getUser();
    if (error || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });
    const db = getSupabaseClient();
    if (!(await isActiveSuperAdmin(db, user.id))) {
      return NextResponse.json({ error: '仅超级管理员可以重置密码' }, { status: 403 });
    }

    const result = input.safeParse(await request.json().catch(() => null));
    if (!result.success) {
      return NextResponse.json({ error: '用户 ID 无效或密码长度不在 6 到 1024 位之间' }, { status: 400 });
    }
    const { id, password, must_change_password } = result.data;

    if (usesPostgres()) {
      if (!(await resetPostgresPassword(id, password, must_change_password))) {
        return NextResponse.json({ error: '用户不存在' }, { status: 404 });
      }
    } else {
      if (must_change_password) {
        return NextResponse.json({ error: '首次登录改密仅支持独立 PostgreSQL 模式' }, { status: 400 });
      }
      const { error: resetError } = await db.auth.admin.updateUserById(id, { password });
      if (resetError?.status === 404) return NextResponse.json({ error: '用户不存在' }, { status: 404 });
      if (resetError?.status === 422) return NextResponse.json({ error: '密码不符合认证服务要求' }, { status: 400 });
      if (resetError) throw resetError;
    }

    return NextResponse.json({ message: '密码已重置' });
  } catch (error) {
    if (error instanceof PostgresAccountConflict) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return NextResponse.json({ error: '密码重置失败，请稍后重试' }, { status: 500 });
  }
}
