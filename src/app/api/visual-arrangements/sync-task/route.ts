import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 同步任务到视觉安排表
export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseClient();
    const { year, month, task } = await request.json();

    // 根据任务的具体工作（work）匹配视觉安排表的 extra 字段
    const { data: visualRows, error: visualError } = await supabase
      .from('visual_arrangements')
      .select('*')
      .eq('year', year)
      .eq('month', month)
      .ilike('extra', `%${task.work}%`);

    if (visualError) {
      console.error('查询视觉安排失败:', visualError);
      return NextResponse.json({ error: visualError.message }, { status: 500 });
    }

    if (!visualRows || visualRows.length === 0) {
      // 没有找到对应工作，创建新行
      // 先获取当前最大的 row_index
      const { data: maxRow, error: maxError } = await supabase
        .from('visual_arrangements')
        .select('row_index')
        .eq('year', year)
        .eq('month', month)
        .order('row_index', { ascending: false })
        .limit(1);

      const nextRowIndex = maxRow && maxRow.length > 0 ? (maxRow[0].row_index || 0) + 1 : 0;

      const { data: newRow, error: insertError } = await supabase
        .from('visual_arrangements')
        .insert({
          year,
          month,
          row_index: nextRowIndex,
          platform: '',
          shop: '',
          extra: task.work,
          day_data: { [task.date]: `${task.person}-${task.project}` },
          day_colors: task.status === '已完成' ? { [task.date]: '#dc2626' } : {},
          merged_cells: [],
          assignees: task.assignees || [],
        })
        .select()
        .single();

      if (insertError) {
        console.error('创建视觉安排失败:', insertError);
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, created: true });
    }

    // 更新匹配到的行（如果有多个匹配，只更新第一个）
    const row = visualRows[0];
    const dayData = row.day_data || {};
    const dayColors = row.day_colors || {};
    
    // 格式化日期为 YYYY-MM-DD
    const dateStr = task.date;
    
    // 根据状态生成单元格内容
    let cellContent = `${task.person}-${task.project}`;
    if (task.status === '已完成') {
      cellContent += '-完成';
      // 已完成的任务用深红色
      dayColors[dateStr] = '#dc2626';
    } else {
      // 非已完成的任务，清除颜色
      delete dayColors[dateStr];
    }
    
    // 更新 day_data 和 day_colors
    dayData[dateStr] = cellContent;
    
    // 保存到数据库（同时保存执行人信息）
    const { error: updateError } = await supabase
      .from('visual_arrangements')
      .update({ 
        day_data: dayData,
        day_colors: dayColors,
        assignees: task.assignees || row.assignees || [],
      })
      .eq('id', row.id);

    if (updateError) {
      console.error('更新视觉安排失败:', updateError);
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('同步任务异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
