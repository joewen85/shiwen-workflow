import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(request: NextRequest) {
  try {
    const session = request.headers.get('x-session');
    if (!session) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const supabase = getSupabaseClient(session);
    const { data: { user }, error: userError } = await supabase.auth.getUser(session);
    if (userError || !user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('products')
      .select('manager')
      .not('manager', 'is', null)
      .neq('manager', '');

    if (error) {
      console.error('获取负责人列表失败:', error);
      return NextResponse.json({ error: '获取失败' }, { status: 500 });
    }

    const managers = [...new Set(data.map(d => d.manager).filter(Boolean))];

    return NextResponse.json({ success: true, data: managers });
  } catch (error) {
    console.error('获取负责人列表异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
