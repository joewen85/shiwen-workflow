import { NextRequest, NextResponse } from 'next/server';
import { getAccountPermissions } from '@/storage/database/account-access';
import { isResearchIdeasRequest, researchIdeasCategory, researchScheduleCategory } from '@/lib/product-development';
import { getSupabaseClient } from '@/storage/database/supabase-client';

function completionDates(value: unknown) {
  return [...new Set((Array.isArray(value) ? value : []).map(String).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
}

type Participant = { id: string; name?: string; role?: 'executor' | 'collaborator' };
type Profile = { id: string; username?: string | null; display_name?: string | null };
type WorkflowRow = Record<string, unknown> & {
  executor_id?: unknown;
  executor_ids?: unknown;
  collaborator_ids?: unknown;
  collaborators?: unknown;
};

function uniqueIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(String).filter(Boolean))];
}

function participantIds(workflow: WorkflowRow) {
  const stored = Array.isArray(workflow.collaborators) ? workflow.collaborators as Participant[] : [];
  const executorIds = uniqueIds([
    ...(Array.isArray(workflow.executor_ids) ? workflow.executor_ids : []),
    workflow.executor_id,
    ...stored.filter(item => item?.role === 'executor').map(item => item.id),
  ].filter(Boolean));
  const collaboratorIds = uniqueIds([
    ...(Array.isArray(workflow.collaborator_ids) ? workflow.collaborator_ids : []),
    ...stored.filter(item => item?.role !== 'executor').map(item => item.id),
  ]);
  return { executorIds, collaboratorIds };
}

function storedParticipants(executorIds: string[], collaboratorIds: string[], profileMap: Map<string, Profile>) {
  return [
    ...executorIds.slice(1).map(id => ({ id, name: profileMap.get(id)?.display_name || profileMap.get(id)?.username || id, role: 'executor' as const })),
    ...collaboratorIds.filter(id => !executorIds.includes(id)).map(id => ({ id, name: profileMap.get(id)?.display_name || profileMap.get(id)?.username || id, role: 'collaborator' as const })),
  ];
}

function missingParticipantColumns(message: string) {
  return /executor_ids|collaborator_ids/i.test(message) && /column|schema cache|不存在|字段/i.test(message);
}

function missingAiSelectedTasksTable(message: string) {
  return /does not exist|schema cache|could not find|不存在/i.test(message);
}

function matchesWorkspace(category: unknown, researchIdeas: boolean) {
  return category !== researchScheduleCategory && (category === researchIdeasCategory) === researchIdeas;
}

// GET /api/workflows/[id] - 获取任务详情
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const { id } = await params;
  const serviceClient = getSupabaseClient();
  const researchIdeas = isResearchIdeasRequest(req.nextUrl.searchParams);
  if (researchIdeas && !(await getAccountPermissions(serviceClient, user.id)).has('workflow:access')) {
    return NextResponse.json({ error: '当前账号无权访问研发思路' }, { status: 403 });
  }

  const { data: workflow, error: wfError } = await serviceClient
    .from('workflows')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (wfError) throw new Error(`查询失败：${wfError.message}`);
  if (!workflow || !matchesWorkspace(workflow.category, researchIdeas)) return NextResponse.json({ error: '任务不存在' }, { status: 404 });

  // 获取关联用户信息
  const { data: allProfiles } = await serviceClient
    .from('profiles')
    .select('id, username, display_name');

  const profileMap = new Map((allProfiles || []).map(p => [p.id, p]));

  const { executorIds, collaboratorIds } = participantIds(workflow);
  const result = {
    ...workflow,
    assigner: workflow.assigner_id ? profileMap.get(workflow.assigner_id) : null,
    executor: executorIds.length > 0 ? profileMap.get(executorIds[0]) : null,
    executor_ids: executorIds,
    collaborator_ids: collaboratorIds,
    collaborators: collaboratorIds.map(id => ({
      id,
      name: profileMap.get(id)?.display_name || profileMap.get(id)?.username || id,
    })),
  };

  return NextResponse.json({ workflow: result });
}

