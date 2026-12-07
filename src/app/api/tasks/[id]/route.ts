import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 更新任务
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await getSupabaseClient();
    const body = await request.json();

    // 转换字段名为数据库下划线命名
    const dbData: any = {};
    if (body.date !== undefined) dbData.date = body.date;
    if (body.person !== undefined) dbData.person = body.person;
    if (body.project !== undefined) dbData.project = body.project;
    if (body.shop !== undefined) dbData.shop = body.shop;
    if (body.work !== undefined) dbData.work = body.work;
    if (body.progress !== undefined) dbData.progress = body.progress;
    if (body.status !== undefined) dbData.status = body.status;
    if (body.actualDate !== undefined) dbData.actual_date = body.actualDate;
    if (body.remark !== undefined) dbData.remark = body.remark;
    if (body.source !== undefined) dbData.source = body.source;
    if (body.assignees !== undefined) dbData.assignees = body.assignees;

    const { data, error } = await supabase
      .from('tasks')
      .update(dbData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('更新任务失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 如果状态变为"已完成"，同步更新视觉安排表
    if (body.status === '已完成' && data) {
      const { data: visualRows } = await supabase
        .from('visual_arrangements')
        .select('*')
        .eq('year', new Date(data.date).getFullYear())
        .eq('month', new Date(data.date).getMonth() + 1)
        .ilike('extra', `%${data.work}%`);

      if (visualRows && visualRows.length > 0) {
        for (const row of visualRows) {
          const dayData = row.day_data || {};
          const dayColors = row.day_colors || {};
          const dateStr = data.date;
          
          // 更新为完成状态
          if (dayData[dateStr]) {
            dayData[dateStr] = `${data.person}-${data.project}-完成`;
            dayColors[dateStr] = '#dc2626';
            
            await supabase
              .from('visual_arrangements')
              .update({ day_data: dayData, day_colors: dayColors })
              .eq('id', row.id);
          }
        }
      }
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('更新任务异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

// 删除任务
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await getSupabaseClient();

    const { error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('删除任务失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除任务异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
