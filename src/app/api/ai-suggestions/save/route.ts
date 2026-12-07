import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

type SavedTaskRow = Record<string, unknown> & {
  id?: string;
  task_id?: string | null;
  source?: string | null;
};

type WorkflowSummary = Record<string, unknown> & {
  id: string;
  status?: string | null;
  progress?: number | null;
  category?: string | null;
  project?: string | null;
  canvas_data?: Record<string, unknown> | null;
};

type SelectedTaskInput = {
  id?: string;
  name?: string;
  project?: string;
  brand?: string;
  platform?: string;
  content?: string;
  notes?: string;
  priority?: string;
  source?: string;
};

function parseFixedOccurrenceTaskId(value: unknown) {
  const match = /^fixed:([^:]+):(\d{4}-\d{2}-\d{2})$/.exec(String(value || ''));
  return match ? { recordId: match[1], occurrenceDate: match[2] } : null;
}

function fixedCompletionDates(notes: unknown) {
  const match = String(notes || '').match(/\[\[FW_WEEK_META:([A-Za-z0-9_-]+)\]\]\s*$/);
  if (!match) return [] as string[];
  try {
    const parsed = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    return [...new Set([...(Array.isArray(parsed.completionDates) ? parsed.completionDates : []), parsed.completionDate]
      .map(value => String(value || '').trim()).filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort();
  } catch { return [] as string[]; }
}

// UUID 字符串转字节数组
function uuidToBytes(uuid: string): number[] {
  const hex = uuid.replace(/-/g, '');
  const bytes = [];
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(parseInt(hex.substr(i, 2), 16));
  }
  return bytes;
}

// GET - 获取已保存的已选任务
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
    const executor_id = searchParams.get('executor_id');
    const executor_bytes_str = searchParams.get('executor_bytes');

    console.log('=== GET /api/ai-suggestions/save ===');
    console.log('executor_id:', executor_id);
    console.log('executor_bytes_str:', executor_bytes_str);

    if (!executor_id) {
      return NextResponse.json({ error: '缺少执行人 ID' }, { status: 400 });
    }

    // 优先使用字节数组，避免 UUID 转换丢失数据
    let executorBytes: number[];
    if (executor_bytes_str) {
      try {
        executorBytes = JSON.parse(executor_bytes_str);
      } catch {
        executorBytes = uuidToBytes(executor_id);
      }
    } else {
      executorBytes = uuidToBytes(executor_id);
    }
    console.log('final executorBytes:', executorBytes);

    const serviceClient = getSupabaseClient();
    
    // executor_id 是 text 类型，需要将字节数组转换为字符串格式
    const executorIdStr = JSON.stringify(executorBytes);
    console.log('querying with executorIdStr:', executorIdStr);
    
    const { data, error } = await serviceClient
      .from('ai_selected_tasks')
      .select('*')
      .eq('executor_id', executorIdStr)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Fetch error:', error);
      return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
    }

    const savedTasks = (data || []) as SavedTaskRow[];
    const workflowMap = new Map<string, WorkflowSummary>();
    const fixedWorkMap = new Map<string, Record<string, unknown>>();
    const meetingMap = new Map<string, Record<string, unknown>>();
    const excludedProjectsByCategory = new Map<string, Set<string>>();
    let workflowLookupSucceeded = true;

    // 根据 task_id 关联查询 workflows 表，获取每个任务的真实状态与预估时间
    if (savedTasks.length > 0) {
      const taskIds = savedTasks
        .filter(task => task.source !== 'fixed' && task.source !== 'meeting')
        .map(task => task.task_id)
        .filter((taskId): taskId is string => Boolean(taskId));
      if (taskIds.length > 0) {
        const { data: wfData, error: wfError } = await serviceClient
          .from('workflows')
          .select('*')
          .in('id', taskIds);
        if (wfError) {
          workflowLookupSucceeded = false;
          console.error('Fetch linked workflows error:', wfError);
        } else if (wfData) {
          const workflowRows = wfData as WorkflowSummary[];
          const wfMap = new Map(workflowRows.map(w => [w.id, w]));
          for (const [taskId, workflow] of wfMap) workflowMap.set(String(taskId), workflow);
          for (const t of savedTasks) {
            const wf = wfMap.get(String(t.task_id));
            if (wf) {
              t.workflow_status = wf.status;
              t.workflow_progress = wf.progress;
              t.workflow_estimated_time = wf.estimated_time;
              t.workflow_name = wf.name;
              t.workflow_description = wf.description;
              t.workflow_content = wf.content;
              t.workflow_end_date = wf.end_date;
              t.workflow_assigner_id = wf.assigner_id;
              t.workflow_executor_id = wf.executor_id ?? '';
              t.workflow_executor_ids = wf.executor_ids;
              t.workflow_collaborator_ids = wf.collaborator_ids;
              t.workflow_collaborators = wf.collaborators;
              t.workflow_category = wf.category;
              t.workflow_canvas_data = wf.canvas_data;
            }
          }
        }
      }
    }

    const meetingIds = Array.from(new Set(savedTasks
      .filter(task => task.source === 'meeting')
      .map(task => String(task.task_id || '')).filter(Boolean)));
    if (meetingIds.length > 0) {
      const { data: meetingRows, error: meetingError } = await serviceClient
        .from('meeting_registers').select('id,status,executor').in('id', meetingIds);
      if (meetingError) {
        console.error('Fetch linked meeting registers error:', meetingError);
      } else {
        for (const row of meetingRows || []) meetingMap.set(String(row.id), row);
        for (const task of savedTasks) {
          if (task.source !== 'meeting') continue;
          const meeting = meetingMap.get(String(task.task_id || ''));
          if (meeting) task.meeting_executor = meeting.executor ?? '';
        }
      }
    }

    if (savedTasks.length > 0) {
      const { data: workspaceRows, error: workspaceError } = await serviceClient
        .from('workflows')
        .select('category,canvas_data,updated_at')
        .in('category', ['activity_workspace', 'daily_workspace'])
        .order('updated_at', { ascending: false });
      if (workspaceError) {
        console.error('Fetch activity workspace exclusions error:', workspaceError);
      } else {
        for (const row of workspaceRows || []) {
          const category = String(row.category || '');
          if (excludedProjectsByCategory.has(category)) continue;
          const canvas = row.canvas_data && typeof row.canvas_data === 'object'
            ? row.canvas_data as Record<string, unknown>
            : {};
          const workspace = canvas.activityWorkspace && typeof canvas.activityWorkspace === 'object'
            ? canvas.activityWorkspace as Record<string, unknown>
            : {};
          const names = [
            ...(Array.isArray(workspace.templateProjects) ? workspace.templateProjects : []),
            ...(Array.isArray(workspace.hiddenProjects) ? workspace.hiddenProjects : []),
            ...(Array.isArray(workspace.deletedProjects) ? workspace.deletedProjects : []),
          ].map(name => String(name || '').trim()).filter(Boolean);
          excludedProjectsByCategory.set(category, new Set(names));
        }
      }
    }

    const fixedSelections = savedTasks
      .filter(task => task.source === 'fixed')
      .map(task => ({ task, parsed: parseFixedOccurrenceTaskId(task.task_id) }))
      .filter((item): item is { task: SavedTaskRow; parsed: { recordId: string; occurrenceDate: string } } => Boolean(item.parsed));
    const fixedIds = Array.from(new Set(fixedSelections.map(item => item.parsed.recordId)));
    if (fixedIds.length > 0) {
      const { data: fixedRows, error: fixedError } = await serviceClient
        .from('fixed_works').select('id,duration,frequency,status,notes,executor').in('id', fixedIds);
      if (fixedError) {
        console.error('Fetch linked fixed works error:', fixedError);
      } else {
        for (const row of fixedRows || []) fixedWorkMap.set(String(row.id), row);
        for (const item of fixedSelections) {
          const fixed = fixedWorkMap.get(item.parsed.recordId);
          if (!fixed) continue;
          item.task.fixed_record_id = item.parsed.recordId;
          item.task.fixed_occurrence_date = item.parsed.occurrenceDate;
          item.task.fixed_duration = fixed.duration;
          item.task.fixed_executor = fixed.executor ?? '';
          item.task.fixed_frequency = fixed.frequency;
          item.task.fixed_status = fixed.status;
          const dates = fixedCompletionDates(fixed.notes);
          item.task.fixed_actual_completion_dates = dates;
          item.task.fixed_actual_completion_date = dates.at(-1) || '';
        }
      }
    }

    // 个人 AI 简报只保留未完成且仍可执行的任务。固定工作没有 workflows 记录，不能误删。
    // 同时清理今天、昨天及更早的历史残留；这里只删除“已选”关联，不删除任务和实际完成日期。
    const staleRowIds: string[] = [];
    const visibleTasks = savedTasks.filter(task => {
      if (task.source === 'fixed') {
        const parsed = parseFixedOccurrenceTaskId(task.task_id);
        const fixed = parsed ? fixedWorkMap.get(parsed.recordId) : null;
        const isStale = !parsed || !fixed || fixed.status === '已完成' || fixed.status === '取消';
        if (isStale && task.id) staleRowIds.push(task.id);
        return !isStale;
      }
      if (task.source === 'meeting') {
        const meeting = meetingMap.get(String(task.task_id || ''));
        const isStale = !meeting || meeting.status === '已完成' || meeting.status === '取消';
        if (isStale && task.id) staleRowIds.push(task.id);
        return !isStale;
      }
      // 关联查询失败时保留现有数据且不执行删除，避免网络或数据库瞬时故障造成误清理。
      if (!workflowLookupSucceeded) return true;

      const workflow = workflowMap.get(String(task.task_id));
      const canvas = workflow?.canvas_data && typeof workflow.canvas_data === 'object'
        ? workflow.canvas_data as Record<string, unknown>
        : {};
      const activityTask = canvas.activityTask && typeof canvas.activityTask === 'object'
        ? canvas.activityTask as Record<string, unknown>
        : {};
      const activityStatus = String(activityTask.status || '').trim().toLowerCase();
      const activityCompleted = activityStatus === 'completed'
        || activityStatus === '已完成'
        || Number(activityTask.progress || 0) >= 100;
      const projectName = String(activityTask.department || workflow?.project || task.project || '').trim();
      const workspaceCategory = workflow?.category === 'activity'
        ? 'activity_workspace'
        : workflow?.category === 'daily_activity'
          ? 'daily_workspace'
          : '';
      const excludedByWorkspace = Boolean(
        workspaceCategory
        && excludedProjectsByCategory.get(workspaceCategory)?.has(projectName)
      );
      const isStale = !workflow
        || workflow.status === 'completed'
        || workflow.status === 'archived'
        || Number(workflow.progress || 0) >= 100
        || activityCompleted
        || activityTask.templateOnly === true
        || excludedByWorkspace;
      if (isStale && task.id) staleRowIds.push(task.id);
      return !isStale;
    });

    if (staleRowIds.length > 0) {
      const { error: cleanupError } = await serviceClient
        .from('ai_selected_tasks')
        .delete()
        .in('id', staleRowIds);
      if (cleanupError) console.error('Cleanup stale selected tasks error:', cleanupError);
    }

    return NextResponse.json({ data: visibleTasks });
  } catch (error) {
    console.error('Get selected tasks error:', error);
    return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
  }
}

