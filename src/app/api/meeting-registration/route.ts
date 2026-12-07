import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET - 获取固定工作列表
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
    const project = searchParams.get('project') || '';

    const serviceClient = getSupabaseClient();
    let query = serviceClient
      .from('meeting_registrations')
      .select('*')
      .eq('created_by', user.id)
      .order('created_at', { ascending: false });

    if (project) {
      query = query.eq('project', project);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Fetch fixed works error:', error);
      return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
    }

    return NextResponse.json({ data: data || [] });
  } catch (error) {
    console.error('Get fixed works error:', error);
    return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
  }
}

// POST - 保存固定工作列表（批量保存）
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
    const { rows } = body;

    if (!rows || !Array.isArray(rows)) {
      return NextResponse.json({ error: '数据格式错误' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();

    // 删除该用户的所有固定工作记录
    const { error: deleteError } = await serviceClient
      .from('meeting_registrations')
      .delete()
      .eq('created_by', user.id);

    if (deleteError) {
      console.error('Delete error:', deleteError);
    }

    // 插入新数据
    if (rows.length > 0) {
      const insertData = rows.map((row: any) => ({
        project: row.project || '',
        brand: row.brand || '',
        platform: row.platform || '',
        task_name: row.task_name || '',
        work_content: row.work_content || '',
        assigner: row.assigner || '',
        executor: row.executor || '',
        day: row.day || '',
        reminder_date: row.reminder_date || '',
        status: row.status || '正常',
        notes: row.notes || '',
        created_by: user.id,
      }));

      const { error: insertError } = await serviceClient
        .from('meeting_registrations')
        .insert(insertData);

      if (insertError) {
        console.error('Insert error:', insertError);
        return NextResponse.json({ error: '保存失败' }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, message: '保存成功' });
  } catch (error) {
    console.error('Save fixed works error:', error);
    return NextResponse.json({ error: '保存失败' }, { status: 500 });
  }
}