// PUT /api/workflows/[id] - 更新任务
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const token = req.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '登录已失效，请重新登录' }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const serviceClient = getSupabaseClient();
    const researchIdeas = isResearchIdeasRequest(req.nextUrl.searchParams);
    if (researchIdeas && !(await getAccountPermissions(serviceClient, user.id)).has('workflow:access')) {
      return NextResponse.json({ error: '当前账号无权访问研发思路' }, { status: 403 });
    }

    const { data: currentWorkflow, error: currentError } = await serviceClient
      .from('workflows').select('*').eq('id', id).maybeSingle();
    if (currentError) return NextResponse.json({ error: `读取任务失败：${currentError.message}` }, { status: 500 });
    if (!currentWorkflow || !matchesWorkspace(currentWorkflow.category, researchIdeas)) return NextResponse.json({ error: '任务不存在' }, { status: 404 });

    const currentParticipants = participantIds(currentWorkflow);
    const executorIds = body.executor_ids !== undefined
      ? uniqueIds(body.executor_ids)
      : currentParticipants.executorIds;
    const collaboratorIds = body.collaborator_ids !== undefined
      ? uniqueIds(body.collaborator_ids)
      : currentParticipants.collaboratorIds;
    const participantIdList = uniqueIds([...executorIds, ...collaboratorIds]);
    let profiles: Profile[] = [];
    if (participantIdList.length) {
      const result = await serviceClient.from('profiles').select('id, username, display_name').in('id', participantIdList);
      profiles = (result.data || []) as Profile[];
    }
    const profileMap = new Map(profiles.map(profile => [String(profile.id), profile]));

    const updateData: Record<string, unknown> = {};
  
  // 基本信息
  if (body.name !== undefined) updateData.name = body.name;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.project !== undefined) updateData.project = body.project;
  if (body.brand !== undefined) updateData.brand = body.brand;
  if (body.platform !== undefined) updateData.platform = body.platform;
  if (body.department !== undefined) updateData.department = body.department;
  
  // 人员相关
  if (body.assigner_id !== undefined) updateData.assigner_id = body.assigner_id;
    if (body.executor_ids !== undefined || body.collaborator_ids !== undefined) {
      updateData.executor_id = executorIds[0] || null;
      updateData.executor_ids = executorIds;
      updateData.collaborator_ids = collaboratorIds;
      updateData.collaborators = storedParticipants(executorIds, collaboratorIds, profileMap);
    }
  
  // 时间相关
  if (body.start_date !== undefined) updateData.start_date = body.start_date;
  if (body.end_date !== undefined) updateData.end_date = body.end_date;
  if (body.estimated_time !== undefined) {
      const estTime = body.estimated_time === '' || body.estimated_time == null ? null : Number(body.estimated_time);
      if (estTime != null && (!Number.isFinite(estTime) || estTime <= 0 || Math.round(estTime * 1000) <= 0)) {
        return NextResponse.json({ error: '请输入大于 0 的分钟数，或选择时长不确定' }, { status: 400 });
      }
      updateData.estimated_time = estTime == null ? null : Math.round(estTime * 1000) / 1000;
  }
  
  // 进度
  if (body.progress !== undefined) {
      const progress = Number(body.progress);
      if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
        return NextResponse.json({ error: '任务进度必须是 0 到 100 之间的数字' }, { status: 400 });
      }
      updateData.progress = progress;
  }

  // 日常登记会根据进度提交 completed；服务端也把 100% 兜底视为已完成，
  // 避免任务已显示完成、个人 AI 简报却仍把它当作进行中。
  if (body.status !== undefined) updateData.status = body.status;
  if (updateData.status === 'completed') {
      updateData.progress = 100;
  } else if (body.status === undefined && Number(updateData.progress) >= 100) {
      updateData.status = 'completed';
  }
  // 活动任务同时有 workflows 主状态和 canvas_data.activityTask 内部状态。
  // 任何入口修改状态或进度时都由服务端统一写两份，避免任务明细已完成、活动专属却仍显示未进行。
  if (body.canvas_data !== undefined) updateData.canvas_data = body.canvas_data;
  const finalStatusForCompletion = String(updateData.status ?? currentWorkflow.status ?? '');
  const finalProgressForCompletion = Number(updateData.progress ?? currentWorkflow.progress ?? 0);
  const submittedCanvas = updateData.canvas_data && typeof updateData.canvas_data === 'object'
    ? updateData.canvas_data as Record<string, unknown>
    : currentWorkflow.canvas_data && typeof currentWorkflow.canvas_data === 'object'
      ? currentWorkflow.canvas_data as Record<string, unknown>
      : {};
  const submittedActivityTask = submittedCanvas.activityTask && typeof submittedCanvas.activityTask === 'object'
    ? submittedCanvas.activityTask as Record<string, unknown>
    : null;
  const completed = finalStatusForCompletion === 'completed'
    || finalStatusForCompletion === 'archived'
    || finalProgressForCompletion >= 100;
  const dates = completionDates(
    submittedCanvas.actualCompletionDates
      ?? submittedActivityTask?.actualCompletionDates,
  );
  if (completed && !dates.length) {
    return NextResponse.json({ error: '请先填写实际完成日期，再保存已完成或归档任务' }, { status: 400 });
  }
  if (submittedActivityTask && (body.status !== undefined || body.progress !== undefined || body.canvas_data !== undefined)) {
    const activityStatus = completed
      ? '已完成'
      : finalStatusForCompletion === 'paused'
        ? '已暂停'
        : finalStatusForCompletion === 'active' || finalProgressForCompletion > 0
          ? '进行中'
          : '未进行';
    updateData.canvas_data = {
      ...submittedCanvas,
      actualCompletionDates: dates,
      activityTask: {
        ...submittedActivityTask,
        status: activityStatus,
        progress: completed ? 100 : finalProgressForCompletion,
        actualCompletionDates: dates,
      },
    };
  } else if (completed) {
    updateData.canvas_data = { ...submittedCanvas, actualCompletionDates: dates };
  }
  
  // 优先级
  if (body.priority !== undefined) updateData.priority = body.priority;
  
  // AI 优先级参考维度（技能）
  if (body.skill_id !== undefined) updateData.skill_id = body.skill_id;
  
  // 备注
  if (body.notes !== undefined) updateData.notes = body.notes;
  
    let { error: updateError } = await serviceClient.from('workflows').update(updateData).eq('id', id);

    if (updateError && missingParticipantColumns(updateError.message)) {
      delete updateData.executor_ids;
      delete updateData.collaborator_ids;
      ({ error: updateError } = await serviceClient.from('workflows').update(updateData).eq('id', id));
    }

    if (updateError) {
      const detail = /estimated_time/i.test(updateError.message) && /integer|numeric|整数/i.test(updateError.message)
        ? '数据库的预估时间字段精度不足，请执行迁移 202609050002_workflows_estimated_time_precision.sql'
        : updateError.message;
      return NextResponse.json({ error: `更新失败：${detail}` }, { status: 500 });
    }

    const finalStatus = String(updateData.status ?? currentWorkflow.status ?? '');
    const finalProgress = Number(updateData.progress ?? currentWorkflow.progress ?? 0);
    if (finalStatus === 'completed' || finalStatus === 'archived' || finalProgress >= 100) {
      const { error: selectedTaskError } = await serviceClient
        .from('ai_selected_tasks')
        .delete()
        .eq('task_id', id);

      // 主任务已经成功更新时，不因个人 AI 已选记录的辅助清理失败而向前端返回“保存失败”。
      // GET /api/ai-suggestions/save 会再次清理已完成残留，避免界面误以为状态没有生效。
      if (selectedTaskError && !missingAiSelectedTasksTable(selectedTaskError.message)) {
        console.error('任务已更新，但清理个人 AI 简报失败:', selectedTaskError);
      }
    }

    return NextResponse.json({ message: '更新成功' });
  } catch (error: unknown) {
    console.error('更新任务异常:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : '更新任务失败' }, { status: 500 });
  }
}

