import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET - 获取排班数据
export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');

    if (!year || !month) {
      return NextResponse.json({ error: '年份和月份不能为空' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();
    const { data, error } = await serviceClient
      .from('shift_schedules')
      .select('*')
      .eq('year', parseInt(year))
      .eq('month', parseInt(month))
      .order('employee_name')
      .order('day');

    if (error) throw error;

    return NextResponse.json({ schedules: data || [] });
  } catch (error) {
    console.error('获取排班数据失败:', error);
    return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
  }
}

// POST - 保存排班数据
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const body = await request.json();
    const { year, month, schedules } = body;

    if (!year || !month || !schedules || !Array.isArray(schedules)) {
      return NextResponse.json({ error: '参数不完整' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();

    // 先删除该月的所有排班数据
    const { error: deleteError } = await serviceClient
      .from('shift_schedules')
      .delete()
      .eq('year', year)
      .eq('month', month);

    if (deleteError) throw deleteError;

    // 插入新的排班数据
    const insertData = schedules.map((s: any) => ({
      year,
      month,
      employee_name: s.employee_name,
      position: s.position,
      day: s.day,
      shift_type: s.shift_type,
      notes: s.notes || null,
      created_by: user.id,
    }));

    if (insertData.length > 0) {
      const { error: insertError } = await serviceClient
        .from('shift_schedules')
        .insert(insertData);

      if (insertError) throw insertError;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('保存排班数据失败:', error);
    return NextResponse.json({ error: '保存失败' }, { status: 500 });
  }
}
