import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { usesPostgres } from '@/storage/database/backend';
import { changePostgresPassword } from '@/storage/database/postgres-auth';

const input = z.object({ password: z.string().min(6).max(1024) });

export async function POST(request: NextRequest) {
  if (!usesPostgres()) return NextResponse.json({ error: '此认证模式不支持首次登录改密' }, { status: 404 });

  const token = request.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请重新登录' }, { status: 401 });
  const result = input.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return NextResponse.json({ error: '密码长度必须为 6 到 1024 位' }, { status: 400 });
  }

  try {
    const changed = await changePostgresPassword(token, result.data.password, true);
    if (changed === 'same-password') {
      return NextResponse.json({ error: '新密码不能与临时密码相同' }, { status: 400 });
    }
    if (!changed) return NextResponse.json({ error: '改密会话无效，请重新登录' }, { status: 401 });

    const response = NextResponse.json({ message: '密码已修改，请使用新密码登录' });
    // A stale request must not clear a newer login cookie in another tab.
    if (request.cookies.get('workflow_session')?.value === token) response.cookies.delete('workflow_session');
    return response;
  } catch {
    return NextResponse.json({ error: '密码修改失败，请稍后重试' }, { status: 500 });
  }
}