// DELETE /api/workflows/[id] - 删除任务
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const token = req.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

    const { id } = await params;
    const serviceClient = getSupabaseClient();
    const researchIdeas = isResearchIdeasRequest(req.nextUrl.searchParams);
    if (researchIdeas && !(await getAccountPermissions(serviceClient, user.id)).has('workflow:access')) {
      return NextResponse.json({ error: '当前账号无权访问研发思路' }, { status: 403 });
    }

    const { data: existingWorkflow, error: existingError } = await serviceClient
      .from('workflows')
      .select('id, category')
      .eq('id', id)
      .maybeSingle();

    if (existingError) {
      return NextResponse.json({ error: `读取任务失败：${existingError.message}` }, { status: 500 });
    }
    if (!existingWorkflow || !matchesWorkspace(existingWorkflow.category, researchIdeas)) {
      return NextResponse.json({ error: '任务不存在或已经被删除' }, { status: 404 });
    }

    // 个人 AI 建议可能仍引用此任务；先清理引用，避免外键约束阻止删除。
    const { error: selectedTaskError } = await serviceClient
      .from('ai_selected_tasks')
      .delete()
      .eq('task_id', id);

    // 部分旧数据库尚未创建 ai_selected_tasks，此时不阻止正常删除。
    if (selectedTaskError && !missingAiSelectedTasksTable(selectedTaskError.message)) {
      return NextResponse.json({ error: `清理个人 AI 建议失败：${selectedTaskError.message}` }, { status: 500 });
    }

    const { data: deletedRows, error: deleteError } = await serviceClient
      .from('workflows')
      .delete()
      .eq('id', id)
      .select('id');

    if (deleteError) {
      console.error('删除任务失败:', deleteError);
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    if (!deletedRows || deletedRows.length === 0) {
      return NextResponse.json({
        error: '数据库没有删除任何记录，请检查 COZE_SUPABASE_SERVICE_ROLE_KEY 是否填写了 Secret key',
      }, { status: 403 });
    }

    return NextResponse.json({ message: '删除成功', deletedId: id });
  } catch (error: unknown) {
    console.error('删除任务异常:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : '删除失败' }, { status: 500 });
  }
}
