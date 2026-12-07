import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET /api/profile - 获取当前用户资料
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

  const serviceClient = getSupabaseClient();

  // Get profile with role info
  const { data: profile, error: profileError } = await serviceClient
    .from('profiles')
    .select('*, roles(name, display_name)')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw new Error(`查询失败：${profileError.message}`);
  }

  // Get permissions for user's role
  let permissions: string[] = [];
  if (profile?.role_id) {
    const { data: rolePerms, error: permError } = await serviceClient
      .from('role_permissions')
      .select('permission_id')
      .eq('role_id', profile.role_id);

    if (permError) {
      throw new Error(`查询失败：${permError.message}`);
    }

    if (rolePerms && rolePerms.length > 0) {
      const permissionIds = rolePerms.map(rp => rp.permission_id);
      const { data: perms, error: permsError } = await serviceClient
        .from('permissions')
        .select('code')
        .in('id', permissionIds);

      if (permsError) {
        throw new Error(`查询失败：${permsError.message}`);
      }

      permissions = (perms || []).map(p => p.code).filter(Boolean);
    }
  } else {
    // Default user role permissions
    const { data: defaultPerms, error: defaultError } = await serviceClient
      .from('role_permissions')
      .select('permission_id')
      .eq('role_id', 'role-user');

    if (defaultError) {
      throw new Error(`查询失败：${defaultError.message}`);
    }

    if (defaultPerms && defaultPerms.length > 0) {
      const permissionIds = defaultPerms.map(rp => rp.permission_id);
      const { data: perms, error: permsError } = await serviceClient
        .from('permissions')
        .select('code')
        .in('id', permissionIds);

      if (permsError) {
        throw new Error(`查询失败：${permsError.message}`);
      }

      permissions = (perms || []).map(p => p.code).filter(Boolean);
    }
  }

  const roleData = profile?.roles as { name: string; display_name: string } | null;

  return NextResponse.json({
    id: profile?.id || user.id,
    username: profile?.username || user.user_metadata?.full_name || null,
    display_name: profile?.display_name || user.user_metadata?.full_name || null,
    phone: profile?.phone || user.phone || null,
    avatar_url: profile?.avatar_url || null,
    is_active: profile?.is_active ?? true,
    role_id: profile?.role_id || 'role-user',
    role_name: roleData?.name || 'user',
    role_display_name: roleData?.display_name || '普通用户',
    permissions,
  });
}

// POST /api/profile - 创建用户资料（注册时调用）
export async function POST(req: NextRequest) {
  const token = req.headers.get('x-session');
  if (!token) {
    return NextResponse.json({ error: '请先登录' }, { status: 401 });
  }

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: '认证失败' }, { status: 401 });
  }

  const { username, display_name } = await req.json();
  const serviceClient = getSupabaseClient();

  // Check if profile already exists
  const { data: existing } = await serviceClient
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ message: 'Profile already exists' });
  }

  const { error: insertError } = await serviceClient
    .from('profiles')
    .insert({
      id: user.id,
      username: username || null,
      display_name: display_name || username || null,
      role_id: 'role-user',
    });

  if (insertError) {
    throw new Error(`创建资料失败：${insertError.message}`);
  }

  return NextResponse.json({ message: 'Profile created' });
}

// PUT /api/profile - 更新用户资料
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
  const serviceClient = getSupabaseClient();

  const updateData: Record<string, string> = {};
  if (body.username !== undefined) updateData.username = body.username;
  if (body.display_name !== undefined) updateData.display_name = body.display_name;
  if (body.phone !== undefined) updateData.phone = body.phone;

  if (Object.keys(updateData).length > 0) {
    updateData.updated_at = new Date().toISOString();
    const { error: updateError } = await serviceClient
      .from('profiles')
      .update(updateData)
      .eq('id', user.id);

    if (updateError) {
      throw new Error(`更新失败：${updateError.message}`);
    }
  }

  // Update password if provided
  if (body.password) {
    const { error: pwdError } = await client.auth.updateUser({ password: body.password });
    if (pwdError) {
      return NextResponse.json({ error: pwdError.message }, { status: 400 });
    }
  }

  return NextResponse.json({ message: '更新成功' });
}
