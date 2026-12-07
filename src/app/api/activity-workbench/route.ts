import { NextRequest, NextResponse } from 'next/server';
import { getAccountPermissions } from '@/storage/database/account-access';
import { researchScheduleCategory } from '@/lib/product-development';
import initialStateJson from '@/data/activity-workbench-initial.json';
import { getSupabaseClient } from '@/storage/database/supabase-client';

type ActivityTask = {
  id: string;
  department?: string;
  orgDepartment?: string;
  platform?: string;
  title?: string;
  owner?: string;
  owners?: string[];
  status?: string;
  start?: string;
  end?: string;
  progress?: number;
  priority?: string;
  notes?: string;
  workContent?: string;
  estimatedHours?: number | null;
  subItem?: string;
  sortOrder?: number;
  dependencies?: Array<{ taskId: string; relation: string; gap: number }>;
  [key: string]: unknown;
};

type ActivityState = {
  activity: Record<string, unknown> & { name?: string; start?: string; end?: string };
  tasks: ActivityTask[];
  productSchedules: Array<Record<string, unknown>>;
  deletedProjects?: string[];
  categoryStarts?: Record<string, string>;
  projects?: Array<{ name: string; prefix?: string; color?: string; tint?: string }>;
  categories?: Record<string, string[]>;
  projectSequences?: Record<string, number>;
  hiddenProjects?: string[];
  templateProjects?: string[];
  templateProjectsInitialized?: boolean;
  fixedFlowTemplates?: Array<Record<string, unknown>>;
  fixedFlows?: Array<Record<string, unknown>>;
  fixedFlowTemplatesInitialized?: boolean;
  fixedFlowSourceVersions?: Record<string, string>;
  taskSourceVersions?: Record<string, string>;
};

class TaskConflictError extends Error {
  status = 409;
}

type TaskSaveOptions = {
  patchMode?: boolean;
  changedTaskIds?: Set<string>;
  deletedTaskIds?: Set<string>;
  saveWorkspace?: boolean;
};

type WorkflowRow = {
  id: string;
  name?: string;
  description?: string;
  category?: string;
  project?: string;
  brand?: string;
  platform?: string;
  department?: string;
  assigner_id?: string;
  start_date?: string;
  end_date?: string;
  estimated_time?: number;
  progress?: number;
  priority?: string;
  status?: string;
  notes?: string;
  updated_at?: string;
  created_by?: string;
  executor_id?: string | null;
  executor_ids?: unknown;
  collaborator_ids?: unknown;
  collaborators?: unknown;
  canvas_data?: { activityTask?: ActivityTask; activityWorkspace?: Omit<ActivityState, 'tasks'> } | null;
};

const ACTIVITY_CATEGORY = 'activity';
const WORKSPACE_CATEGORY = 'activity_workspace';
const DAILY_CATEGORY = 'daily_activity';
const FIXED_FLOW_CATEGORY = 'fixed_flow_task';
const DAILY_WORKSPACE_CATEGORY = 'daily_workspace';
const DAILY_ACTIVITY_TEMPLATE_PROJECTS = ['潮玩扑克', '潮玩扑克-单品格式', '潮玩扑克-活动格式'];
const initialState = initialStateJson as unknown as ActivityState;

type WorkspaceKind = 'activity' | 'daily';

function workspaceKind(request: NextRequest): WorkspaceKind {
  return request.nextUrl.searchParams.get('workspace') === 'daily' ? 'daily' : 'activity';
}

function workspaceCategories(kind: WorkspaceKind) {
  return kind === 'daily'
    ? { task: DAILY_CATEGORY, workspace: DAILY_WORKSPACE_CATEGORY }
    : { task: ACTIVITY_CATEGORY, workspace: WORKSPACE_CATEGORY };
}

function taskCategories(kind: WorkspaceKind) {
  return kind === 'daily' ? [DAILY_CATEGORY, FIXED_FLOW_CATEGORY] : [ACTIVITY_CATEGORY];
}

function createDailyInitialState(productSchedules: ActivityState['productSchedules']): ActivityState {
  const today = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const seeded = structuredClone(initialState);
  return {
    ...seeded,
    activity: {
      ...seeded.activity,
      name: '日常专属',
      overview: '',
      start: today,
      end: today,
      milestones: [],
      platformSchedules: [],
    },
    tasks: [],
    productSchedules: structuredClone(productSchedules),
    deletedProjects: [],
    categoryStarts: {},
    projects: [],
    categories: {},
    projectSequences: {},
    hiddenProjects: [],
    templateProjects: [],
    templateProjectsInitialized: true,
    fixedFlowTemplates: [],
    fixedFlows: [],
    fixedFlowTemplatesInitialized: false,
  };
}

function normalizeName(value: unknown) {
  return String(value ?? '').trim().toLocaleLowerCase('zh-CN');
}

function ownerNames(task: ActivityTask) {
  const source = Array.isArray(task.owners)
    ? task.owners
    : String(task.owner || '').split(/[、,，;；|/]+/);
  return [...new Set(source.map(item => String(item || '').trim()).filter(item => item && item !== '待分配'))];
}

function workflowExecutorIds(row?: WorkflowRow) {
  return [...new Set([
    ...(Array.isArray(row?.executor_ids) ? row.executor_ids.map(String) : []),
    String(row?.executor_id || '').trim(),
    ...(Array.isArray(row?.collaborators) ? row.collaborators.filter(item => item?.role === 'executor').map(item => String(item.id)) : []),
  ].filter(Boolean))];
}

