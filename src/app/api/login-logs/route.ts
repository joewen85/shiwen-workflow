import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET /api/login-logs - 获取登录日志
export async function GET(req: NextRequest) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1');
  const pageSize = parseInt(searchParams.get('pageSize') || '50');
  const email = searchParams.get('email') || '';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';

  const serviceClient = getSupabaseClient();

  // 获取登录日志（从 audit_log_entries 表）
  let query = serviceClient
    .from('audit_log_entries')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  // 按邮箱筛选（需要从 payload 中提取）
  if (email) {
    query = query.ilike('payload', `%${email}%`);
  }

  // 按日期范围筛选
  if (startDate) {
    query = query.gte('created_at', startDate);
  }
  if (endDate) {
    query = query.lte('created_at', endDate);
  }

  const { data, error, count } = await query;
  if (error) {
    console.error('查询登录日志失败:', error);
    return NextResponse.json({ error: '查询失败' }, { status: 500 });
  }

  // 解析 payload 获取邮箱和事件类型
  const logs = (data || []).map(log => {
    let payload: any = {};
    try {
      payload = typeof log.payload === 'string' ? JSON.parse(log.payload) : log.payload;
    } catch (e) {
      // 忽略解析错误
    }

    return {
      id: log.id,
      created_at: log.created_at,
      ip_address: log.ip_address,
      event_type: payload.event || 'unknown',
      email: payload.user?.email || payload.email || 'unknown',
      raw_payload: log.payload,
    };
  });

  return NextResponse.json({ logs, total: count || 0, page, pageSize });
}
