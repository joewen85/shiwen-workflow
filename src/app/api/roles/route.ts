import { randomUUID } from 'node:crypto';
import { getAccountPermissions, getRolePermissions } from '@/storage/database/account-access';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET /api/roles - 获取角色列表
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

  const { data: roles, error: rolesError } = await serviceClient
    .from('roles')
    .select('id, name, display_name, description, is_system, created_at')
    .order('created_at', { ascending: true });

  if (rolesError) throw new Error(`查询失败: ${rolesError.message}`);

  // Get all permissions
  const { data: permissions, error: permsError } = await serviceClient
    .from('permissions')
    .select('id, code, display_name, module')
    .order('module', { ascending: true });

  if (permsError) throw new Error(`查询失败: ${permsError.message}`);

  // Get role-permission mappings
  const { data: rolePerms, error: rpError } = await serviceClient
    .from('role_permissions')
    .select('role_id, permission_id');

  if (rpError) throw new Error(`查询失败: ${rpError.message}`);

  // Build permission map per role
  const rolePermissionMap = new Map<string, string[]>();
  for (const rp of rolePerms || []) {
    if (!rolePermissionMap.has(rp.role_id)) {
      rolePermissionMap.set(rp.role_id, []);
    }
    rolePermissionMap.get(rp.role_id)!.push(rp.permission_id);
  }

  const result = (roles || []).map((role) => ({
    ...role,
    permission_ids: rolePermissionMap.get(role.id) || [],
  }));

  return NextResponse.json({
    roles: result,
    permissions: permissions || [],
  });
}

async function validateRoleGrants(
  db: ReturnType<typeof getSupabaseClient>, operator: Set<string>, requested: unknown,
) {
  if (requested === undefined) return null;
  if (!Array.isArray(requested) || requested.some(id => typeof id !== 'string' || !id)) {
    return NextResponse.json({ error: '权限列表格式不正确' }, { status: 400 });
  }
  const ids = [...new Set<string>(requested)];
  if (!ids.length) return null;
  const { data, error } = await db.from('permissions').select('id,code').in('id', ids);
  if (error) throw error;
  if (data.length !== ids.length) return NextResponse.json({ error: '存在无效的权限' }, { status: 400 });
  return data.some(permission => !operator.has(permission.code))
    ? NextResponse.json({ error: '无法分配超过当前账号权限范围的权限' }, { status: 403 })
    : null;
}

async function validateExistingRole(db: ReturnType<typeof getSupabaseClient>, operator: Set<string>, roleId: string) {
  const current = await getRolePermissions(db, roleId);
  return [...current].some(code => !operator.has(code))
    ? NextResponse.json({ error: '无法管理权限范围超过当前账号的角色' }, { status: 403 })
    : null;
}

// POST /api/roles - 创建角色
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

  const body = await req.json();
  const serviceClient = getSupabaseClient();
  const permissions = await getAccountPermissions(serviceClient, user.id);
  if (!permissions.has('role:manage')) {
    return NextResponse.json({ error: '当前账号无角色管理权限' }, { status: 403 });
  }

  const grantError = await validateRoleGrants(serviceClient, permissions, body.permission_ids);
  if (grantError) return grantError;

  const { data: newRole, error: insertError } = await serviceClient
    .from('roles')
    .insert({
      id: 'role-' + randomUUID(),
      name: body.name,
      display_name: body.display_name,
      description: body.description || null,
    })
    .select()
    .single();

  if (insertError) throw new Error(`创建失败: ${insertError.message}`);

  // Assign permissions
  if (body.permission_ids && body.permission_ids.length > 0) {
    const rolePerms = [...new Set<string>(body.permission_ids)].map(permId => ({
      role_id: newRole.id,
      permission_id: permId,
    }));

    const { error: rpError } = await serviceClient
      .from('role_permissions')
      .insert(rolePerms);

    if (rpError) throw new Error(`分配权限失败: ${rpError.message}`);
  }

  return NextResponse.json({ role: newRole });
}

// PUT /api/roles - 更新角色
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
  const permissions = await getAccountPermissions(serviceClient, user.id);
  if (!permissions.has('role:manage')) {
    return NextResponse.json({ error: '当前账号无角色管理权限' }, { status: 403 });
  }

  if (typeof body.id !== 'string' || !body.id) {
    return NextResponse.json({ error: '缺少角色ID' }, { status: 400 });
  }
  const roleError = await validateExistingRole(serviceClient, permissions, body.id);
  if (roleError) return roleError;
  const grantError = await validateRoleGrants(serviceClient, permissions, body.permission_ids);
  if (grantError) return grantError;

  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.display_name !== undefined) updateData.display_name = body.display_name;
  if (body.description !== undefined) updateData.description = body.description;

  const { error: updateError } = await serviceClient
    .from('roles')
    .update(updateData)
    .eq('id', body.id);

  if (updateError) throw new Error(`更新失败: ${updateError.message}`);

  // Update permissions if provided
  if (body.permission_ids !== undefined) {
    // Delete existing
    await serviceClient
      .from('role_permissions')
      .delete()
      .eq('role_id', body.id);

    // Insert new
    if (body.permission_ids.length > 0) {
      const rolePerms = [...new Set<string>(body.permission_ids)].map(permId => ({
        role_id: body.id,
        permission_id: permId,
      }));

      const { error: rpError } = await serviceClient
        .from('role_permissions')
        .insert(rolePerms);

      if (rpError) throw new Error(`分配权限失败: ${rpError.message}`);
    }
  }

  return NextResponse.json({ message: '更新成功' });
}

// DELETE /api/roles - 删除角色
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
  const roleId = searchParams.get('id');

  if (!roleId) {
    return NextResponse.json({ error: '缺少角色ID' }, { status: 400 });
  }

  const serviceClient = getSupabaseClient();
  const permissions = await getAccountPermissions(serviceClient, user.id);
  if (!permissions.has('role:manage')) {
    return NextResponse.json({ error: '当前账号无角色管理权限' }, { status: 403 });
  }

  const roleError = await validateExistingRole(serviceClient, permissions, roleId);
  if (roleError) return roleError;

  const { error: deleteError } = await serviceClient
    .from('roles')
    .delete()
    .eq('id', roleId)
    .eq('is_system', false);

  if (deleteError) throw new Error(`删除失败: ${deleteError.message}`);

  return NextResponse.json({ message: '删除成功' });
}