function dateTime(value: unknown) {
  const text = String(value ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00+08:00` : null;
}

function shanghaiDateKey(value: unknown) {
  const date = new Date(String(value || ''));
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function taskCompletionDates(task: ActivityTask) {
  return [...new Set((Array.isArray(task.actualCompletionDates) ? task.actualCompletionDates : [])
    .map(String).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
}

function workflowCompletionDates(row: WorkflowRow, task: ActivityTask) {
  const canvas = row.canvas_data as (WorkflowRow['canvas_data'] & { actualCompletionDates?: unknown }) | null;
  return [...new Set([
    ...(Array.isArray(canvas?.actualCompletionDates) ? canvas.actualCompletionDates : []),
    ...taskCompletionDates(task),
  ].map(String).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
}

function platformCompletionError(state: ActivityState, previousState: ActivityState | null = null) {
  const activity = state.activity as any;
  const schedules = Array.isArray(activity?.platformSchedules) ? activity.platformSchedules : [];
  const previousActivity = previousState?.activity as any;
  const completed = (value: any) => value?.status === '已完成' || value?.status === 'completed' || Number(value?.progress) >= 100;
  const newlyRequiresDate = (value: any, previous: any) => completed(value)
    && !taskCompletionDates(value).length
    && (!completed(previous) || taskCompletionDates(previous).length > 0);
  for (const schedule of schedules) {
    const matrix = activity?.storeExecution?.matrices?.[schedule.id];
    const previousMatrix = previousActivity?.storeExecution?.matrices?.[schedule.id];
    const dimensions = Array.isArray(matrix?.dimensions) ? matrix.dimensions : [];
    for (const row of Array.isArray(matrix?.rows) ? matrix.rows : []) {
      const previousRow = (Array.isArray(previousMatrix?.rows) ? previousMatrix.rows : [])
        .find((item: any) => String(item?.id || '') === String(row?.id || ''));
      for (const dimension of dimensions) {
        const cell = row?.cells?.[dimension.id];
        const previousCell = previousRow?.cells?.[dimension.id];
        if (newlyRequiresDate(cell, previousCell)) return `店铺任务「${String(row.shop || '未选择店铺')} · ${String(dimension.name || '未命名工作')}」请先填写实际完成日期`;
      }
    }
  }
  return '';
}

function workflowStatus(value: unknown) {
  if (value === '已完成') return 'completed';
  if (value === '进行中') return 'active';
  if (value === '已暂停') return 'paused';
  return 'draft';
}

function workflowPriority(value: unknown) {
  if (value === '高') return 'high';
  if (value === '中') return 'medium';
  return 'low';
}

function validateState(value: unknown): ActivityState | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<ActivityState>;
  if (!candidate.activity || !Array.isArray(candidate.tasks) || !Array.isArray(candidate.productSchedules)) return null;
  if (candidate.tasks.length > 5000) return null;
  const tasks = candidate.tasks.filter(task => task && typeof task === 'object' && String(task.id || '').trim());
  const projects = Array.isArray(candidate.projects)
    ? candidate.projects.flatMap(project => {
        if (!project || typeof project !== 'object') return [];
        const record = project as Record<string, unknown>;
        const name = String(record.name || '').trim();
        if (!name) return [];
        return [{
          name,
          prefix: String(record.prefix || '').trim() || undefined,
          color: String(record.color || '').trim() || undefined,
          tint: String(record.tint || '').trim() || undefined,
        }];
      })
    : [];
  const categories = candidate.categories && typeof candidate.categories === 'object' && !Array.isArray(candidate.categories)
    ? Object.fromEntries(Object.entries(candidate.categories).map(([project, items]) => [
        String(project || '').trim(),
        Array.isArray(items) ? [...new Set(items.map(item => String(item || '').trim()).filter(Boolean))] : [],
      ]).filter(([project]) => Boolean(project)))
    : {};
  const projectSequences = candidate.projectSequences && typeof candidate.projectSequences === 'object' && !Array.isArray(candidate.projectSequences)
    ? Object.fromEntries(Object.entries(candidate.projectSequences).flatMap(([project, sequence]) => {
        const name = String(project || '').trim();
        const value = Math.floor(Number(sequence));
        return name && Number.isInteger(value) && value > 0 ? [[name, value]] : [];
      }))
    : {};
  const candidateProjectNames = [...new Set([
    ...projects.map(project => project.name),
    ...tasks.map(task => String(task.department || '').trim()),
  ].filter(Boolean))];
  const templateProjectsInitialized = candidate.templateProjectsInitialized === true;
  const templateProjects = templateProjectsInitialized && Array.isArray(candidate.templateProjects)
    ? [...new Set(candidate.templateProjects.map(item => String(item || '').trim()).filter(Boolean))]
    : candidateProjectNames.filter(name => name.endsWith('格式'));
  return {
    activity: candidate.activity,
    tasks,
    productSchedules: candidate.productSchedules,
    deletedProjects: Array.isArray(candidate.deletedProjects)
      ? [...new Set(candidate.deletedProjects.map(item => String(item || '').trim()).filter(Boolean))]
      : [],
    categoryStarts: candidate.categoryStarts && typeof candidate.categoryStarts === 'object'
      ? Object.fromEntries(
          Object.entries(candidate.categoryStarts).filter(
            ([key, date]) => Boolean(String(key || '').trim()) && /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')),
          ),
        )
      : {},
    projects,
    categories,
    projectSequences,
    hiddenProjects: Array.isArray(candidate.hiddenProjects)
      ? [...new Set(candidate.hiddenProjects.map(item => String(item || '').trim()).filter(Boolean))]
      : [],
    templateProjects,
    templateProjectsInitialized,
    fixedFlowTemplates: Array.isArray(candidate.fixedFlowTemplates)
      ? candidate.fixedFlowTemplates.filter(item => item && typeof item === 'object').slice(0, 200)
      : [],
    fixedFlows: Array.isArray(candidate.fixedFlows)
      ? candidate.fixedFlows.filter(item => item && typeof item === 'object').slice(0, 1000)
      : [],
    fixedFlowTemplatesInitialized: candidate.fixedFlowTemplatesInitialized === true,
    fixedFlowSourceVersions: candidate.fixedFlowSourceVersions && typeof candidate.fixedFlowSourceVersions === 'object'
      ? candidate.fixedFlowSourceVersions : {},
    taskSourceVersions: candidate.taskSourceVersions && typeof candidate.taskSourceVersions === 'object'
      ? Object.fromEntries(Object.entries(candidate.taskSourceVersions)
          .map(([id, version]) => [String(id || '').trim(), String(version || '')])
          .filter(([id]) => Boolean(id)))
      : {},
  };
}

function containsReplacementQuestionMarks(value: unknown): boolean {
  if (typeof value === 'string') return /\?{2,}/.test(value);
  if (Array.isArray(value)) return value.some(containsReplacementQuestionMarks);
  if (value && typeof value === 'object') {
    return Object.entries(value).some(
      ([key, item]) => /\?{2,}/.test(key) || containsReplacementQuestionMarks(item),
    );
  }
  return false;
}

function canonicalJson(value: unknown): string {
  const normalize = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.entries(item as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, normalize(nested)]));
    }
    return item;
  };
  return JSON.stringify(normalize(value));
}

function taskPersistenceSnapshot(task: ActivityTask) {
  const progress = Math.max(0, Math.min(100, Number(task.progress) || 0));
  const estimated = task.estimatedDurationUnknown === true || task.estimatedHours == null || Number(task.estimatedHours) <= 0
    ? null
    : Math.round(Number(task.estimatedHours) * 1000) / 1000;
  return {
    id: String(task.id || ''),
    title: String(task.title || task.workContent || task.id || ''),
    workContent: String(task.workContent || ''),
    department: String(task.department || ''),
    subItem: String(task.subItem || ''),
    platform: String(task.platform || ''),
    orgDepartment: String(task.orgDepartment || '其他'),
    owners: ownerNames(task).sort((left, right) => left.localeCompare(right, 'zh-CN')),
    start: String(task.start || ''),
    end: String(task.end || ''),
    estimatedHours: estimated,
    progress,
    status: progress >= 100 ? 'completed' : workflowStatus(task.status),
    priority: workflowPriority(task.priority),
    notes: String(task.notes || ''),
    sortOrder: Number(task.sortOrder) || 0,
    dependencies: Array.isArray(task.dependencies)
      ? task.dependencies.map(item => ({
          taskId: String(item.taskId || ''),
          relation: String(item.relation || 'FS'),
          gap: Number(item.gap) || 0,
        }))
      : [],
  };
}

async function authenticate(request: NextRequest) {
  const token = request.headers.get('x-session');
  if (!token) return { error: '请先登录' } as const;
  const client = getSupabaseClient(token);
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return { error: '登录已失效，请重新登录' } as const;
  return { user } as const;
}

function makeWorkspacePayload(state: ActivityState, userId: string, kind: WorkspaceKind, now: string) {
  const { workspace: workspaceCategory } = workspaceCategories(kind);
  const isDaily = kind === 'daily';
  return {
    name: isDaily ? '日常专属页面配置' : '活动专属页面配置',
    description: String(state.activity.overview || ''),
    status: 'archived',
    category: workspaceCategory,
    project: String(state.activity.name || (isDaily ? '日常专属' : '活动')),
    assigner_id: userId,
    executor_id: null,
    collaborators: [],
    start_date: dateTime(state.activity.start),
    end_date: dateTime(state.activity.end),
    progress: 0,
    priority: 'low',
    canvas_data: {
      activityWorkspace: {
        activity: state.activity,
        productSchedules: state.productSchedules,
        deletedProjects: state.deletedProjects || [],
        categoryStarts: state.categoryStarts || {},
        projects: state.projects || [],
        categories: state.categories || {},
        projectSequences: state.projectSequences || {},
        hiddenProjects: state.hiddenProjects || [],
        templateProjects: state.templateProjects || [],
        templateProjectsInitialized: state.templateProjectsInitialized === true,
        fixedFlowTemplates: state.fixedFlowTemplates || [],
        fixedFlows: state.fixedFlows || [],
        fixedFlowTemplatesInitialized: state.fixedFlowTemplatesInitialized === true,
      },
    },
    created_by: userId,
    updated_at: now,
  };
}

function preserveStoredExecution(
  workspacePayload: ReturnType<typeof makeWorkspacePayload>,
  existingWorkspace?: Partial<Omit<ActivityState, 'tasks'>>,
) {
  const existingActivity = existingWorkspace?.activity;
  if (!existingActivity || !Object.prototype.hasOwnProperty.call(existingActivity, 'storeExecution')) return;
  workspacePayload.canvas_data.activityWorkspace.activity = {
    ...workspacePayload.canvas_data.activityWorkspace.activity,
    storeExecution: structuredClone(existingActivity.storeExecution),
  };
}

function preserveStoredProductSchedules(
  workspacePayload: ReturnType<typeof makeWorkspacePayload>,
  existingWorkspace?: Partial<Omit<ActivityState, 'tasks'>>,
) {
  if (!Array.isArray(existingWorkspace?.productSchedules)) return;
  workspacePayload.canvas_data.activityWorkspace.productSchedules = structuredClone(existingWorkspace.productSchedules);
}

async function loadSharedProductSchedules(): Promise<ActivityState['productSchedules']> {
  const serviceClient = getSupabaseClient();
  const { data, error } = await serviceClient
    .from('workflows')
    .select('canvas_data')
    .eq('category', WORKSPACE_CATEGORY)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`读取共享产品排期失败：${error.message}`);
  const workspace = ((data || []) as WorkflowRow[])[0]?.canvas_data?.activityWorkspace;
  return Array.isArray(workspace?.productSchedules) ? workspace.productSchedules : [];
}

async function saveSharedProductSchedules(productSchedules: ActivityState['productSchedules'], userId: string) {
  const serviceClient = getSupabaseClient();
  const now = new Date().toISOString();
  const { data, error } = await serviceClient
    .from('workflows')
    .select('id, canvas_data')
    .eq('category', WORKSPACE_CATEGORY)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`读取共享产品排期失败：${error.message}`);

  const current = ((data || []) as WorkflowRow[])[0];
  if (!current) {
    const seeded = structuredClone(initialState);
    seeded.productSchedules = structuredClone(productSchedules);
    const { error: insertError } = await serviceClient.from('workflows').insert(makeWorkspacePayload(seeded, userId, 'activity', now));
    if (insertError) throw new Error(`建立共享产品排期失败：${insertError.message}`);
    return;
  }

  const canvasData = current.canvas_data || {};
  const activityWorkspace = canvasData.activityWorkspace || ({} as Omit<ActivityState, 'tasks'>);
  const { error: updateError } = await serviceClient
    .from('workflows')
    .update({
      canvas_data: {
        ...canvasData,
        activityWorkspace: { ...activityWorkspace, productSchedules: structuredClone(productSchedules) },
      },
      updated_at: now,
    })
    .eq('id', current.id);
  if (updateError) throw new Error(`保存共享产品排期失败：${updateError.message}`);
}

const WORKBENCH_TASK_PAGE_SIZE = 1000;
const WORKBENCH_TASK_COLUMNS = 'id, name, description, project, brand, platform, department, assigner_id, start_date, end_date, estimated_time, progress, priority, status, notes, updated_at, executor_id, executor_ids, collaborators, canvas_data';
const WORKBENCH_SAVE_COLUMNS = 'id, updated_at, created_by, assigner_id, executor_id, executor_ids, collaborators, collaborator_ids, canvas_data';

async function loadTaskRows(service: ReturnType<typeof getSupabaseClient>, kind: WorkspaceKind, columns: string, errorMessage: string) {
  const groups = await Promise.all(taskCategories(kind).map(async category => {
    const rows: WorkflowRow[] = [];
    let afterId: string | undefined;
    while (true) {
      let query = service.from('workflows').select(columns).eq('category', category).order('id').limit(WORKBENCH_TASK_PAGE_SIZE);
      if (afterId) query = query.gt('id', afterId);
      const { data, error } = await query;
      if (error) throw new Error(`${errorMessage}：${error.message}`);
      const page = (data || []) as unknown as WorkflowRow[];
      for (const row of page) rows.push(row);
      if (page.length < WORKBENCH_TASK_PAGE_SIZE) return rows;
      afterId = page[page.length - 1].id;
    }
  }));
  return groups.flat();
}

async function loadStoredState(kind: WorkspaceKind, fixedView = false): Promise<ActivityState | null> {
  const serviceClient = getSupabaseClient();
  const categoriesForKind = workspaceCategories(kind);
  const [rows, { data: workspaceRows, error: workspaceError }, { data: profiles, error: profilesError }] = await Promise.all([
    loadTaskRows(serviceClient, kind, WORKBENCH_TASK_COLUMNS, '读取活动任务失败'),
    serviceClient.from('workflows').select('id, canvas_data').eq('category', categoriesForKind.workspace).order('updated_at', { ascending: false }).limit(1),
    serviceClient.from('profiles').select('id, username, display_name'),
  ]);
  if (workspaceError) throw new Error(`读取活动资料失败：${workspaceError.message}`);
  if (profilesError) throw new Error(`读取人员失败：${profilesError.message}`);

  const profileNameById = new Map<string, string>();
  for (const profile of profiles || []) {
    const name = String(profile.display_name || profile.username || '').trim();
    if (name) profileNameById.set(String(profile.id), name);
  }
  const workspace = ((workspaceRows || []) as WorkflowRow[])[0]?.canvas_data?.activityWorkspace;
  const deletedProjects = new Set(
    Array.isArray(workspace?.deletedProjects)
      ? workspace.deletedProjects.map(item => String(item || '').trim()).filter(Boolean)
      : [],
  );
  const tasks = rows
    .map((row): ActivityTask | null => {
      const task = row.canvas_data?.activityTask;
      if (!task?.id) return null;
      const date = (value?: string) => value ? new Date(new Date(value).getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10) : '';
      // 固定任务归工作登记/固定流程管理；旧日常画布不能持有可写副本。
      if (kind === 'daily' && !fixedView && task.fixedFlowId) return null;
      if (task.fixedFlowId) {
        const owners = workflowExecutorIds(row).map(id => profileNameById.get(id) || '').filter(Boolean);
        const storedCompletionDates = workflowCompletionDates(row, task);
        const completed = row.status === 'completed' || row.status === 'archived' || Number(row.progress) >= 100;
        return {
          ...task, workflowId: row.id, workflowUpdatedAt: row.updated_at,
          title: row.name || task.title, workContent: row.description || '',
          department: row.project || '', subItem: row.brand || '', platform: row.platform || '',
          orgDepartment: row.department || '', owners, owner: owners.join('、') || '待分配',
          start: date(row.start_date), end: date(row.end_date),
          fixedFlowEndPending: !row.end_date,
          estimatedHours: row.estimated_time == null || Number(row.estimated_time) <= 0 ? null : Number(row.estimated_time),
          estimatedDurationUnknown: row.estimated_time == null || Number(row.estimated_time) <= 0,
          progress: Number(row.progress) || 0,
          status: row.status === 'completed' || Number(row.progress) >= 100 ? '已完成' : row.status === 'paused' ? '已暂停' : Number(row.progress) > 0 ? '进行中' : '未开始',
          priority: row.priority === 'high' ? '高' : row.priority === 'medium' ? '中' : '低',
          notes: row.notes || '', fixedFlowDelegator: profileNameById.get(String(row.assigner_id || '')) || '',
          actualCompletionDates: storedCompletionDates.length
            ? storedCompletionDates
            : completed ? [shanghaiDateKey(row.updated_at)].filter(Boolean) : [],
        };
      }
      const owners = [...new Set([
        ...ownerNames(task),
        ...workflowExecutorIds(row).map(id => profileNameById.get(id) || '').filter(Boolean),
      ])];
      const storedCompletionDates = workflowCompletionDates(row, task);
      const rowProgress = Number(row.progress) || 0;
      const completed = row.status === 'completed' || row.status === 'archived' || rowProgress >= 100;
      const status = completed
        ? '已完成'
        : row.status === 'paused'
          ? '已暂停'
          : row.status === 'active' || rowProgress > 0
            ? '进行中'
            : '未进行';
      return {
        ...task,
        workflowId: row.id,
        workflowUpdatedAt: row.updated_at,
        title: row.name || task.title,
        workContent: row.description ?? task.workContent ?? '',
        department: row.project ?? task.department ?? '',
        subItem: row.brand ?? task.subItem ?? '',
        platform: row.platform ?? task.platform ?? '',
        orgDepartment: row.department ?? task.orgDepartment ?? '',
        owners,
        owner: owners.join('、') || '待分配',
        start: date(row.start_date) || task.start,
        end: date(row.end_date) || task.end,
        estimatedHours: row.estimated_time == null || Number(row.estimated_time) <= 0 ? null : Number(row.estimated_time),
        estimatedDurationUnknown: row.estimated_time == null || Number(row.estimated_time) <= 0,
        progress: completed ? 100 : rowProgress,
        status,
        priority: row.priority === 'high' ? '高' : row.priority === 'medium' ? '中' : '低',
        notes: row.notes ?? task.notes ?? '',
        actualCompletionDates: storedCompletionDates.length
          ? storedCompletionDates
          : completed ? [shanghaiDateKey(row.updated_at)].filter(Boolean) : [],
      };
    })
    .filter((task): task is ActivityTask => task !== null && ((fixedView && Boolean(task.fixedFlowId)) || !deletedProjects.has(String(task.department || '').trim())))
    .sort((a, b) =>
      (Number(a.sortOrder) || 999999) - (Number(b.sortOrder) || 999999)
      || String(a.id || '').localeCompare(String(b.id || ''), 'zh-CN', { numeric: true })
    );
  if (!workspace || (kind === 'activity' && tasks.length === 0)) return null;
  const storedProjects = Array.isArray(workspace.projects) ? workspace.projects : [];
  const projectNames = [...new Set([
    ...storedProjects.map(project => String(project?.name || '').trim()),
    ...tasks.map(task => String(task.department || '').trim()),
  ].filter(name => name && !deletedProjects.has(name)))];
  const storedProjectByName = new Map(storedProjects.map(project => [String(project?.name || '').trim(), project]));
  const categories = workspace.categories && typeof workspace.categories === 'object' && !Array.isArray(workspace.categories)
    ? structuredClone(workspace.categories)
    : {};
  const taskCategoriesByProject = new Map<string, Set<string>>();
  for (const task of tasks) {
    if (!task.department) continue;
    let items = taskCategoriesByProject.get(task.department);
    if (!items) taskCategoriesByProject.set(task.department, items = new Set());
    items.add(String(task.subItem || '未分类'));
  }
  for (const project of projectNames) {
    const existing = Array.isArray(categories[project]) ? categories[project] : [];
    categories[project] = [...new Set([...existing, ...(taskCategoriesByProject.get(project) || [])].filter(Boolean))];
  }
  const templateProjectsInitialized = workspace.templateProjectsInitialized === true;
  const templateProjects = templateProjectsInitialized && Array.isArray(workspace.templateProjects)
    ? [...new Set(workspace.templateProjects.map(item => String(item || '').trim()).filter(Boolean))]
    : projectNames.filter(name => name.endsWith('格式'));
  return {
    activity: workspace.activity || {},
    productSchedules: kind === 'daily'
      ? await loadSharedProductSchedules()
      : (Array.isArray(workspace.productSchedules) ? workspace.productSchedules : []),
    deletedProjects: Array.isArray(workspace.deletedProjects) ? workspace.deletedProjects : [],
    categoryStarts: workspace.categoryStarts && typeof workspace.categoryStarts === 'object' ? workspace.categoryStarts : {},
    projects: projectNames.map(name => ({ name, ...(storedProjectByName.get(name) || {}) })),
    categories,
    projectSequences: workspace.projectSequences && typeof workspace.projectSequences === 'object' ? workspace.projectSequences : {},
    hiddenProjects: Array.isArray(workspace.hiddenProjects) ? workspace.hiddenProjects : [],
    templateProjects,
    templateProjectsInitialized,
    fixedFlowTemplates: Array.isArray(workspace.fixedFlowTemplates) ? workspace.fixedFlowTemplates : [],
    fixedFlows: (() => {
      const saved = Array.isArray(workspace.fixedFlows) ? workspace.fixedFlows : [];
      const flows = [...saved];
      const known = new Set(saved.map(flow => String(flow.id || '')));
      const ids = [...new Set(tasks.map(task => String(task.fixedFlowId || '')).filter(Boolean))];
      for (const id of ids) {
        if (known.has(id)) continue;
        const members = tasks.filter(task => task.fixedFlowId === id)
          .sort((a, b) => String(a.fixedFlowStep || '').localeCompare(String(b.fixedFlowStep || ''), 'zh-CN', { numeric: true }));
        const byId = new Map(members.map(task => [task.id, task]));
        const starts = members.map(task => task.start).filter(Boolean).sort();
        const ends = members.map(task => task.end).filter(Boolean).sort();
        flows.push({
          id, name: members[0]?.fixedFlowName || '固定流程',
          taskIds: members.map(task => task.id),
          steps: members.map(task => ({
            uid: String(task.fixedFlowStepUid || 'step-' + task.fixedFlowStep),
            key: String(task.fixedFlowStep || ''), title: task.title, branchParentUid: String(task.fixedFlowBranchParentUid || ''),
            dependsOn: (task.dependencies || []).map(dependency => String(byId.get(dependency.taskId)?.fixedFlowStep || '')).filter(Boolean),
          })),
          project: members[0]?.department || '', brand: members[0]?.subItem || '',
          platform: members[0]?.platform || '', delegator: members[0]?.fixedFlowDelegator || '',
          baseDate: starts[0] || '', start: starts[0] || '', end: ends.at(-1) || '',
          priority: members[0]?.priority || '低', batch: id,
        });
      }
      if (!fixedView) return flows;
      return flows.map(flow => {
        const members = tasks.filter(task => String(task.fixedFlowId || '') === String(flow.id));
        const uid = (task: ActivityTask) => String(task.fixedFlowStepUid || 'step-' + task.fixedFlowStep);
        const present = new Set(members.map(uid));
        const steps = (Array.isArray(flow.steps) ? flow.steps : []) as Array<Record<string, unknown>>;
        const byKey = new Map(steps.map(step => [String(step.key), step]));
        const missing = steps.some(step => !present.has(String(step.uid || 'step-' + step.key)));
        if (!missing) return { ...flow, taskIds: members.map(task => task.id) };
        const expand = (key: string, seen = new Set<string>()): string[] => {
          const step = byKey.get(key);
          if (!step || seen.has(key)) return [];
          if (present.has(String(step.uid || 'step-' + step.key))) return [key];
          return (Array.isArray(step.dependsOn) ? step.dependsOn : []).flatMap(parent => expand(String(parent), new Set([...seen, key])));
        };
        const remaining: Array<Record<string, unknown> & { dependsOn: string[] }> = steps.filter(step => present.has(String(step.uid || 'step-' + step.key))).map(step => ({
          ...step, dependsOn: [...new Set((Array.isArray(step.dependsOn) ? step.dependsOn : []).flatMap(key => expand(String(key))))],
          branchParentUid: present.has(String(step.branchParentUid || '')) ? step.branchParentUid : '',
        }));
        const taskByKey = new Map(members.map(task => [String(task.fixedFlowStep), task]));
        for (const task of members) {
          const step = remaining.find(item => String(item.uid || 'step-' + item.key) === uid(task));
          if (step) task.dependencies = step.dependsOn.map(key => ({ taskId: taskByKey.get(key)?.id || '', relation: 'FS', gap: 0 })).filter(item => item.taskId);
        }
        return { ...flow, taskIds: members.map(task => task.id), steps: remaining };
      });
    })(),
    fixedFlowTemplatesInitialized: workspace.fixedFlowTemplatesInitialized === true,
    fixedFlowSourceVersions: Object.fromEntries(rows
      .filter(row => row.canvas_data?.activityTask?.fixedFlowId)
      .map(row => [String(row.canvas_data?.activityTask?.id), String(row.updated_at || '')])),
    taskSourceVersions: Object.fromEntries(rows
      .filter(row => {
        const task = row.canvas_data?.activityTask;
        if (!task?.id) return false;
        return fixedView ? Boolean(task.fixedFlowId) : kind !== 'daily' || !task.fixedFlowId;
      })
      .map(row => [String(row.canvas_data?.activityTask?.id), String(row.updated_at || '')])),
    tasks,
  };
}

async function loadReferenceData(kind: WorkspaceKind) {
  const service = getSupabaseClient();
  const [brands, projects, departments, platforms, profiles, shopNames, activity] = await Promise.all([
    service.from('brands').select('name').order('created_at'),
    service.from('projects').select('name').order('created_at'),
    service.from('departments').select('name').order('created_at'),
    service.from('platforms').select('name').order('created_at'),
    service.from('profiles').select('username, display_name').eq('is_active', true).order('username'),
    service.from('shops').select('shop_name').is('brand', null).is('platform', null).is('owner', null).order('shop_name'),
    kind === 'daily' ? loadStoredState('activity').catch(error => {
      console.error('加载日常工作台活动模板失败:', error);
      return null;
    }) : null,
  ]);
  const names = (rows: { name?: string }[] | null) =>
    (rows || []).map(row => String(row.name || '').trim()).filter(Boolean);
  let shops = names(platforms.data);
  if (!shopNames.error) {
    const catalog = shopNames.data || [];
    shops = catalog.map(row => String(row.shop_name || '').trim()).filter(Boolean);
    if (!catalog.length) {
      // Keep the legacy catalog fallback without creating shop rows on page load.
      const existing = await service.from('shops').select('shop_name').not('brand', 'is', null).order('shop_name');
      shops = existing.error ? names(platforms.data) : [...new Set(
        (existing.data || []).map(row => String(row.shop_name || '').trim()).filter(Boolean),
      )];
    }
  }
  const tasks = (activity || initialState).tasks;
  return {
    brands: names(brands.data),
    projects: names(projects.data),
    departments: names(departments.data),
    platforms: names(platforms.data),
    users: (profiles.data || []).map(row => String(row.display_name || row.username || '').trim()).filter(Boolean),
    shops,
    activityProjectTemplates: kind === 'daily' ? DAILY_ACTIVITY_TEMPLATE_PROJECTS.map(name => ({
      name,
      tasks: tasks.filter(task => String(task.department || '').trim() === name),
    })).filter(template => template.tasks.length > 0) : [],
  };
}

async function saveState(state: ActivityState, userId: string, kind: WorkspaceKind, fixedOnly = false, options: TaskSaveOptions = {}) {
  const serviceClient = getSupabaseClient();
  const now = new Date().toISOString();
  const categoriesForKind = workspaceCategories(kind);
  const [{ data: profiles, error: profilesError }, existingRows, { data: workspaceRows, error: workspaceError }] = await Promise.all([
    serviceClient.from('profiles').select('id, username, display_name'),
    loadTaskRows(serviceClient, kind, WORKBENCH_SAVE_COLUMNS, '读取现有活动任务失败'),
    serviceClient.from('workflows').select('id, canvas_data').eq('category', categoriesForKind.workspace).order('updated_at', { ascending: false }).limit(1),
  ]);
  if (profilesError) throw new Error(`读取人员失败：${profilesError.message}`);
  if (workspaceError) throw new Error(`读取活动资料失败：${workspaceError.message}`);

  const profileByName = new Map<string, string>();
  for (const profile of profiles || []) {
    const id = String(profile.id);
    const displayName = normalizeName(profile.display_name);
    const username = normalizeName(profile.username);
    if (displayName) profileByName.set(displayName, id);
    if (username) profileByName.set(username, id);
  }

  const managedRows = existingRows.filter(row => {
    const task = row.canvas_data?.activityTask;
    if (!task?.id) return false;
    return fixedOnly ? Boolean(task.fixedFlowId) : kind !== 'daily' || !task.fixedFlowId;
  });
  if (fixedOnly && !options.patchMode) {
    for (const row of managedRows) {
      const sourceId = String(row.canvas_data?.activityTask?.id);
      const expected = state.fixedFlowSourceVersions?.[sourceId];
      if (expected !== undefined && expected !== String(row.updated_at || '')) {
        throw new Error('固定流程任务已在工作登记或其他窗口更改，请刷新后重试，未覆盖新数据');
      }
    }
  }
  const existingByTaskId = new Map<string, WorkflowRow>();
  for (const row of managedRows) {
    const externalId = String(row.canvas_data?.activityTask?.id || '');
    if (externalId && !existingByTaskId.has(externalId)) existingByTaskId.set(externalId, row);
  }

  const sourceVersions = state.taskSourceVersions || state.fixedFlowSourceVersions || {};
  const changedTaskIds = options.changedTaskIds || new Set<string>();
  const deletedTaskIds = options.deletedTaskIds || new Set<string>();
  if (options.patchMode) {
    const conflicts: string[] = [];
    for (const taskId of new Set([...changedTaskIds, ...deletedTaskIds])) {
      const current = existingByTaskId.get(taskId);
      const expected = sourceVersions[taskId];
      if ((current && expected !== String(current.updated_at || '')) || (!current && expected !== undefined)) {
        conflicts.push(taskId);
      }
    }
    if (conflicts.length) {
      throw new TaskConflictError(`有 ${conflicts.length} 条任务已被其他人员更新，本次未覆盖这些数据。请刷新后重新编辑`);
    }
  }

  const templateProjectSet = new Set((state.templateProjects || []).map(name => String(name || '').trim()).filter(Boolean));
  const makePayload = (task: ActivityTask, current?: WorkflowRow) => {
    const owners = ownerNames(task);
    const mappedExecutorIds = [...new Set(owners.map(name => profileByName.get(normalizeName(name)) || '').filter(Boolean))];
    const previousExecutorIds = workflowExecutorIds(current);
    const executorIds = Array.isArray(task.owners)
      ? mappedExecutorIds
      : [...new Set([...mappedExecutorIds, ...previousExecutorIds])];
    const executorId = executorIds[0] || null;
    const collaboratorIds = Array.isArray(current?.collaborator_ids)
      ? [...new Set(current.collaborator_ids.map(String).filter(Boolean))]
      : [];
    const hours = Number(task.estimatedHours);
    return {
      name: String(task.title || task.workContent || task.id),
      description: String(task.workContent || ''),
      status: Number(task.progress) >= 100 ? 'completed' : workflowStatus(task.status),
      category: kind === 'daily' && task.fixedFlowId ? FIXED_FLOW_CATEGORY : categoriesForKind.task,
      project: String(task.department || ''),
      brand: String(task.subItem || ''),
      platform: String(task.platform || ''),
      department: String(task.orgDepartment || '其他'),
      assigner_id: task.fixedFlowId ? (profileByName.get(normalizeName(task.fixedFlowDelegator)) || current?.assigner_id || userId) : userId,
      executor_id: executorId,
      executor_ids: executorIds,
      collaborator_ids: collaboratorIds,
      collaborators: Array.isArray(current?.collaborators) ? current.collaborators : [],
      start_date: dateTime(task.start),
      end_date: dateTime(task.end),
      estimated_time: task.estimatedDurationUnknown === true || task.estimatedHours == null || hours <= 0 ? null : Math.round(hours * 1000) / 1000,
      progress: Math.max(0, Math.min(100, Number(task.progress) || 0)),
      priority: workflowPriority(task.priority),
      notes: String(task.notes || ''),
      canvas_data: { activityTask: { ...task, owners, owner: owners.join('、') || '待分配', templateOnly: templateProjectSet.has(String(task.department || '').trim()) } },
      created_by: current?.created_by || userId,
      updated_at: now,
    };
  };

  const existingPayloads: Array<Record<string, unknown>> = [];
  const newPayloads: Array<Record<string, unknown>> = [];
  const keptIds = new Set<string>();
  for (const task of state.tasks) {
    if (fixedOnly && !task.fixedFlowId) continue;
    if (kind === 'daily' && !fixedOnly && task.fixedFlowId) continue;
    if (options.patchMode && !changedTaskIds.has(String(task.id))) continue;
    if (!templateProjectSet.has(String(task.department || '').trim()) && (task.status === '已完成' || Number(task.progress) >= 100) && !taskCompletionDates(task).length) {
      throw new Error('任务「' + String(task.title || task.id) + '」请先填写实际完成日期，再保存已完成状态');
    }
    if (task.estimatedHours != null && (!Number.isFinite(Number(task.estimatedHours)) || Number(task.estimatedHours) < 0)) {
      throw new Error('任务 ' + task.id + ' 的预计时间无效');
    }
    if (task.estimatedDurationUnknown !== true && Number(task.estimatedHours) > 0 && Math.round(Number(task.estimatedHours) * 1000) === 0) {
      throw new Error('任务 ' + task.id + ' 的预计时间精度不足，请至少填写 0.001 分钟或选择时长不确定');
    }
    if (task.estimatedDurationUnknown === false && (!Number.isFinite(Number(task.estimatedHours)) || Number(task.estimatedHours) <= 0)) {
      throw new Error('任务 ' + task.id + ' 请填写大于 0 的分钟数，或选择时长不确定');
    }
    const current = existingByTaskId.get(String(task.id));
    if (fixedOnly && task.fixedFlowId && (
      (!current && state.fixedFlowSourceVersions?.[String(task.id)] !== undefined) ||
      (current && state.fixedFlowSourceVersions?.[String(task.id)] === undefined)
    )) throw new Error('固定流程记录已在其他窗口变化，请刷新后重试，未重建或覆盖原任务');
    const payload = makePayload(task, current);
    if (current) {
      keptIds.add(current.id);
      existingPayloads.push({ id: current.id, ...payload });
    } else {
      newPayloads.push(payload);
    }
  }

  if (existingPayloads.length) {
    if (options.patchMode) {
      for (const row of existingPayloads) {
        const rowId = String(row.id || '');
        const taskId = String((row.canvas_data as WorkflowRow['canvas_data'])?.activityTask?.id || '');
        const expectedVersion = sourceVersions[taskId];
        const { id: _id, ...changes } = row;
        const { data, error } = await serviceClient
          .from('workflows')
          .update(changes)
          .eq('id', rowId)
          .eq('updated_at', expectedVersion)
          .select('id');
        if (error) throw new Error(`更新活动任务失败：${error.message}`);
        if (!data?.length) {
          throw new TaskConflictError('当前任务刚被其他人员更新，本次未覆盖对方数据。请刷新后重新编辑');
        }
      }
    } else {
      const { error } = await serviceClient.from('workflows').upsert(existingPayloads, { onConflict: 'id' });
      if (error) throw new Error(`更新活动任务失败：${error.message}`);
    }
  }
  if (newPayloads.length) {
    const { error } = await serviceClient.from('workflows').insert(newPayloads);
    if (error) throw new Error(`新增活动任务失败：${error.message}`);
  }

  const deletedProjects = new Set((state.deletedProjects || []).map(project => String(project || '').trim()).filter(Boolean));
  const staleIds = options.patchMode
    ? [...deletedTaskIds].map(taskId => existingByTaskId.get(taskId)?.id).filter((id): id is string => Boolean(id))
    : managedRows
      .filter(row => {
        if (keptIds.has(row.id)) return false;
        if (fixedOnly && state.fixedFlowSourceVersions?.[String(row.canvas_data?.activityTask?.id)] === undefined) return false;
        const project = String(row.canvas_data?.activityTask?.department || '').trim();
        return fixedOnly || !deletedProjects.has(project);
      })
      .map(row => row.id);
  if (staleIds.length) {
    if (options.patchMode) {
      for (const taskId of deletedTaskIds) {
        const current = existingByTaskId.get(taskId);
        if (!current) continue;
        const expectedVersion = sourceVersions[taskId];
        const { data, error } = await serviceClient
          .from('workflows')
          .update({ updated_at: now })
          .eq('id', current.id)
          .eq('updated_at', expectedVersion)
          .select('id');
        if (error) throw new Error(`锁定待删除活动任务失败：${error.message}`);
        if (!data?.length) {
          throw new TaskConflictError('待删除任务刚被其他人员更新，本次未删除。请刷新后重试');
        }
      }
    }
    const { error: referenceError } = await serviceClient.from('ai_selected_tasks').delete().in('task_id', staleIds);
    if (referenceError && !/does not exist|schema cache|could not find|不存在/i.test(referenceError.message)) throw new Error('清理任务引用失败：' + referenceError.message);
    const { error } = await serviceClient.from('workflows').delete().in('id', staleIds);
    if (error) throw new Error(`清理已删除活动任务失败：${error.message}`);
  }

  if (options.saveWorkspace !== false) {
    const existingWorkspaceState: Partial<Omit<ActivityState, 'tasks'>> = (workspaceRows || [])[0]?.canvas_data?.activityWorkspace || {};
    const workspace = makeWorkspacePayload(state, userId, kind, now);
    if (fixedOnly) {
      const existingWorkspace: Partial<Omit<ActivityState, 'tasks'>> = (workspaceRows || [])[0]?.canvas_data?.activityWorkspace || {};
      workspace.canvas_data.activityWorkspace = {
        ...workspace.canvas_data.activityWorkspace,
        ...existingWorkspace,
        fixedFlowTemplates: state.fixedFlowTemplates || [],
        fixedFlows: [...(state.fixedFlows || []), ...((existingWorkspace.fixedFlows || []) as Array<Record<string, unknown>>).filter(flow =>
          !(state.fixedFlows || []).some(item => item.id === flow.id) &&
          !(Array.isArray(flow.taskIds) ? flow.taskIds : []).some(id => state.fixedFlowSourceVersions?.[String(id)] !== undefined)
        )],
        fixedFlowTemplatesInitialized: state.fixedFlowTemplatesInitialized === true,
      };
    } else if (kind === 'daily') {
      const existingWorkspace = (workspaceRows || [])[0]?.canvas_data?.activityWorkspace;
      workspace.canvas_data.activityWorkspace = {
        ...workspace.canvas_data.activityWorkspace,
        fixedFlowTemplates: existingWorkspace?.fixedFlowTemplates || [],
        fixedFlows: existingWorkspace?.fixedFlows || [],
        fixedFlowTemplatesInitialized: existingWorkspace?.fixedFlowTemplatesInitialized === true,
      };
    }
    preserveStoredExecution(workspace, existingWorkspaceState);
    preserveStoredProductSchedules(workspace, existingWorkspaceState);
    const workspaceId = (workspaceRows || [])[0]?.id;
    const workspaceUpdate = fixedOnly ? { canvas_data: { ...(workspaceRows || [])[0]?.canvas_data, ...workspace.canvas_data }, updated_at: now } : workspace;
    const workspaceResult = workspaceId
      ? await serviceClient.from('workflows').update(workspaceUpdate).eq('id', workspaceId)
      : await serviceClient.from('workflows').insert(workspace);
    if (workspaceResult.error) throw new Error(`保存活动资料失败：${workspaceResult.error.message}`);
  }
}

async function loadTaskSourceVersions(kind: WorkspaceKind, fixedOnly = false) {
  const rows = await loadTaskRows(getSupabaseClient(), kind, 'id, updated_at, canvas_data', '读取任务版本失败');
  return Object.fromEntries(rows.flatMap(row => {
    const task = row.canvas_data?.activityTask;
    if (!task?.id || (fixedOnly ? !task.fixedFlowId : kind === 'daily' && task.fixedFlowId)) return [];
    return [[String(task.id), String(row.updated_at || '')]];
  }));
}

async function saveWorkspaceState(state: ActivityState, userId: string, kind: WorkspaceKind, fixedOnly = false) {
  const serviceClient = getSupabaseClient();
  const now = new Date().toISOString();
  const categoriesForKind = workspaceCategories(kind);
  const { data: workspaceRows, error: workspaceError } = await serviceClient
    .from('workflows')
    .select('id, canvas_data')
    .eq('category', categoriesForKind.workspace)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (workspaceError) throw new Error(`读取活动资料失败：${workspaceError.message}`);

  const existingWorkspaceState: Partial<Omit<ActivityState, 'tasks'>> = (workspaceRows || [])[0]?.canvas_data?.activityWorkspace || {};
  const workspace = makeWorkspacePayload(state, userId, kind, now);
  if (fixedOnly) {
    workspace.canvas_data.activityWorkspace = {
      ...workspace.canvas_data.activityWorkspace,
      ...((workspaceRows || [])[0]?.canvas_data?.activityWorkspace || {}),
      fixedFlowTemplates: state.fixedFlowTemplates || [],
      fixedFlows: state.fixedFlows || [],
      fixedFlowTemplatesInitialized: state.fixedFlowTemplatesInitialized === true,
    };
  } else if (kind === 'daily') {
    const existingWorkspace = (workspaceRows || [])[0]?.canvas_data?.activityWorkspace;
    workspace.canvas_data.activityWorkspace = {
      ...workspace.canvas_data.activityWorkspace,
      fixedFlowTemplates: existingWorkspace?.fixedFlowTemplates || [],
      fixedFlows: existingWorkspace?.fixedFlows || [],
      fixedFlowTemplatesInitialized: existingWorkspace?.fixedFlowTemplatesInitialized === true,
    };
  }
  preserveStoredExecution(workspace, existingWorkspaceState);
  preserveStoredProductSchedules(workspace, existingWorkspaceState);
  const workspaceId = (workspaceRows || [])[0]?.id;
  const workspaceUpdate = fixedOnly ? { canvas_data: { ...(workspaceRows || [])[0]?.canvas_data, ...workspace.canvas_data }, updated_at: now } : workspace;
  const workspaceResult = workspaceId
    ? await serviceClient.from('workflows').update(workspaceUpdate).eq('id', workspaceId)
    : await serviceClient.from('workflows').insert(workspace);
  if (workspaceResult.error) throw new Error(`保存活动资料失败：${workspaceResult.error.message}`);
}

async function saveProductSchedulesState(state: ActivityState, userId: string) {
  const incoming = structuredClone(state.productSchedules);
  await saveSharedProductSchedules(incoming, userId);
  const saved = await loadSharedProductSchedules();
  if (canonicalJson(saved) !== canonicalJson(incoming)) {
    throw new Error('产品排期写入后校验失败，请重试');
  }
  return saved;
}

async function loadStoredExecution(kind: WorkspaceKind) {
  const serviceClient = getSupabaseClient();
  const categoriesForKind = workspaceCategories(kind);
  const { data, error } = await serviceClient
    .from('workflows')
    .select('canvas_data')
    .eq('category', categoriesForKind.workspace)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`读取店铺任务失败：${error.message}`);
  const storeExecution = ((data || []) as WorkflowRow[])[0]?.canvas_data?.activityWorkspace?.activity?.storeExecution;
  return structuredClone(storeExecution || { matrices: {} });
}

async function saveStoreExecutionState(state: ActivityState, userId: string, kind: WorkspaceKind) {
  const serviceClient = getSupabaseClient();
  const now = new Date().toISOString();
  const categoriesForKind = workspaceCategories(kind);
  const { data: workspaceRows, error: workspaceError } = await serviceClient
    .from('workflows')
    .select('id, canvas_data')
    .eq('category', categoriesForKind.workspace)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (workspaceError) throw new Error(`读取活动资料失败：${workspaceError.message}`);

  const incomingActivity = state.activity && typeof state.activity === 'object' ? state.activity : {};
  const incomingStoreExecution = structuredClone(incomingActivity.storeExecution || { matrices: {} });
  const verifySavedExecution = (canvasData: WorkflowRow['canvas_data']) => {
    const saved = canvasData?.activityWorkspace?.activity?.storeExecution;
    if (canonicalJson(saved) !== canonicalJson(incomingStoreExecution)) {
      throw new Error('店铺任务写入后校验失败，请重试');
    }
    const matrices = saved && typeof saved === 'object' && 'matrices' in saved
      ? (saved as { matrices?: Record<string, { rows?: unknown[] }> }).matrices || {}
      : {};
    return {
      summary: {
        matrixCount: Object.keys(matrices).length,
        shopRowCount: Object.values(matrices).reduce((sum, matrix) => sum + (Array.isArray(matrix?.rows) ? matrix.rows.length : 0), 0),
      },
      storeExecution: structuredClone(saved),
    };
  };

  const current = (workspaceRows || [])[0] as WorkflowRow | undefined;
  if (!current) {
    const insertResult = await serviceClient.from('workflows').insert(makeWorkspacePayload(state, userId, kind, now)).select('canvas_data').single();
    if (insertResult.error) throw new Error(`保存店铺任务失败：${insertResult.error.message}`);
    return verifySavedExecution(insertResult.data?.canvas_data);
  }

  const canvasData = current.canvas_data || {};
  const workspace = canvasData.activityWorkspace || ({} as Omit<ActivityState, 'tasks'>);
  const currentActivity = workspace.activity && typeof workspace.activity === 'object' ? workspace.activity : {};
  const updateResult = await serviceClient
    .from('workflows')
    .update({
      canvas_data: {
        ...canvasData,
        activityWorkspace: {
          ...workspace,
          activity: {
            ...currentActivity,
            storeExecution: incomingStoreExecution,
          },
        },
      },
      updated_at: now,
    })
    .eq('id', current.id)
    .select('canvas_data')
    .single();
  if (updateResult.error) throw new Error(`保存店铺任务失败：${updateResult.error.message}`);
  verifySavedExecution(updateResult.data?.canvas_data);

  // 使用与刷新加载完全相同的查询再次读取，避免数据库里存在旧工作台记录时
  // “更新返回成功”，但刷新却命中另一条旧记录。
  const { data: refreshedRows, error: refreshError } = await serviceClient
    .from('workflows')
    .select('id, canvas_data')
    .eq('category', categoriesForKind.workspace)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (refreshError) throw new Error(`保存后复核店铺任务失败：${refreshError.message}`);
  const refreshed = ((refreshedRows || []) as WorkflowRow[])[0];
  if (!refreshed) throw new Error('保存后未找到店铺任务记录，请重试');
  return verifySavedExecution(refreshed.canvas_data);
}

const researchScheduleId = '6ed42a82-ad54-4fd3-b33b-75baf4a635e2';

async function loadResearchSchedule() {
  const client = getSupabaseClient();
  const { data, error } = await client.from('workflows')
    .select('canvas_data, updated_at')
    .eq('id', researchScheduleId)
    .eq('category', researchScheduleCategory)
    .maybeSingle();
  if (error) throw new Error('读取研发排期失败');
  const stored = (data as WorkflowRow | null)?.canvas_data?.activityWorkspace?.productSchedules;
  const state = createDailyInitialState(Array.isArray(stored) ? stored : []);
  state.activity.name = '研发排期';
  return { ...state, scheduleVersion: data?.updated_at ?? null };
}

async function saveResearchSchedule(body: { scope?: string; workspaceSection?: string; state?: unknown; scheduleVersion?: unknown }, userId: string) {
  const state = validateState(body?.state);
  if (body?.scope !== 'workspace' || body.workspaceSection !== 'productSchedules' || !state) {
    return NextResponse.json({ error: '研发排期数据格式不正确' }, { status: 400 });
  }
  if (containsReplacementQuestionMarks(state.productSchedules)) {
    return NextResponse.json({ error: '排期中存在异常乱码，请检查后重试' }, { status: 400 });
  }
  const version = body.scheduleVersion;
  if (version !== null && typeof version !== 'string') {
    return NextResponse.json({ error: '请先加载研发排期' }, { status: 400 });
  }

  const client = getSupabaseClient();
  const canvas_data = { activityWorkspace: { productSchedules: state.productSchedules } };
  const now = new Date().toISOString();
  const query = version === null
    ? client.from('workflows').upsert({
        ...makeWorkspacePayload(createDailyInitialState([]), userId, 'daily', now),
        id: researchScheduleId,
        name: '研发排期',
        project: '研发排期',
        category: researchScheduleCategory,
        canvas_data,
      }, { onConflict: 'id', ignoreDuplicates: true })
    : client.from('workflows').update({ canvas_data, updated_at: now })
        .eq('id', researchScheduleId)
        .eq('category', researchScheduleCategory)
        .eq('updated_at', version);

  const { data, error } = await query.select('updated_at').maybeSingle();
  if (error) throw new Error('保存研发排期失败');
  if (!data) {
    return NextResponse.json({ error: '研发排期已更新，请刷新后重新修改' }, { status: 409 });
  }
  return NextResponse.json({ productSchedules: state.productSchedules, scheduleVersion: data.updated_at });
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticate(request);
    if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: 401 });
    if (request.nextUrl.searchParams.get('workspace') === 'research') {
      const permissions = await getAccountPermissions(getSupabaseClient(), auth.user.id);
      if (!permissions.has('workflow:access')) {
        return NextResponse.json({ error: '当前账号无权访问研发排期' }, { status: 403 });
      }
      return NextResponse.json({ state: await loadResearchSchedule() });
    }
    const kind = workspaceKind(request);
    const fixedView = kind === 'daily' && request.nextUrl.searchParams.get('fixedFlows') === '1';
    const includeReference = !fixedView && request.nextUrl.searchParams.get('include') === 'reference';
    const [stored, referenceData] = await Promise.all([
      loadStoredState(kind, fixedView),
      includeReference ? loadReferenceData(kind) : undefined,
    ]);
    if (stored) {
      if (kind === 'activity' && stored.activity.name === '秋季会员焕新活动') {
        stored.activity.name = '活动专属';
        await saveState(stored, auth.user.id, kind);
      }
      return NextResponse.json({ state: stored, imported: false, referenceData });
    }
    const seeded = kind === 'daily'
      ? createDailyInitialState(await loadSharedProductSchedules())
      : structuredClone(initialState);
    await saveState(seeded, auth.user.id, kind);
    return NextResponse.json({ state: seeded, imported: true, referenceData });
  } catch (error: unknown) {
    console.error('加载活动工作台失败:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : '加载活动工作台失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticate(request);
    if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: 401 });
    if (request.nextUrl.searchParams.get('workspace') === 'research') {
      const permissions = await getAccountPermissions(getSupabaseClient(), auth.user.id);
      if (!permissions.has('workflow:access')) {
        return NextResponse.json({ error: '当前账号无权访问研发排期' }, { status: 403 });
      }
      return await saveResearchSchedule(await request.json(), auth.user.id);
    }
    const kind = workspaceKind(request);
    const body = await request.json();
    const state = validateState(body?.state);
    if (!state) return NextResponse.json({ error: '活动数据格式不正确' }, { status: 400 });
    const fixedOnly = kind === 'daily' && request.nextUrl.searchParams.get('fixedFlows') === '1';
    const patchMode = body?.taskPatch === true;
    const changedTaskIds = new Set<string>((Array.isArray(body?.changedTaskIds) ? body.changedTaskIds : []).map(String).filter(Boolean));
    const deletedTaskIds = new Set<string>((Array.isArray(body?.deletedTaskIds) ? body.deletedTaskIds : []).map(String).filter(Boolean));
    const storeExecutionSave = body?.scope === 'workspace' && body?.workspaceSection === 'storeExecution';
    const productSchedulesSave = body?.scope === 'workspace' && body?.workspaceSection === 'productSchedules';
    const previousState = storeExecutionSave ? await loadStoredState(kind, fixedOnly) : null;
    const completionError = storeExecutionSave ? platformCompletionError(state, previousState) : '';
    if (completionError) return NextResponse.json({ error: completionError }, { status: 400 });
    if (containsReplacementQuestionMarks(productSchedulesSave ? state.productSchedules : state)) {
      return NextResponse.json(
        { error: '检测到浏览器旧缓存中的异常乱码，请刷新页面后重试' },
        { status: 409 },
      );
    }
    const storeExecutionResult = storeExecutionSave
      ? await saveStoreExecutionState(state, auth.user.id, kind)
      : null;
    const savedProductSchedules = productSchedulesSave
      ? await saveProductSchedulesState(state, auth.user.id)
      : null;
    let verifiedState: ActivityState | null = null;
    if (!storeExecutionSave && !productSchedulesSave) {
      if (body?.scope === 'workspace') await saveWorkspaceState(state, auth.user.id, kind, fixedOnly);
      else await saveState(state, auth.user.id, kind, fixedOnly, {
        patchMode,
        changedTaskIds,
        deletedTaskIds,
        saveWorkspace: !patchMode || body?.workspaceChanged === true,
      });

      if (body?.scope !== 'workspace') {
        verifiedState = await loadStoredState(kind, fixedOnly);
        if (!verifiedState) throw new Error('任务保存后重新读取失败，请重试');
        const requestedById = new Map(state.tasks.map(task => [String(task.id), task]));
        const storedById = new Map(verifiedState.tasks.map(task => [String(task.id), task]));
        const verifyIds = patchMode ? [...changedTaskIds] : [...requestedById.keys()];
        for (const id of verifyIds) {
          const requested = requestedById.get(id);
          const stored = storedById.get(id);
          if (!requested || !stored || canonicalJson(taskPersistenceSnapshot(requested)) !== canonicalJson(taskPersistenceSnapshot(stored))) {
            throw new Error(`任务「${String(requested?.title || id)}」写入后校验失败，系统未显示假保存，请重新保存`);
          }
          const requestedDates = taskCompletionDates(requested);
          const storedDates = new Set(taskCompletionDates(stored));
          if (requestedDates.some(date => !storedDates.has(date))) {
            throw new Error(`任务「${String(requested.title || id)}」的实际完成日期写入后校验失败，请重新保存`);
          }
        }
        for (const id of deletedTaskIds) {
          if (storedById.has(id)) throw new Error(`任务「${id}」删除后校验失败，请重试`);
        }
      }
    }
    const taskSourceVersions = verifiedState?.taskSourceVersions || await loadTaskSourceVersions(kind, fixedOnly);
    return NextResponse.json({
      success: true,
      taskCount: state.tasks.length,
      storeExecutionSummary: storeExecutionResult?.summary || null,
      storeExecution: storeExecutionResult?.storeExecution,
      productSchedules: savedProductSchedules || undefined,
      fixedFlowSourceVersions: fixedOnly ? taskSourceVersions : undefined,
      taskSourceVersions,
      state: verifiedState || undefined,
    });
  } catch (error: unknown) {
    console.error('保存活动工作台失败:', error);
    const status = error instanceof TaskConflictError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : '保存活动工作台失败' }, { status });
  }
}
