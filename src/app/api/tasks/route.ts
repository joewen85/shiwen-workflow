import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取任务列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    
    const supabase = await getSupabaseClient();
    let query = supabase.from('tasks').select('*');
    
    // 如果提供了年月，则按日期范围过滤
    if (year && month) {
      const startDate = `${year}-${String(parseInt(month)).padStart(2, '0')}-01`;
      // 获取月末日期
      const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
      const endDate = `${year}-${String(parseInt(month)).padStart(2, '0')}-${String(lastDay).padStart(2, '0')} 23:59:59`;
      query = query.gte('date', startDate).lte('date', endDate);
    }
    
    const { data, error } = await query.order('date', { ascending: true });

    if (error) {
      console.error('获取任务失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 转换字段名为驼峰命名
    const formattedTasks = (data || []).map(task => ({
      id: task.id,
      date: task.date,
      person: task.person,
      project: task.project,
      work: task.work,
      progress: task.progress,
      status: task.status,
      actualDate: task.actual_date,
      remark: task.remark,
      source: task.source,
      assignees: task.assignees || [],
    }));

    return NextResponse.json({ tasks: formattedTasks });
  } catch (error) {
    console.error('获取任务异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

// 创建任务
export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseClient();
    const body = await request.json();

    const { data, error } = await supabase
      .from('tasks')
      .insert(body)
      .select()
      .single();

    if (error) {
      console.error('创建任务失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('创建任务异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
