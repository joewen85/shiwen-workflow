import { NextRequest, NextResponse } from 'next/server';
import { usesPostgres } from '@/storage/database/backend';
import { getSupabaseClient } from '@/storage/database/supabase-client';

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
      } else {
        console.log(`Created role: ${role.id}`);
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
      } else {
        console.log(`Created permission: ${perm.id}`);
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
        } else {
          console.log(`Created role_permission: ${roleId}-${permId}`);
        }
      }
    }
  }
}

// GET /api/init-rbac - 初始化 RBAC 数据（仅首次调用）
export async function GET() {
  if (usesPostgres()) return NextResponse.json({ error: '请通过 pnpm db:migrate 初始化权限' }, { status: 403 });
  try {
    const supabase = getSupabaseClient();

    // 检查是否已初始化
    const { data: roleCount } = await supabase
      .from('roles')
      .select('id', { count: 'exact', head: true });

    if (roleCount && roleCount.length > 0) {
      return NextResponse.json({
        success: true,
        message: 'RBAC 数据已存在，无需初始化',
        initialized: false,
      });
    }

    // 初始化 RBAC 数据
    await initializeRBAC(supabase);

    return NextResponse.json({
      success: true,
      message: 'RBAC 数据初始化成功',
      initialized: true,
    });
  } catch (error: any) {
    console.error('Init RBAC error:', error);
    return NextResponse.json({
      error: `初始化失败：${error.message || '请稍后重试'}`,
    }, { status: 500 });
  }
}

// POST /api/init-rbac - 强制重新初始化 RBAC 数据
export async function POST() {
  if (usesPostgres()) return NextResponse.json({ error: '请通过 pnpm db:migrate 初始化权限' }, { status: 403 });
  try {
    const supabase = getSupabaseClient();
    await initializeRBAC(supabase);

    return NextResponse.json({
      success: true,
      message: 'RBAC 数据初始化成功',
    });
  } catch (error: any) {
    console.error('Init RBAC error:', error);
    return NextResponse.json({
      error: `初始化失败：${error.message || '请稍后重试'}`,
    }, { status: 500 });
  }
}
