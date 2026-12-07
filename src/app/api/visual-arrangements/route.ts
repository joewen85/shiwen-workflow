import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取视觉安排列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const year = parseInt(searchParams.get('year') || '');
    const month = parseInt(searchParams.get('month') || '');
    const assignee = searchParams.get('assignee'); // 按执行人过滤

    if (!year || !month) {
      return NextResponse.json({ error: '年份和月份不能为空' }, { status: 400 });
    }

    const supabase = await getSupabaseClient();
    let query = supabase
      .from('tasks')
      .select('*')
      .gte('date', `${year}-${String(month).padStart(2, '0')}-01`)
      .lte('date', `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')} 23:59:59`)
      .order('date', { ascending: true });

    const { data, error } = await query;

    if (error) {
      console.error('查询视觉安排失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, username, display_name');

    const normalize = (value: unknown) => String(value || '').trim().toLowerCase();
    const profileAliases = (profile: any) =>
      [profile.id, profile.username, profile.display_name].filter(Boolean).map(normalize);
    const selectedProfile = assignee
      ? (profiles || []).find((profile: any) => profileAliases(profile).includes(normalize(assignee)))
      : null;
    const selectedAliases = new Set(
      selectedProfile ? profileAliases(selectedProfile) : (assignee ? [normalize(assignee)] : [])
    );
    const getDisplayName = (value: unknown) => {
      const matchingProfile = (profiles || []).find((profile: any) =>
        profileAliases(profile).includes(normalize(value))
      );
      if (matchingProfile) return matchingProfile.display_name || matchingProfile.username;
      return normalize(value).includes('@') ? '未匹配人员' : String(value || '');
    };

    // tasks.id 是推送的唯一依据；同一任务只返回一张卡片。
    const uniqueTasks = Array.from(
      new Map((data || []).map((task: any) => [String(task.id), task])).values()
    ).filter((task: any) => {
      if (task.status === '已完成') return false;
      if (!assignee) return true;
      return (task.assignees || []).some((value: unknown) => selectedAliases.has(normalize(value)));
    });

    const filteredData = uniqueTasks.map((task: any, index: number) => {
      const date = String(task.date || '').slice(0, 10);
      const rawAssignees = Array.isArray(task.assignees) ? task.assignees : [];
      return {
        id: `task-${task.id}`,
        source_task_id: task.id,
        row_index: index,
        extra: task.work || '',
        day_data: { [date]: `${task.person || ''}-${task.project || ''}` },
        day_colors: {},
        assignees: rawAssignees,
        assignee_names: Array.from(new Set(rawAssignees.map(getDisplayName))),
      };
    });

    return NextResponse.json({ success: true, data: filteredData, totalCards: filteredData.length });
  } catch (error) {
    console.error('获取视觉安排异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

// 保存视觉安排
export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseClient();
    const { year, month, rows } = await request.json();

    if (!year || !month || !rows || !Array.isArray(rows)) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    // 先删除该年月的所有数据
    const { error: deleteError } = await supabase
      .from('visual_arrangements')
      .delete()
      .eq('year', year)
      .eq('month', month);

    if (deleteError) {
      console.error('删除旧数据失败:', deleteError);
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    // 插入新数据
    const insertData = rows.map((row: any, index: number) => ({
      year,
      month,
      row_index: index,
      platform: row.platform || '',
      shop: row.shop || '',
      extra: row.extra || '',
      day_data: row.dayData || {},
      day_colors: row.dayColors || {},
      merged_cells: row.mergedCells || [],
    }));

    if (insertData.length > 0) {
      const { error: insertError } = await supabase
        .from('visual_arrangements')
        .insert(insertData);

      if (insertError) {
        console.error('插入数据失败:', insertError);
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('保存视觉安排异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
