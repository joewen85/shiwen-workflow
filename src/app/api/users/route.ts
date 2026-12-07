import { createPostgresAccount, PostgresAccountConflict } from '@/storage/database/postgres-auth';
import { usesPostgres } from '@/storage/database/backend';
import { isActiveSuperAdmin } from '@/storage/database/super-admin';
import { getAccountPermissions, getRolePermissions } from '@/storage/database/account-access';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { usernameToInternalEmail } from '@/lib/internal-account';

// GET /api/users - 获取用户列表
export async function GET(req: NextRequest) {
  const token = req.headers.get('x-session');
  if (!token) {
    return NextResponse.json({ error: '请先登录' }, { status: 401 });
  }

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: '认证失败' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1');
  const pageSize = parseInt(searchParams.get('pageSize') || '20');
  const search = searchParams.get('search') || '';

  const serviceClient = getSupabaseClient();

  let query = serviceClient
    .from('profiles')
    .select('id, username, display_name, phone, is_active, created_at, role_id, roles(display_name, name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (search) {
    query = query.or(`username.ilike.%${search}%,display_name.ilike.%${search}%`);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(`查询失败: ${error.message}`);

  return NextResponse.json({
    users: data || [],
    total: count || 0,
    page,
    pageSize,
  });
}

// POST /api/users - 超级管理员直接创建内部账号（不发送验证邮件）
export async function POST(req: NextRequest) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const serviceClient = getSupabaseClient();
  if (!(await isActiveSuperAdmin(serviceClient, user.id))) {
    return NextResponse.json({ error: '仅超级管理员可以创建账号' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || (body.must_change_password !== undefined && typeof body.must_change_password !== 'boolean')) {
    return NextResponse.json({ error: '账号参数不正确' }, { status: 400 });
  }
  if (body.must_change_password && !usesPostgres()) {
    return NextResponse.json({ error: '首次登录改密仅支持独立 PostgreSQL 模式' }, { status: 400 });
  }
  const username = String(body.username || '').trim();
  const displayName = String(body.display_name || '').trim() || username;
  const password = String(body.password || '');
  const phone = String(body.phone || '').trim() || null;
  const roleId = String(body.role_id || 'role-user');

  if (!username) return NextResponse.json({ error: '用户名不能为空' }, { status: 400 });
  if (username.includes('@')) return NextResponse.json({ error: '用户名不能包含 @' }, { status: 400 });
  if (!/^[\p{L}\p{N}._-]+$/u.test(username)) {
    return NextResponse.json({ error: '用户名只能包含中英文、数字、点、下划线或短横线' }, { status: 400 });
  }
  if (username.length > 40) return NextResponse.json({ error: '用户名不能超过40个字符' }, { status: 400 });
  if (password.length < 6 || password.length > 1024) {
    return NextResponse.json({ error: '密码长度必须为 6 到 1024 位' }, { status: 400 });
  }

  const { data: role } = await serviceClient
    .from('roles')
    .select('id')
    .eq('id', roleId)
    .maybeSingle();
  if (!role) return NextResponse.json({ error: '所选角色不存在' }, { status: 400 });

  const internalEmail = usernameToInternalEmail(username);
  if (usesPostgres()) {
    try {
      const created = await createPostgresAccount(
        internalEmail, password, { username, display_name: displayName, phone },
        false, body.must_change_password === true, roleId,
      );
      return NextResponse.json({
        success: true,
        user: { id: created.id, username, display_name: displayName, role_id: roleId },
      });
    } catch (error) {
      if (error instanceof PostgresAccountConflict) {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
      if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        return NextResponse.json({ error: '登录标识已被认证账号占用，请核对账号归属' }, { status: 409 });
      }
      return NextResponse.json({ error: '创建账号失败，请稍后重试' }, { status: 500 });
    }
  }

  const { data: existingUser } = await serviceClient
    .from('profiles')
    .select('id')
    .ilike('username', username)
    .maybeSingle();
  if (existingUser) return NextResponse.json({ error: '用户名已存在' }, { status: 400 });

  const { data: created, error: createError } = await serviceClient.auth.admin.createUser({
    email: internalEmail,
    password,
    email_confirm: true,
    user_metadata: { username, display_name: displayName, phone },
  });

  if (createError || !created.user) {
    const message = createError?.message?.toLowerCase().includes('already')
      ? '用户名已存在，请更换用户名'
      : `创建账号失败：${createError?.message || '未知错误'}`;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { error: profileError } = await serviceClient.from('profiles').upsert({
    id: created.user.id,
    username,
    display_name: displayName,
    phone,
    email: internalEmail,
    is_active: true,
    role_id: roleId,
    updated_at: new Date().toISOString(),
  });

  if (profileError) {
    await serviceClient.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: `创建用户资料失败：${profileError.message}` }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    user: { id: created.user.id, username, display_name: displayName, role_id: roleId },
  });
}

async function authorizeUserManagement(operatorId: string, targetId: string, assignedRole?: string | null) {
  const db = getSupabaseClient();
  const permissions = await getAccountPermissions(db, operatorId);
  if (!permissions.has('user:manage')) {
    return { error: NextResponse.json({ error: '当前账号无用户管理权限' }, { status: 403 }) };
  }
  const { data: target, error } = await db.from('profiles').select('role_id').eq('id', targetId).maybeSingle();
  if (error) throw error;
  if (!target) return { error: NextResponse.json({ error: '用户不存在' }, { status: 404 }) };
  const current = await getRolePermissions(db, target.role_id);
  if ([...current].some(code => !permissions.has(code))) {
    return { error: NextResponse.json({ error: '无法管理权限范围超过当前账号的用户' }, { status: 403 }) };
  }
  if (assignedRole !== undefined && assignedRole !== target.role_id) {
    if (assignedRole !== null) {
      const { data: role, error: roleError } = await db.from('roles').select('id').eq('id', assignedRole).maybeSingle();
      if (roleError) throw roleError;
      if (!role) return { error: NextResponse.json({ error: '所选角色不存在' }, { status: 400 }) };
    }
    const assigned = await getRolePermissions(db, assignedRole);
    if ([...assigned].some(code => !permissions.has(code))) {
      return { error: NextResponse.json({ error: '无法分配超过当前账号权限范围的角色' }, { status: 403 }) };
    }
  }
  return { db, roleId: target.role_id as string | null };
}

// PUT /api/users - 更新用户（角色分配、启用/禁用）
export async function PUT(req: NextRequest) {
  const token = req.headers.get('x-session');
  if (!token) {
    return NextResponse.json({ error: '请先登录' }, { status: 401 });
  }

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: '认证失败' }, { status: 401 });
  }

  const body = await req.json();
  if (!body.id || (body.role_id != null && typeof body.role_id !== 'string')) {
    return NextResponse.json({ error: '用户或角色参数不正确' }, { status: 400 });
  }
  const access = await authorizeUserManagement(user.id, body.id, body.role_id);
  if (access.error) return access.error;

  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.role_id !== undefined) updateData.role_id = body.role_id;
  if (body.is_active !== undefined) updateData.is_active = body.is_active;
  if (body.display_name !== undefined) updateData.display_name = body.display_name;
  if (body.username !== undefined) updateData.username = body.username;

  const update = access.db.from('profiles').update(updateData).eq('id', body.id);
  const { data: updated, error: updateError } = await (
    access.roleId === null ? update.is('role_id', null) : update.eq('role_id', access.roleId)
  ).select('id').maybeSingle();
  if (updateError) throw updateError;
  if (!updated) return NextResponse.json({ error: '用户角色已变化，请刷新后重试' }, { status: 409 });

  return NextResponse.json({ message: '更新成功' });
}

// DELETE /api/users - 删除用户
export async function DELETE(req: NextRequest) {
  const token = req.headers.get('x-session');
  if (!token) {
    return NextResponse.json({ error: '请先登录' }, { status: 401 });
  }

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: '认证失败' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('id');

  if (!userId) {
    return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
  }

  const access = await authorizeUserManagement(user.id, userId);
  if (access.error) return access.error;

  const deletion = access.db.from('profiles').delete().eq('id', userId);
  const { data: deleted, error: deleteError } = await (
    access.roleId === null ? deletion.is('role_id', null) : deletion.eq('role_id', access.roleId)
  ).select('id').maybeSingle();
  if (deleteError) throw deleteError;
  if (!deleted) return NextResponse.json({ error: '用户角色已变化，请刷新后重试' }, { status: 409 });

  return NextResponse.json({ message: '删除成功' });
}
