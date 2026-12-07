import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 从设计安排表格生成任务
export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseClient();
    const { year, month } = await request.json();

    // 获取设计安排数据
    const { data: designData, error: designError } = await supabase
      .from('design_arrangements_3')
      .select('*')
      .eq('year', year)
      .eq('month', month);

    if (designError) {
      console.error('获取设计安排失败:', designError);
      return NextResponse.json({ error: designError.message }, { status: 500 });
    }

    const tasks = [];

    // 解析每个单元格生成任务
    for (const row of designData || []) {
      const dayData = row.day_data || {};
      const extraWork = row.extra || ''; // 具体工作（第三列）

      // 合并单元格保存时只在起始日期保留内容，被覆盖日期不会写入 day_data。
      // 因此只按 day_data 中实际有内容的日期生成一次，不能再把合并区间逐日展开。
      for (const [dateStr, cellContent] of Object.entries(dayData)) {
        if (!cellContent || !(cellContent as string).trim()) continue;
        
        const content = (cellContent as string).trim();
        
        // 检查是否符合"负责人 - 项目"格式（2 段）
        const parts = content.split('-').map((p: string) => p.trim());
        
        if (parts.length < 2) {
          console.log(`跳过不符合格式的内容：${content} (日期：${dateStr})`);
          continue;
        }

        const person = parts[0];
        const project = parts[1];
        const work = extraWork; // 使用 extra 字段作为具体工作

        tasks.push({
          date: dateStr,
          person,
          project,
          work,
          progress: 0,
          status: '未开始',
          actual_date: null,
          remark: null,
          source: 'auto',
        });
      }
    }

    // 先删除该月份的旧任务
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate(); // 获取该月最后一天
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')} 23:59:59`;

    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .gte('date', startDate)
      .lte('date', endDate);

    if (deleteError) {
      console.error('删除旧任务失败:', deleteError);
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    // 批量插入新任务
    if (tasks.length > 0) {
      const { data: insertedTasks, error: insertError } = await supabase
        .from('tasks')
        .insert(tasks)
        .select();

      if (insertError) {
        console.error('插入任务失败:', insertError);
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }

      return NextResponse.json({ tasks: insertedTasks, count: insertedTasks.length });
    }

    return NextResponse.json({ tasks: [], count: 0 });
  } catch (error) {
    console.error('生成任务异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
