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
  const storedExecutors = stored.filter(item => item?.role === 'executor').map(item => String(item.id));
  const storedCollaborators = stored.filter(item => item?.role !== 'executor').map(item => String(item.id));
  const executorIds = uniqueIds([
    ...(Array.isArray(workflow.executor_ids) ? workflow.executor_ids : []),
    workflow.executor_id,
    ...storedExecutors,
  ].filter(Boolean));
  const collaboratorIds = uniqueIds([
    ...(Array.isArray(workflow.collaborator_ids) ? workflow.collaborator_ids : []),
    ...storedCollaborators,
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

// GET /api/workflows - 获取工作流/任务列表
export async function GET(req: NextRequest) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || '';
  const search = searchParams.get('search') || '';
  const project = searchParams.get('project') || '';
  const executor_id = searchParams.get('executor_id') || '';
  const priority = searchParams.get('priority') || '';
  const includeActivity = searchParams.get('includeActivity') === '1';
  const page = parseInt(searchParams.get('page') || '1');
  const pageSize = parseInt(searchParams.get('pageSize') || '20');

  const serviceClient = getSupabaseClient();
  const researchIdeas = isResearchIdeasRequest(req.nextUrl.searchParams);
  if (researchIdeas && !(await getAccountPermissions(serviceClient, user.id)).has('workflow:access')) {
    return NextResponse.json({ error: '当前账号无权访问研发思路' }, { status: 403 });
  }

  let query = serviceClient
    .from('workflows')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (status) query = query.eq('status', status);
  const researchCategories = [researchIdeasCategory, researchScheduleCategory].join(',');
  if (researchIdeas) {
    query = query.eq('category', researchIdeasCategory);
  } else if (includeActivity) {
    query = query.or(`category.is.null,category.not.in.(${researchCategories})`);
  } else {
    query = query.or(`category.is.null,category.not.in.(activity,activity_workspace,daily_activity,daily_workspace,${researchCategories}),and(category.eq.daily_activity,canvas_data->activityTask->>fixedFlowId.not.is.null)`);
  }
  if (project) query = query.eq('project', project);
  // 旧表没有 executor_ids 数组列；主执行人使用 executor_id 查询。
  if (executor_id) query = query.eq('executor_id', executor_id);
  if (priority) query = query.eq('priority', priority);
  if (search) {
    query = query.or(`name.ilike.%${search}%,brand.ilike.%${search}%,department.ilike.%${search}%`);
  }

  // 人员资料与任务列表互不依赖，并行读取可避免列表请求串行等待两次数据库往返。
  const [profilesResult, workflowResult] = await Promise.all([
    serviceClient.from('profiles').select('id, username, display_name'),
    query,
  ]);
  const { data: allProfiles } = profilesResult;
  const profileMap = new Map((allProfiles || []).map(p => [p.id, p]));
  const { data, error, count } = workflowResult;
  if (error) throw new Error(`查询失败: ${error.message}`);

  // GET 必须保持只读。即使人员资料暂时无法返回，也不能在读取列表时
  // 清空任务中原有的执行人或协作人关联。
  const workflows = (data || []).map(w => {
    const rawParticipants = participantIds(w);
    const executorIds = rawParticipants.executorIds;
    const collaboratorIds = rawParticipants.collaboratorIds;

    return {
      ...w,
      executor_id: executorIds[0] || null,
      assigner: w.assigner_id ? profileMap.get(w.assigner_id) : null,
      executor: executorIds.length > 0 ? profileMap.get(executorIds[0]) : null,
      executors: executorIds.map(id => profileMap.get(id)).filter(Boolean),
      executor_ids: executorIds,
      collaborator_ids: collaboratorIds,
      collaborators: collaboratorIds.map(id => ({
        id,
        name: profileMap.get(id)?.display_name || profileMap.get(id)?.username || id,
      })),
    };
  });

  return NextResponse.json({ workflows, total: count || 0, page, pageSize });
}

// POST /api/workflows - 创建任务
export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '登录已失效，请重新登录' }, { status: 401 });

    const body = await req.json();
    const serviceClient = getSupabaseClient();
    const researchIdeas = isResearchIdeasRequest(req.nextUrl.searchParams);
    if (researchIdeas && !(await getAccountPermissions(serviceClient, user.id)).has('workflow:access')) {
      return NextResponse.json({ error: '当前账号无权访问研发思路' }, { status: 403 });
    }
    const rawEstimatedTime = body.estimated_time;
    const parsedEstimatedTime = rawEstimatedTime === '' || rawEstimatedTime == null
      ? null
      : Number(rawEstimatedTime);
    if (parsedEstimatedTime != null && (!Number.isFinite(parsedEstimatedTime) || parsedEstimatedTime <= 0 || Math.round(parsedEstimatedTime * 1000) <= 0)) {
      return NextResponse.json({ error: '请输入大于 0 的分钟数，或选择时长不确定' }, { status: 400 });
    }
    const estimatedTime = parsedEstimatedTime == null
      ? null
      : Math.round(parsedEstimatedTime * 1000) / 1000;
    const executorIds = uniqueIds(body.executor_ids?.length ? body.executor_ids : [body.executor_id || user.id]);
    const collaboratorIds = uniqueIds(body.collaborator_ids || []);
    const finalProgress = Number(body.progress) || 0;
    const finalStatus = body.status || (finalProgress >= 100 ? 'completed' : 'active');
    const requestedCanvas = body.canvas_data && typeof body.canvas_data === 'object' ? body.canvas_data : {};
    const requestedCompletionDates = completionDates(requestedCanvas.actualCompletionDates);
    if ((finalStatus === 'completed' || finalStatus === 'archived' || finalProgress >= 100) && !requestedCompletionDates.length) {
      return NextResponse.json({ error: '请先填写实际完成日期，再保存已完成任务' }, { status: 400 });
    }
    const canvasData = requestedCanvas;

    const basePayload = {
      ...(researchIdeas ? { category: researchIdeasCategory } : {}),
      name: body.name || '未命名任务',
      description: body.description || null,
      project: body.project || null,
      brand: body.brand || null,
      platform: body.platform || null,
      department: body.department || null,
      assigner_id: body.assigner_id || user.id,
      executor_id: executorIds[0] || user.id,
      // 新表以 executor_ids / collaborator_ids 为准。这里无需为了显示名称再阻塞一次创建请求；
      // 名称会在列表读取时统一关联，旧表兼容分支才按需查询人员资料。
      collaborators: storedParticipants(executorIds, collaboratorIds, new Map()),
      start_date: body.start_date || new Date().toISOString(),
      end_date: body.end_date || null,
      estimated_time: estimatedTime,
      progress: finalStatus === 'completed' ? 100 : finalProgress,
      priority: body.priority || 'low',
      skill_id: body.skill_id || null,
      registration_date_weight_id: body.registration_date_weight_id || null,
      notes: body.notes || null,
      status: finalStatus,
      canvas_data: canvasData,
      created_by: user.id,
    };

    let result = await serviceClient
      .from('workflows')
      .insert({ ...basePayload, executor_ids: executorIds, collaborator_ids: collaboratorIds })
      .select()
      .single();

    // 兼容当前 NAS 的旧数据库结构：旧表只有 executor_id 和 collaborators。
    if (result.error && missingParticipantColumns(result.error.message)) {
      const participantIdList = uniqueIds([...executorIds, ...collaboratorIds]);
      let profiles: Profile[] = [];
      if (participantIdList.length) {
        const profileResult = await serviceClient
          .from('profiles')
          .select('id, username, display_name')
          .in('id', participantIdList);
        profiles = (profileResult.data || []) as Profile[];
      }
      const profileMap = new Map(profiles.map(profile => [String(profile.id), profile]));
      result = await serviceClient
        .from('workflows')
        .insert({ ...basePayload, collaborators: storedParticipants(executorIds, collaboratorIds, profileMap) })
        .select()
        .single();
    }

    if (result.error) {
      const detail = /estimated_time/i.test(result.error.message) && /integer|numeric|整数/i.test(result.error.message)
        ? '数据库的预估时间字段精度不足，请执行迁移 202609050002_workflows_estimated_time_precision.sql'
        : result.error.message;
      return NextResponse.json({ error: `创建失败：${detail}` }, { status: 500 });
    }

    return NextResponse.json({ workflow: result.data });
  } catch (error: unknown) {
    console.error('创建任务异常:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : '创建任务失败' }, { status: 500 });
  }
}
