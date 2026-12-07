import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { usesPostgres } from '@/storage/database/backend';
import { usernameToInternalEmail } from '@/lib/internal-account';

// 默认角色定义
const DEFAULT_ROLES = [
  { id: 'role-super-admin', name: 'super_admin', display_name: '超级管理员', description: '拥有所有权限', is_system: true },
  { id: 'role-admin', name: 'admin', display_name: '管理员', description: '拥有大部分权限', is_system: true },
  { id: 'role-user', name: 'user', display_name: '普通用户', description: '基础权限', is_system: true },
];

// 默认权限定义
const DEFAULT_PERMISSIONS = [
  { id: 'perm-dashboard', code: 'dashboard:view', display_name: '查看仪表盘', module: 'dashboard' },
  { id: 'perm-user-view', code: 'user:view', display_name: '查看用户', module: 'user' },
  { id: 'perm-user-manage', code: 'user:manage', display_name: '管理用户', module: 'user' },
  { id: 'perm-role-view', code: 'role:view', display_name: '查看角色', module: 'role' },
  { id: 'perm-role-manage', code: 'role:manage', display_name: '管理角色', module: 'role' },
  { id: 'perm-workflow', code: 'workflow:access', display_name: '访问工作流', module: 'workflow' },
  { id: 'perm-workflow-manage', code: 'workflow:manage', display_name: '管理工作流', module: 'workflow' },
  { id: 'perm-oa', code: 'oa:access', display_name: '访问 OA 审批', module: 'oa' },
  { id: 'perm-data-board', code: 'data_board:access', display_name: '访问数据看板', module: 'data_board' },
  { id: 'perm-brand', code: 'brand:access', display_name: '访问品牌战略', module: 'brand' },
  { id: 'perm-ecommerce', code: 'ecommerce:access', display_name: '访问电商商城', module: 'ecommerce' },
];

// 角色 - 权限关联
const ROLE_PERMISSIONS: Record<string, string[]> = {
  'role-super-admin': [
    'perm-dashboard', 'perm-user-view', 'perm-user-manage', 'perm-role-view', 'perm-role-manage',
    'perm-workflow', 'perm-workflow-manage', 'perm-oa', 'perm-data-board', 'perm-brand', 'perm-ecommerce',
  ],
  'role-admin': [
    'perm-dashboard', 'perm-user-view', 'perm-user-manage', 'perm-role-view',
    'perm-workflow', 'perm-workflow-manage', 'perm-oa', 'perm-data-board', 'perm-brand', 'perm-ecommerce',
  ],
  'role-user': ['perm-dashboard', 'perm-workflow'],
};

// 初始化 RBAC 数据
async function initializeRBAC(supabase: any) {
  // 1. 初始化角色
  for (const role of DEFAULT_ROLES) {
    const { data: existing } = await supabase
      .from('roles')
      .select('id')
      .eq('id', role.id)
      .maybeSingle();

    if (!existing) {
      const { error } = await supabase.from('roles').insert(role);
      if (error) {
        console.error(`Failed to insert role ${role.id}:`, error);
      }
    }
  }

  // 2. 初始化权限
  for (const perm of DEFAULT_PERMISSIONS) {
    const { data: existing } = await supabase
      .from('permissions')
      .select('id')
      .eq('id', perm.id)
      .maybeSingle();

    if (!existing) {
      const { error } = await supabase.from('permissions').insert(perm);
      if (error) {
        console.error(`Failed to insert permission ${perm.id}:`, error);
      }
    }
  }

  // 3. 初始化角色 - 权限关联
  for (const [roleId, permIds] of Object.entries(ROLE_PERMISSIONS)) {
    for (const permId of permIds) {
      const { data: existing } = await supabase
        .from('role_permissions')
        .select('id')
        .eq('role_id', roleId)
        .eq('permission_id', permId)
        .maybeSingle();

      if (!existing) {
        const { error } = await supabase
          .from('role_permissions')
          .insert({ role_id: roleId, permission_id: permId });
        if (error) {
          console.error(`Failed to insert role_permission ${roleId}-${permId}:`, error);
        }
      }
    }
  }
}

export async function POST(request: NextRequest) {
  if (usesPostgres()) return NextResponse.json({ error: '请联系管理员创建账号' }, { status: 403 });
  try {
    const body = await request.json();
    const { username, password, display_name, phone } = body;

    if (!username || !password) {
      return NextResponse.json({ error: '用户名和密码不能为空' }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json({ error: '密码长度不能少于 6 位' }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    // 自助注册只用于全新系统创建首位超级管理员；之后必须由超级管理员在用户管理中创建。
    const { count: profileCount, error: countError } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true });
    if (countError) {
      return NextResponse.json({ error: '无法检查系统用户状态' }, { status: 500 });
    }
    const isFirstUser = (profileCount ?? 0) === 0;
    if (!isFirstUser) {
      return NextResponse.json({ error: '自助注册已关闭，请联系超级管理员创建账号' }, { status: 403 });
    }

    // 初始化 RBAC 数据（确保角色和权限存在）
    await initializeRBAC(supabase);

    // 检查用户名是否已存在
    const { data: existingUser, error: checkError } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    if (checkError) {
      console.error('Check username error:', checkError);
    }

    if (existingUser) {
      return NextResponse.json({ error: '用户名已存在' }, { status: 400 });
    }

    // Supabase Auth 需要邮箱格式的标识，但这里使用内部地址，不需要真实邮箱、验证码或邮件。
    const internalEmail = usernameToInternalEmail(username);
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: {
        username,
        display_name: display_name || username,
        phone: phone || null,
      },
    });

    if (authError) {
      console.error('Auth signUp error:', authError);
      return NextResponse.json({ error: `创建用户失败：${authError.message}` }, { status: 500 });
    }

    if (!authData.user) {
      return NextResponse.json({ error: '创建用户失败：未返回用户数据' }, { status: 500 });
    }

    // 创建 profiles 记录（使用 insert 而不是 update）
    const { error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: authData.user.id,
        username,
        display_name: display_name || username,
        phone: phone || null,
        email: internalEmail,
        is_active: true,
      });

    if (profileError) {
      console.error('Profile insert error:', profileError);
      // 如果插入失败，尝试更新
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          username,
          display_name: display_name || username,
          phone: phone || null,
          email: internalEmail,
          is_active: true,
        })
        .eq('id', authData.user.id);

      if (updateError) {
        console.error('Profile update error:', updateError);
      }
    }

    // 分配角色（第一个用户为超级管理员，其他为普通用户）
    const targetRoleName = isFirstUser ? 'super_admin' : 'user';
    const { data: targetRole } = await supabase
      .from('roles')
      .select('id')
      .eq('name', targetRoleName)
      .maybeSingle();

    if (targetRole) {
      const { error: roleError } = await supabase
        .from('profiles')
        .update({ role_id: targetRole.id })
        .eq('id', authData.user.id);

      if (roleError) {
        console.error('Role assignment error:', roleError);
      }
    }

    return NextResponse.json({
      success: true,
      message: isFirstUser ? '注册成功（已自动分配超级管理员角色）' : '注册成功',
      user: {
        id: authData.user.id,
        username,
        display_name: display_name || username,
        role: targetRoleName,
      },
    });
  } catch (error: any) {
    console.error('Register error:', error);
    return NextResponse.json({ error: `注册失败：${error.message || '请稍后重试'}` }, { status: 500 });
  }
}
