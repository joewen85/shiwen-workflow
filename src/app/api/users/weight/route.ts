import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// PUT /api/users/weight - 更新用户权重
export async function PUT(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const body = await request.json();
    const { user_id, priority_weight } = body;

    if (!user_id) {
      return NextResponse.json({ error: '用户ID不能为空' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();
    const { data, error } = await serviceClient
      .from('profiles')
      .update({ priority_weight: priority_weight ?? null, updated_at: new Date().toISOString() })
      .eq('id', user_id)
      .select()
      .single();

    if (error) {
      console.error('更新用户权重失败:', error);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('更新用户权重失败:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}