// POST - 保存已选任务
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
    const { executor_id, executor_bytes, tasks } = body;

    console.log('=== POST /api/ai-suggestions/save ===');
    console.log('executor_id:', executor_id);
    console.log('executor_bytes:', executor_bytes);
    console.log('tasks count:', tasks?.length);

    if (!executor_id || !tasks || !Array.isArray(tasks)) {
      return NextResponse.json({ error: '数据格式错误' }, { status: 400 });
    }

    // 优先使用前端传来的字节数组，避免 UUID 转换丢失数据
    const executorBytes = executor_bytes || uuidToBytes(executor_id);
    console.log('final executorBytes:', executorBytes);

    const serviceClient = getSupabaseClient();

    // 保存已选任务到 ai_selected_tasks 表
    // executor_id 是 text 类型，需要将字节数组转换为字符串格式
    const executorIdStr = JSON.stringify(executorBytes);
    console.log('saving with executorIdStr:', executorIdStr);
    
    const uniqueTasks = [...new Map((tasks as SelectedTaskInput[])
      .filter(task => String(task.id || '').trim())
      .map(task => [String(task.id), task])).values()];
    const desiredRows = uniqueTasks.map(task => ({
      task_id: task.id,
      executor_id: executorIdStr,
      task_name: task.name || '',
      project: task.project || '',
      brand: task.brand || '',
      platform: task.platform || '',
      content: task.content || '',
      notes: task.notes || '',
      priority: task.priority || '',
      source: task.source || 'suggested',
      created_by: user.id,
    }));

    // 增量保存：先新增缺少项、再更新已有项，全部成功后才清理取消项。
    // 不能先删除后插入，否则插入瞬时失败会让该执行人的已选任务全部丢失。
    const { data: existingRows, error: existingError } = await serviceClient
      .from('ai_selected_tasks')
      .select('*')
      .eq('executor_id', executorIdStr);

    if (existingError) {
      console.error('Fetch existing selections error:', existingError);
      return NextResponse.json({ error: '读取原有已选任务失败，本次未修改数据' }, { status: 500 });
    }

    const existingByTaskId = new Map<string, SavedTaskRow>();
    const duplicateRowIds: string[] = [];
    for (const row of (existingRows || []) as SavedTaskRow[]) {
      const taskId = String(row.task_id || '');
      if (!taskId || existingByTaskId.has(taskId)) {
        if (row.id) duplicateRowIds.push(row.id);
      } else {
        existingByTaskId.set(taskId, row);
      }
    }

    const rowsToInsert = desiredRows.filter(row => !existingByTaskId.has(String(row.task_id)));
    if (rowsToInsert.length > 0) {
      const { error: insertError } = await serviceClient
        .from('ai_selected_tasks')
        .insert(rowsToInsert);

      if (insertError) {
        console.error('Insert error:', insertError);
        return NextResponse.json({ error: '新增已选任务失败，原有数据已保留' }, { status: 500 });
      }
    }

    const updateResults = await Promise.all(desiredRows.map(async row => {
      const existing = existingByTaskId.get(String(row.task_id));
      if (!existing?.id) return null;
      const { error } = await serviceClient.from('ai_selected_tasks').update(row).eq('id', existing.id);
      return error;
    }));
    const updateError = updateResults.find(Boolean);
    if (updateError) {
      console.error('Update selections error:', updateError);
      return NextResponse.json({ error: '更新已选任务失败，原有数据已保留' }, { status: 500 });
    }

    const desiredTaskIds = new Set(desiredRows.map(row => String(row.task_id)));
    const staleRowIds = [
      ...duplicateRowIds,
      ...(existingRows || [])
        .filter(row => !desiredTaskIds.has(String(row.task_id || '')))
        .map(row => String(row.id || ''))
        .filter(Boolean),
    ];
    if (staleRowIds.length > 0) {
      const { error: cleanupError } = await serviceClient.from('ai_selected_tasks').delete().in('id', [...new Set(staleRowIds)]);
      if (cleanupError) {
        console.error('Cleanup selections error:', cleanupError);
        return NextResponse.json({ error: '任务已保存，但取消项清理失败，请重试一次' }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, count: uniqueTasks.length });
  } catch (error) {
    console.error('Save selected tasks error:', error);
    return NextResponse.json({ error: '保存失败' }, { status: 500 });
  }
}

// PATCH - 即时更新已选任务级别，不重写执行人的整个已选列表
export async function PATCH(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json();
    const executorId = String(body.executor_id || '').trim();
    const taskId = String(body.task_id || '').trim();
    const priority = String(body.priority || '').trim();
    if (!executorId || !taskId || !['high', 'medium', 'low'].includes(priority)) {
      return NextResponse.json({ error: '级别更新参数错误' }, { status: 400 });
    }
    const executorBytes = Array.isArray(body.executor_bytes) ? body.executor_bytes : uuidToBytes(executorId);
    const executorIdStr = JSON.stringify(executorBytes);
    const serviceClient = getSupabaseClient();
    const { error } = await serviceClient.from('ai_selected_tasks')
      .update({ priority })
      .eq('executor_id', executorIdStr)
      .eq('task_id', taskId);
    if (error) return NextResponse.json({ error: `保存已选任务级别失败：${error.message}` }, { status: 500 });
    return NextResponse.json({ success: true, priority });
  } catch (error) {
    console.error('Update selected task priority error:', error);
    return NextResponse.json({ error: '保存已选任务级别失败' }, { status: 500 });
  }
}
