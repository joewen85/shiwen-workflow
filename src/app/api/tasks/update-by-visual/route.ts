import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 根据视觉安排信息更新任务状态
export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseClient();
    const { taskId, person, project, work, date, status } = await request.json();

    if (!person || !project || !date || !status) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    // 查找匹配的任务
    let taskQuery = supabase.from('tasks').select('*');
    if (taskId) {
      taskQuery = taskQuery.eq('id', taskId);
    } else {
      taskQuery = taskQuery
        .eq('person', person)
        .eq('project', project)
        .eq('date', date)
        .ilike('work', `%${work}%`);
    }
    const { data: tasks, error: queryError } = await taskQuery;

    if (queryError) {
      console.error('查询任务失败:', queryError);
      return NextResponse.json({ error: queryError.message }, { status: 500 });
    }

    if (!tasks || tasks.length === 0) {
      return NextResponse.json({ 
        success: false, 
        message: `未找到匹配的任务：${person}-${project}-${work} (${date})` 
      }, { status: 404 });
    }

    // 更新所有匹配的任务
    for (const task of tasks) {
      const { error: updateError } = await supabase
        .from('tasks')
        .update({ status })
        .eq('id', task.id);

      if (updateError) {
        console.error('更新任务状态失败:', updateError);
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }
    }

    // 如果状态变为"已完成"，同步更新视觉安排表
    if (status === '已完成') {
      const year = new Date(date).getFullYear();
      const month = new Date(date).getMonth() + 1;
      
      const { data: visualRows } = await supabase
        .from('visual_arrangements')
        .select('*')
        .eq('year', year)
        .eq('month', month)
        .ilike('extra', `%${work}%`);

      if (visualRows && visualRows.length > 0) {
        for (const row of visualRows) {
          const dayData = row.day_data || {};
          const dayColors = row.day_colors || {};
          
          // 更新为完成状态
          if (dayData[date]) {
            dayData[date] = `${person}-${project}-完成`;
            dayColors[date] = '#dc2626';
            
            await supabase
              .from('visual_arrangements')
              .update({ day_data: dayData, day_colors: dayColors })
              .eq('id', row.id);
          }
        }
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: `已更新 ${tasks.length} 个任务的状态为"${status}"` 
    });
  } catch (error) {
    console.error('更新任务状态异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
