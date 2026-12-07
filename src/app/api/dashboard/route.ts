import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET /api/dashboard - 获取仪表盘统计数据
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

  // Get total users count
  const { count: totalUsers, error: usersError } = await serviceClient
    .from('profiles')
    .select('*', { count: 'exact', head: true });

  if (usersError) throw new Error(`统计失败: ${usersError.message}`);

  // Get active users count
  const { count: activeUsers, error: activeError } = await serviceClient
    .from('profiles')
    .select('*', { count: 'exact', head: true })
    .eq('is_active', true);

  if (activeError) throw new Error(`统计失败: ${activeError.message}`);

  // Get roles count
  const { count: totalRoles, error: rolesError } = await serviceClient
    .from('roles')
    .select('*', { count: 'exact', head: true });

  if (rolesError) throw new Error(`统计失败: ${rolesError.message}`);

  // Get permissions count
  const { count: totalPermissions, error: permsError } = await serviceClient
    .from('permissions')
    .select('*', { count: 'exact', head: true });

  if (permsError) throw new Error(`统计失败: ${permsError.message}`);

  // Get recent users
  const { data: recentUsers, error: recentError } = await serviceClient
    .from('profiles')
    .select('id, username, display_name, is_active, created_at, roles(display_name)')
    .order('created_at', { ascending: false })
    .limit(5);

  if (recentError) throw new Error(`查询失败: ${recentError.message}`);

  return NextResponse.json({
    total_users: totalUsers || 0,
    active_users: activeUsers || 0,
    total_roles: totalRoles || 0,
    total_permissions: totalPermissions || 0,
    recent_users: recentUsers || [],
  });
}
