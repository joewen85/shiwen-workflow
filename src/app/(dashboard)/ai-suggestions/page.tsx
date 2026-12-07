'use client';

import { fixedWorkDateKey, fixedWorkOccurrenceDate } from '@/lib/fixed-work-calendar';

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { ActivityWorkbenchFrame } from '@/components/activity-workbench-frame';

type PersonReference = string | number[];

type TaskParticipant = {
  id?: PersonReference;
  name?: string;
  username?: string;
  display_name?: string;
  role?: 'executor' | 'collaborator';
};

interface Task {
  id: string;
  category?: string;
  name: string;
  project: string;
  brand: string;
  platform: string;
  department: string;
  assigner_id: string | number[];
  assigner?: {
    id?: string | number[];
    username?: string;
    display_name?: string;
  } | null;
  executor_id: PersonReference;
  executor_ids?: PersonReference[];
  executor?: TaskParticipant | null;
  executors?: TaskParticipant[];
  collaborator_ids?: PersonReference[];
  collaborators: Array<PersonReference | TaskParticipant>;
  content: string;
  notes: string;
  start_date: string;
  end_date: string;
  estimated_time: number | null;
  progress: number;
  priority: 'high' | 'medium' | 'low';
  skill_id: string;
  assigner_priority_weight: number | null;
  fixed_date_weight_id: string;
  registration_date_weight_id: string;
  status: 'draft' | 'active' | 'paused' | 'completed' | 'archived';
  aiScore?: number;
  canvas_data?: Record<string, any> | null;
  actual_completion_dates?: string[];
  dispatchSource?: DispatchSource;
  sourceRecordId?: string;
  occurrenceDate?: string;
  sourceLabel?: string;
  fixedCycle?: 'daily' | 'weekly' | 'monthly';
  subtaskId?: string;
}

interface Skill {
  id: string;
  name: string;
  priority_weight: number | null;
}

interface User {
  id: string | number[];
  username: string;
  display_name: string;
  priority_weight: number | null;
  roles?: {
    display_name?: string;
    name?: string;
  } | Array<{
    display_name?: string;
    name?: string;
  }> | null;
}

// 字节数组转 UUID 字符串
function bytesToUuid(bytes: number[]): string {
  const hex = bytes.map(b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function uuidToBytes(uuid: string): number[] {
  const hex = uuid.replace(/-/g, '');
  const bytes = [];
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(parseInt(hex.substr(i, 2), 16));
  }
  return bytes;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const DAILY_SUGGESTION_MINUTES = 390;

// Supabase/旧数据可能分别返回 UUID 字符串、bytea 数组或 Buffer 结构，统一后再比较。
function normalizeId(value: unknown): string {
  if (Array.isArray(value) && value.length === 16 && value.every(item => typeof item === 'number')) {
    return bytesToUuid(value).toLowerCase();
  }

  if (value && typeof value === 'object' && 'data' in value) {
    const data = (value as { data?: unknown }).data;
    if (Array.isArray(data) && data.length === 16 && data.every(item => typeof item === 'number')) {
      return bytesToUuid(data).toLowerCase();
    }
  }

  return String(value ?? '').trim().toLowerCase();
}

function participantNames(
  values: Array<PersonReference | TaskParticipant | null | undefined>,
  directory: ReadonlyMap<string, string>,
) {
  const names = new Set<string>();
  let hasUnmatchedPerson = false;
  const references = values.flatMap<PersonReference | TaskParticipant | null | undefined>(value => (
    typeof value === 'string' ? value.split(/[,，、;；\n]+/) : [value]
  ));
  for (const value of references) {
    if (!value) continue;
    const profile = typeof value === 'object' && !Array.isArray(value) ? value : null;
    const reference = normalizeId(profile ? profile.id : value);
    const label = (profile?.display_name || profile?.name || profile?.username || (typeof value === 'string' ? value : '')).trim();
    const name = directory.get(reference) || directory.get(normalizeId(label)) || label;
    if (name && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(name) && !name.includes('@')) {
      names.add(name);
    } else if (reference || label) {
      hasUnmatchedPerson = true;
    }
  }
  return [...names].join('、') || (hasUnmatchedPerson ? '未匹配人员' : '');
}

function isCompletedTask(task: Pick<Task, 'status' | 'progress'> & { canvas_data?: Record<string, any> | null }): boolean {
  const activityTask = task.canvas_data?.activityTask;
  const activityStatus = String(activityTask?.status || '').trim();
  return task.status === 'completed'
    || task.status === 'archived'
    || Number(task.progress || 0) >= 100
    || activityStatus === '已完成'
    || activityStatus === 'completed'
    || Number(activityTask?.progress || 0) >= 100;
}

function taskDeduplicationKey(task: Task): string {
  const businessKey = [
    task.name,
    task.project,
    task.brand,
    task.platform,
    task.content,
    task.start_date,
    task.end_date,
    task.estimated_time,
  ].map(value => String(value ?? '').trim().toLowerCase()).join('|');
  return businessKey.replace(/\|/g, '') ? businessKey : normalizeId(task.id);
}

function dedupeTasks<T extends Task>(taskList: T[]): T[] {
  const seen = new Set<string>();
  return taskList.filter(task => {
    const key = taskDeduplicationKey(task);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function activityDateTime(date: unknown, time: unknown, fallback: string) {
  const day = String(date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const clock = /^\d{2}:\d{2}$/.test(String(time || '').trim()) ? String(time).trim() : fallback;
  return `${day}T${clock}:00+08:00`;
}

function formatActivityDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '-';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function normalizeCompletionDates(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(String).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
}

function getTaskCompletionDates(task: Task): string[] {
  const storedDates = normalizeCompletionDates(
    task.actual_completion_dates
      || task.canvas_data?.actualCompletionDates
      || task.canvas_data?.activityTask?.actualCompletionDates
  );
  if (storedDates.length > 0 || typeof window === 'undefined') return storedDates;
  try {
    return normalizeCompletionDates(JSON.parse(localStorage.getItem(`ai-task-completion-dates:${task.id}`) || '[]'));
  } catch {
    return [];
  }
}

function parseDurationMinutes(value: unknown): number {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text || /不确定|未知|无/.test(text)) return 0;
  const hours = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|h(?:ours?)?)/i);
  const minutes = text.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分|min(?:utes?)?|m)(?!s)/i);
  const seconds = text.match(/(\d+(?:\.\d+)?)\s*(?:秒|s(?:ec(?:onds?)?)?)/i);
  if (hours || minutes || seconds) {
    return (Number(hours?.[1] || 0) * 60) + Number(minutes?.[1] || 0) + (Number(seconds?.[1] || 0) / 60);
  }
  const numeric = Number(text.replace(/,/g, ''));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

function formatDurationCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '未填写';
  if (value < 1) return `${Math.round(value * 60)}秒`;
  if (value >= 60) return `${Number((value / 60).toFixed(2))}小时`;
  return `${Number(value.toFixed(2))}分钟`;
}

function normalizeTaskPriority(value: unknown): Task['priority'] {
  const priority = String(value || '').trim().toLowerCase();
  if (priority === 'high' || priority === '高') return 'high';
  if (priority === 'low' || priority === '低') return 'low';
  return 'medium';
}

function priorityStyle(priority: Task['priority']) {
  return priority === 'high'
    ? { label: '高级别', className: 'border-red-500/55 bg-red-950/55 text-red-300', dot: 'bg-red-400' }
    : priority === 'medium'
      ? { label: '中级别', className: 'border-amber-500/55 bg-amber-950/45 text-amber-300', dot: 'bg-amber-400' }
      : { label: '低级别', className: 'border-blue-500/55 bg-blue-950/50 text-blue-300', dot: 'bg-blue-400' };
}

function currentCalendarDateKey(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

type ActivityVirtualTarget = {
  type: 'schedule' | 'milestone' | 'cell';
  scheduleId: string;
  nodeIndex?: number;
  rowId?: string;
  rowIndex?: number;
  dimensionId?: string;
};

function extractPlatformActivityTasks(rows: any[]): Task[] {
  const result: Task[] = [];
  const statusMap: Record<string, Task['status']> = {
    未进行: 'draft',
    进行中: 'active',
    已暂停: 'paused',
    已完成: 'completed',
  };

  rows
    .filter(row => row?.category === 'activity_workspace')
    .sort((left, right) => String(right?.updated_at || '').localeCompare(String(left?.updated_at || '')))
    .slice(0, 1)
    .forEach(workspace => {
    const activity = workspace?.canvas_data?.activityWorkspace?.activity;
    const schedules = Array.isArray(activity?.platformSchedules) ? activity.platformSchedules : [];
    const matrices = activity?.storeExecution?.matrices && typeof activity.storeExecution.matrices === 'object'
      ? activity.storeExecution.matrices
      : {};

    const makeTask = (data: {
      id: string;
      name: string;
      owner?: string;
      project: string;
      brand?: string;
      platform?: string;
      content: string;
      start?: string;
      end?: string;
      status?: Task['status'];
      estimatedMinutes?: number | null;
      completionDates?: string[];
      priority?: unknown;
      virtualTarget: ActivityVirtualTarget;
    }): Task => ({
      id: data.id,
      category: 'activity_schedule',
      name: data.name,
      project: data.project,
      brand: data.brand || '',
      platform: data.platform || '',
      department: '平台活动',
      assigner_id: workspace.assigner_id || '',
      executor_id: data.owner || '',
      executor_ids: data.owner ? [data.owner] : [],
      collaborators: [],
      content: data.content,
      notes: '',
      start_date: data.start || '',
      end_date: data.end || '',
      estimated_time: data.estimatedMinutes == null ? null : Number(data.estimatedMinutes),
      progress: data.status === 'completed' ? 100 : 0,
      priority: normalizeTaskPriority(data.priority),
      skill_id: '',
      assigner_priority_weight: null,
      fixed_date_weight_id: '',
      registration_date_weight_id: '',
      status: data.status || 'active',
      actual_completion_dates: normalizeCompletionDates(data.completionDates),
      canvas_data: {
        actualCompletionDates: normalizeCompletionDates(data.completionDates),
        activityVirtual: data.virtualTarget,
      },
    });

    schedules.forEach((schedule: any) => {
      const activityName = String(schedule.name || activity?.name || '平台活动');
      const platform = String(schedule.platform || '');
      const scheduleOwner = String(schedule.owner || '').trim();
      result.push(makeTask({
        id: `platform-main-${workspace.id}-${schedule.id}`,
        name: activityName,
        owner: scheduleOwner,
        project: activityName,
        brand: '',
        platform,
        content: `${platform} · ${activityName} · 平台活动总排期`,
        start: activityDateTime(schedule.start, '', '09:00'),
        end: activityDateTime(schedule.end, '', '20:00'),
        estimatedMinutes: schedule.estimatedMinutes,
        completionDates: schedule.actualCompletionDates,
        priority: schedule.priority,
        virtualTarget: { type: 'schedule', scheduleId: String(schedule.id) },
      }));
      (Array.isArray(schedule.milestones) ? schedule.milestones : []).forEach((node: any, nodeIndex: number) => {
        const owner = String(node.owner || '').trim();
        const startDate = String(node.date || schedule.start || '');
        const endDate = String(node.endDate || node.date || schedule.end || startDate);
        result.push(makeTask({
          id: `platform-node-${workspace.id}-${schedule.id}-${nodeIndex}`,
          name: String(node.name || '未命名节点'),
          owner,
          project: activityName,
          brand: String(node.name || ''),
          platform,
          content: `${platform} · ${activityName} · ${String(node.name || '活动节点')}`,
          start: activityDateTime(startDate, node.time, '09:00'),
          end: activityDateTime(endDate, node.endTime || node.time, '20:00'),
          estimatedMinutes: node.estimatedMinutes,
          completionDates: node.actualCompletionDates,
          priority: node.priority,
          virtualTarget: { type: 'milestone', scheduleId: String(schedule.id), nodeIndex },
        }));
      });

      const matrix = matrices?.[schedule.id];
      const dimensions = Array.isArray(matrix?.dimensions) ? matrix.dimensions : [];
      (Array.isArray(matrix?.rows) ? matrix.rows : []).forEach((row: any, rowIndex: number) => {
        dimensions.forEach((dimension: any, dimensionIndex: number) => {
          const cell = row?.cells?.[dimension.id];
          if (!cell) return;
          const shop = String(row.shop || '未选择店铺');
          const work = String(dimension.name || '活动执行');
          const owner = String(cell.owner || '').trim();
          result.push(makeTask({
            id: `platform-store-${workspace.id}-${schedule.id}-${row.id || rowIndex}-${dimension.id || dimensionIndex}`,
            name: `${shop} · ${work}`,
            owner,
            project: activityName,
            brand: shop,
            platform,
            content: `${platform} · ${activityName} · ${shop} · ${work}`,
            start: String(cell.start || ''),
            end: String(cell.end || ''),
            status: statusMap[String(cell.status || '')] || 'active',
            estimatedMinutes: cell.estimatedMinutes,
            completionDates: cell.actualCompletionDates,
            priority: cell.priority,
            virtualTarget: {
              type: 'cell',
              scheduleId: String(schedule.id),
              rowId: String(row.id || ''),
              rowIndex,
              dimensionId: String(dimension.id || ''),
            },
          }));
        });
      });
    });
  });

  return result;
}

// 截止日期按日历日期解析，避免 YYYY-MM-DD/UTC 时区导致“今天”被误判为延期。
function parseCalendarDate(value: string | null | undefined): Date | null {
  if (!value) return null;

  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (
      date.getFullYear() === Number(match[1]) &&
      date.getMonth() === Number(match[2]) - 1 &&
      date.getDate() === Number(match[3])
    ) {
      return date;
    }
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function estimatedMinutes(task: Task): number {
  const minutes = Number(task.estimated_time);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

function formatMinutesWithHours(value: number | string | null | undefined): string {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes < 0) return '0分钟（0H）';
  const minuteText = Number(minutes.toFixed(2)).toLocaleString('zh-CN');
  const hourText = Number((minutes / 60).toFixed(2)).toLocaleString('zh-CN');
  return `${minuteText}分钟（${hourText}H）`;
}

function parseFixedOccurrenceTaskId(value: unknown) {
  const match = /^fixed:([^:]+):(\d{4}-\d{2}-\d{2})$/.exec(String(value || ''));
  return match ? { recordId: match[1], occurrenceDate: match[2] } : null;
}

function fixedFlowTaskMeta(task: Pick<Task, 'category' | 'canvas_data'>) {
  const activityTask = task.canvas_data?.activityTask;
  const fixedFlowId = String(activityTask?.fixedFlowId || '').trim();
  if (!fixedFlowId && task.category !== 'fixed_flow_task') return null;
  const step = String(activityTask?.fixedFlowStep || '').trim();
  const name = String(activityTask?.fixedFlowName || '').trim();
  return {
    label: step ? `固定流程 · 第 ${step} 步` : '固定流程',
    title: [name || '固定流程', step ? `第 ${step} 步` : ''].filter(Boolean).join('｜'),
  };
}

type DispatchSource =
  | 'today-due'
  | 'week-fill'
  | 'month-fill'
  | 'overdue-fill'
  | 'score'
  | 'week'
  | 'month'
  | 'overdue'
  | 'no-date'
  | 'fixed'
  | 'meeting';

interface SuggestedTask extends Task {
  suggestionType: 'today' | 'week' | 'month' | 'overdue' | 'selected' | 'noDate';
  dispatchSource?: DispatchSource;
  sourceRecordId?: string;
  occurrenceDate?: string;
  isMustDo: boolean;
  reason: string; // AI建议理由
  attention: string; // 注意问题
  solution: string; // 解决方向/办法
  order: number; // 建议顺序
  aiScore: number; // AI综合评分
  childTasks?: SuggestedTask[];
}

type ProgressTask = Task & { childTasks?: ProgressTask[] };

function clampTaskProgress(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, Math.round(parsed)));
}

function effectiveTaskProgress(task: ProgressTask): number {
  const children = task.childTasks || [];
  if (children.length === 0) return clampTaskProgress(task.progress);

  const childrenWithDuration = children.filter(child => estimatedMinutes(child) > 0);
  if (childrenWithDuration.length === children.length) {
    const totalMinutes = childrenWithDuration.reduce((sum, child) => sum + estimatedMinutes(child), 0);
    if (totalMinutes > 0) {
      return Math.round(childrenWithDuration.reduce(
        (sum, child) => sum + estimatedMinutes(child) * effectiveTaskProgress(child),
        0,
      ) / totalMinutes);
    }
  }

  return Math.round(children.reduce((sum, child) => sum + effectiveTaskProgress(child), 0) / children.length);
}

function originalEstimatedMinutes(task: ProgressTask): number {
  const ownMinutes = estimatedMinutes(task);
  if (ownMinutes > 0) return ownMinutes;
  return (task.childTasks || []).reduce((sum, child) => sum + originalEstimatedMinutes(child), 0);
}

function remainingEstimatedMinutes(task: ProgressTask): number {
  const children = task.childTasks || [];
  const childrenWithDuration = children.filter(child => originalEstimatedMinutes(child) > 0);
  if (childrenWithDuration.length > 0) {
    return childrenWithDuration.reduce(
      (sum, child) => sum + originalEstimatedMinutes(child) * (100 - effectiveTaskProgress(child)) / 100,
      0,
    );
  }
  const original = originalEstimatedMinutes(task);
  return original * (100 - effectiveTaskProgress(task)) / 100;
}

type ActivityTab = 'platformActivity' | 'activityVisual' | 'activityOperations';
type SuggestionTab =
  | 'today'
  | 'week'
  | 'month'
  | 'overdue'
  | 'noDate'
  | 'selected'
  | 'fixed'
  | 'visual'
  | 'dailyPatrol'
  | ActivityTab;
type PersistentBoardTab = 'visual' | ActivityTab;

const PERSISTENT_BOARD_TABS: PersistentBoardTab[] = [
  'visual',
  'platformActivity',
  'activityVisual',
  'activityOperations',
];

interface DailyPatrolTask {
  id: string;
  tableId: string;
  tableName: string;
  date: string;
  post: string;
  dimension: string;
  statement: string;
  content: string;
  note: string;
  owner: string;
  status: string;
  durationMinutes: number;
}

export default function AISuggestionsPage() {
  const { session, isLoading: authLoading } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [fixedDateWeights, setFixedDateWeights] = useState<any[]>([]);
  const [registrationDateWeights, setRegistrationDateWeights] = useState<any[]>([]);
  const [completionDateWeights, setCompletionDateWeights] = useState<any[]>([]);
  const [taskCycleWeights, setTaskCycleWeights] = useState<any[]>([]);
  const [delayWeights, setDelayWeights] = useState<any[]>([]);
  const [retentionDateWeights, setRetentionDateWeights] = useState<any[]>([]);
  const [dependencyUrgencyWeights, setDependencyUrgencyWeights] = useState<any[]>([]);
  const [estimatedTimeWeights, setEstimatedTimeWeights] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [activityOperationsExecutor, setActivityOperationsExecutor] = useState('');
  const [selectedExecutor, setSelectedExecutor] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('ai_selected_executor') || '';
    }
    return '';
  });
  const [selectedExecutorBytes, setSelectedExecutorBytes] = useState<number[] | null>(() => {
    if (typeof window !== 'undefined') {
      const bytes = localStorage.getItem('ai_selected_executor_bytes');
      if (bytes) {
        try {
          const parsed = JSON.parse(bytes);
          return parsed;
        } catch (e) {
          console.error('Failed to parse bytes:', e);
          return null;
        }
      }
    }
    return null;
  });

  useEffect(() => {
    if (activityOperationsExecutor || users.length === 0) return;
    const signedInId = normalizeId(session?.user?.id);
    const signedInUser = users.find((user) => normalizeId(user.id) === signedInId);
    setActivityOperationsExecutor(
      signedInUser ? normalizeId(signedInUser.id) : normalizeId(selectedExecutor) || '__all_operations__'
    );
  }, [activityOperationsExecutor, selectedExecutor, session?.user?.id, users]);
  const [suggestedTasks, setSuggestedTasks] = useState<SuggestedTask[]>([]);
  const [activeTab, setActiveTab] = useState<SuggestionTab>('today');
  const [mountedPersistentBoards, setMountedPersistentBoards] = useState<PersistentBoardTab[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [fixedDateReminders, setFixedDateReminders] = useState<SuggestedTask[]>([]); // 固定日期工作提醒
  const [fixedWorks, setFixedWorks] = useState<any[]>([]); // 固定工作数据
  const [meetingRegisters, setMeetingRegisters] = useState<any[]>([]); // 会议登记数据
  const [visualArrangements, setVisualArrangements] = useState<any[]>([]); // 视觉安排数据
  const [visualCardCount, setVisualCardCount] = useState(0); // 视觉安排卡片数量
  const [dailyPatrolTasks, setDailyPatrolTasks] = useState<DailyPatrolTask[]>([]); // 当天每日巡店任务
  const [expandedDailyPatrolStores, setExpandedDailyPatrolStores] = useState<Set<string>>(new Set());
  const [expandedFixedTaskIds, setExpandedFixedTaskIds] = useState<Set<string>>(new Set());
  const [showFixedFlowTasks, setShowFixedFlowTasks] = useState(false);
  const [collapsedProjectGroups, setCollapsedProjectGroups] = useState<Set<string>>(new Set());
  const [completionDateDrafts, setCompletionDateDrafts] = useState<Record<string, string>>({});
  const [savingCompletionDateIds, setSavingCompletionDateIds] = useState<Set<string>>(new Set());
  const [completionDateMessages, setCompletionDateMessages] = useState<Record<string, { type: 'success' | 'error'; text: string }>>({});
  const [savingPriorityIds, setSavingPriorityIds] = useState<Set<string>>(new Set());
  const [progressDrafts, setProgressDrafts] = useState<Record<string, number>>({});
  const [savingProgressIds, setSavingProgressIds] = useState<Set<string>>(new Set());
  const [isSavingSelectedTasks, setIsSavingSelectedTasks] = useState(false);
  const [savedTasks, setSavedTasks] = useState<SuggestedTask[]>([]); // 已保存的任务
  const savedTaskIdentityKey = useMemo(
    () => savedTasks.map(task => task.id).sort().join('|'),
    [savedTasks],
  );
  const [activePlan, setActivePlan] = useState<'A' | 'B'>('B'); // 当前生效的方案：A=评分制，B=智能分类制
  
  // 评分维度设置（百分比权重 0%-100%）- A方案使用
  const [scoreDimensions, setScoreDimensions] = useState({
    assigner: 10,         // 委派人权重百分比
    endDate: 24,          // 完成日期权重百分比（当前日期 vs 结束日期）
    taskCycle: 9,         // 任务周期权重百分比（结束日期 vs 登记日期）
    delay: 19,            // 延误权重百分比（延误日期）
    retention: 14,        // 滞留日期权重百分比（当前日期 vs 登记日期）
    dependencyUrgency: 14, // 被依赖任务紧急程度权重百分比
    estimatedTime: 5,     // 预估时间权重百分比（时间越短权重越高）
    priority: 4,          // 优先级权重百分比
  });

  useEffect(() => {
    if (authLoading) return;
    if (!session?.access_token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    void Promise.all([
      fetchTasks(),
      fetchUsers(),
      fetchSkills(),
      fetchFixedWorks(),
      fetchMeetingRegisters(),
      fetchVisualArrangements(),
    ]);
  }, [authLoading, session?.access_token]);

  useEffect(() => {
    setShowFixedFlowTasks(false);
    setMountedPersistentBoards(
      PERSISTENT_BOARD_TABS.includes(activeTab as PersistentBoardTab)
        ? [activeTab as PersistentBoardTab]
        : []
    );
  }, [activeTab]);

  // 当 selectedExecutor 变化时，重新加载视觉安排数据
  useEffect(() => {
    if (users.length > 0) {
      fetchVisualArrangements();
      fetchDailyPatrolTasks();
    }
  }, [selectedExecutor, users]);

  const fetchVisualArrangements = async () => {
    try {
      const today = new Date();
      const year = today.getFullYear();
      const month = today.getMonth() + 1;
      
      // 视觉安排直接按实际任务表读取，避免同步表的历史重复行造成重复推送。
      // 将 selectedExecutor（UUID）转换为 username
      let assigneeParam = '';
      if (selectedExecutor) {
        
        const user = users.find((u) => {
          let uid = u.id;
          if (Array.isArray(u.id)) {
            uid = bytesToUuid(u.id);
          }
          return uid === selectedExecutor;
        });
        
        
        if (user) {
          assigneeParam = `&assignee=${encodeURIComponent(user.username || user.display_name)}`;
        } else {
          console.warn('User not found for selectedExecutor:', selectedExecutor);
          // 临时修复：直接使用 selectedExecutor 作为 assignee
          assigneeParam = `&assignee=${encodeURIComponent(selectedExecutor)}`;
        }
      }
      const res = await fetch(`/api/visual-arrangements?year=${year}&month=${month}${assigneeParam}`, {
        headers: { 'x-session': session?.access_token || '' },
      });
      if (res.ok) {
        const data = await res.json();
        const rows = data.data || [];
        setVisualArrangements(rows);
        setVisualCardCount(data.totalCards ?? rows.length);
      }
    } catch (err) {
      console.error('Failed to fetch visual arrangements:', err);
    }
  };

  const fetchDailyPatrolTasks = async () => {
    if (!selectedExecutor) {
      setDailyPatrolTasks([]);
      return;
    }

    try {
      const today = new Date();
      const year = today.getFullYear();
      const month = today.getMonth() + 1;
      const day = today.getDate();
      const todayStr = [
        year,
        String(month).padStart(2, '0'),
        String(day).padStart(2, '0'),
      ].join('-');
      const selectedUser = users.find((user) => normalizeId(user.id) === normalizeId(selectedExecutor));
      const ownerCandidates = [
        selectedExecutor,
        selectedUser?.username,
        selectedUser?.display_name,
      ]
        .map((value) => normalizeId(value))
        .filter(Boolean);
      const matchesOwner = (value: unknown) => {
        const owner = normalizeId(value).replace(/[，,、;；|/\s]+/g, ' ');
        return Boolean(owner) && ownerCandidates.some((candidate) => (
          owner === candidate || owner.split(' ').includes(candidate) || owner.includes(candidate)
        ));
      };

      const response = await fetch(
        '/api/work-content-tables?list=1&year=' + year + '&month=' + month,
        { headers: { 'x-session': session?.access_token || '' } }
      );
      if (!response.ok) {
        setDailyPatrolTasks([]);
        return;
      }

      const result = await response.json();
      const patrolTasks: DailyPatrolTask[] = (result.data || []).flatMap((table: any) => {
        const fixedColumns = Array.isArray(table.fixed_columns) && table.fixed_columns.length > 0
          ? table.fixed_columns
          : [];
        const fixedColumnCount = fixedColumns.length > 0
          ? fixedColumns.length
          : 6;
        const durationColumn = fixedColumns.find((column: any) =>
          /^(用时|预计用时|预估用时|统计用时|时长)$/i.test(String(column?.label || '').trim())
        );
        const dateColumnIndex = fixedColumnCount + day - 1;
        const rows = Array.isArray(table.rows_data) ? table.rows_data : [];

        return rows.flatMap((row: Record<string, string>, rowIndex: number) => {
          const owner = row.owner || table.table_owner || '';
          if (!matchesOwner(owner)) return [];

          const legacyCellKey = rowIndex + ':' + dateColumnIndex;
          const datedCellKey = rowIndex + ':' + todayStr;
          const status = table.day_status?.[datedCellKey] || table.day_status?.[legacyCellKey] || '';
          return [{
            id: 'daily-patrol-' + table.id + '-' + rowIndex + '-' + todayStr,
            tableId: String(table.id),
            tableName: table.table_name || '未命名店铺',
            date: todayStr,
            post: row.post || '',
            dimension: row.dimension || '',
            statement: row.statement || '',
            content: row.content || '',
            note: table.day_data?.[datedCellKey] || table.day_data?.[legacyCellKey] || '',
            owner,
            status,
            durationMinutes: parseDurationMinutes(durationColumn ? row[durationColumn.key] : ''),
          }];
        });
      });

      setDailyPatrolTasks(patrolTasks);
    } catch (error) {
      console.error('Failed to fetch daily patrol tasks:', error);
      setDailyPatrolTasks([]);
    }
  };

  const autoSyncTasksToVisual = async (year: number, month: number) => {
    try {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      
      // 获取当前月的所有任务
      const res = await fetch(`/api/tasks?year=${year}&month=${month}`, {
        headers: { 'x-session': session?.access_token || '' },
      });
      
      if (!res.ok) return;
      
      const data = await res.json();
      const tasks = data.tasks || [];
      
      // 自动同步符合条件的任务
      for (const task of tasks) {
        const isUncompleted = task.status === '未开始' || task.status === '进行中';
        const isOverdue = task.status === '已延期';
        const isToday = task.date === todayStr;
        
        if (isUncompleted || isOverdue || isToday) {
          await fetch('/api/visual-arrangements/sync-task', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-session': session?.access_token || '',
            },
            body: JSON.stringify({
              year,
              month,
              task: {
                date: task.date,
                person: task.person,
                project: task.project,
                work: task.work,
                status: task.status,
                assignees: task.assignees || [],
              },
            }),
          });
        }
      }
    } catch (err) {
      console.error('Auto sync tasks failed:', err);
    }
  };

  const syncVisualTaskStatus = async (row: any, date: string, newStatus: string) => {
    try {
      // 解析内容获取任务信息
      const contentStr = row.day_data[date] as string;
      const parts = contentStr.split('-');
      const person = parts[0] || '';
      const project = parts[1] || '';
      const work = row.extra || parts.slice(2).join('-') || '';
      
      // 调用 API 更新任务状态
      const response = await fetch('/api/tasks/update-by-visual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({
          taskId: row.source_task_id,
          person,
          project,
          work,
          date,
          status: newStatus,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        alert(`状态已更新为"${newStatus}"`);
        // 重新加载视觉安排数据
        await fetchVisualArrangements();
      } else {
        alert(data.message || '状态更新失败');
      }
    } catch (error) {
      console.error('同步状态失败:', error);
      alert('状态更新失败');
    }
  };

  const fetchFixedWorks = async () => {
    try {
      const res = await fetch('/api/fixed-work', {
        headers: { 'x-session': session?.access_token || '' },
      });
      if (res.ok) {
        const data = await res.json();
        setFixedWorks(data.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch fixed works:', err);
    }
  };

  const fetchMeetingRegisters = async () => {
    try {
      const res = await fetch('/api/meeting-register', {
        headers: { 'x-session': session?.access_token || '' },
      });
      if (res.ok) {
        const data = await res.json();
        setMeetingRegisters(data.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch meeting registers:', err);
    }
  };

  const fetchSavedTasks = async (executorId: string, executorBytes?: number[] | null) => {
    if (!executorId) return;
    try {
      const params = new URLSearchParams({ executor_id: executorId });
      if (executorBytes) {
        params.set('executor_bytes', JSON.stringify(executorBytes));
      }
      const url = `/api/ai-suggestions/save?${params.toString()}`;
      const res = await fetch(url, {
        headers: { 'x-session': session?.access_token || '' },
      });
      if (res.ok) {
        const data = await res.json();
        // 将保存的任务转换为 SuggestedTask 格式，从 workflows 关联获取真实状态与估算时间
        const saved = (data.data || [])
          .filter((t: any) => (
            t.workflow_status !== 'completed'
            && t.workflow_status !== 'archived'
            && Number(t.workflow_progress || 0) < 100
          ))
          .map((t: any): SuggestedTask => {
          const fixedOccurrence = t.source === 'fixed' ? parseFixedOccurrenceTaskId(t.task_id) : null;
          return ({
          id: t.task_id,
          category: String(t.workflow_category || ''),
          name: t.workflow_name || t.task_name || '',
          project: t.project || '',
          brand: t.brand || '',
          platform: t.platform || '',
          department: '',
          assigner_id: t.workflow_assigner_id || '',
          executor_id: t.workflow_executor_id ?? t.fixed_executor ?? t.meeting_executor ?? executorId,
          executor_ids: Array.isArray(t.workflow_executor_ids) ? t.workflow_executor_ids : [],
          collaborator_ids: Array.isArray(t.workflow_collaborator_ids) ? t.workflow_collaborator_ids : [],
          collaborators: Array.isArray(t.workflow_collaborators) ? t.workflow_collaborators : [],
          content: t.workflow_description || t.workflow_content || t.content || '',
          notes: t.notes || '',
          start_date: '',
          end_date: t.workflow_end_date || '',
          estimated_time: t.source === 'fixed'
            ? (t.fixed_duration != null && Number(t.fixed_duration) > 0 ? Number(t.fixed_duration) : null)
            : (t.workflow_estimated_time != null ? Number(t.workflow_estimated_time) : null),
          progress: t.workflow_progress || 0,
          priority: (t.priority as 'high' | 'medium' | 'low') || 'medium',
          skill_id: '',
          assigner_priority_weight: null,
          fixed_date_weight_id: '',
          registration_date_weight_id: '',
          status: (t.workflow_status as 'draft' | 'active' | 'paused' | 'completed') || 'active',
          canvas_data: t.workflow_canvas_data && typeof t.workflow_canvas_data === 'object'
            ? t.workflow_canvas_data
            : null,
          actual_completion_dates: t.source === 'fixed'
            ? normalizeCompletionDates(t.fixed_actual_completion_dates || (t.fixed_actual_completion_date ? [t.fixed_actual_completion_date] : []))
            : [],
          suggestionType: 'selected' as const,
          dispatchSource: t.source === 'fixed' ? 'fixed' as const : t.source === 'meeting' ? 'meeting' as const : undefined,
          sourceRecordId: String(t.fixed_record_id || fixedOccurrence?.recordId || ''),
          occurrenceDate: String(t.fixed_occurrence_date || fixedOccurrence?.occurrenceDate || ''),
          fixedCycle: t.fixed_frequency === '每日' ? 'daily' as const : t.fixed_frequency === '每月' ? 'monthly' as const : t.source === 'fixed' ? 'weekly' as const : undefined,
          sourceLabel: t.source === 'meeting' ? '固定工作 · 会议'
            : t.source === 'fixed' ? (t.fixed_frequency === '每日' ? '固定工作 · 每日工作' : t.fixed_frequency === '每月' ? '固定工作 · 每月工作' : '固定工作 · 每周工作')
              : undefined,
          isMustDo: true,
          reason: '已保存的任务',
          attention: '已确认需要完成的任务',
          solution: '按计划执行，注意进度把控',
          order: 0,
          aiScore: 0,
        });
        });
        setSavedTasks(saved);
      }
    } catch (err) {
      console.error('Failed to fetch saved tasks:', err);
    }
  };

  const fetchTasks = async () => {
    try {
      const res = await fetch('/api/workflows?page=1&pageSize=1000&includeActivity=1', {
        headers: { 'x-session': session?.access_token || '' },
      });
      if (res.ok) {
        const data = await res.json();
        const rawTasks = data.workflows || [];
        const excludedProjectsFor = (workspaceCategory: 'activity_workspace' | 'daily_workspace') => {
          const workspaceRow = rawTasks
            .filter((row: any) => row?.category === workspaceCategory)
            .sort((left: any, right: any) => String(right?.updated_at || '').localeCompare(String(left?.updated_at || '')))[0];
          const workspace = workspaceRow?.canvas_data?.activityWorkspace || {};
          return new Set<string>([
            ...(Array.isArray(workspace.templateProjects) ? workspace.templateProjects : []),
            ...(Array.isArray(workspace.hiddenProjects) ? workspace.hiddenProjects : []),
            ...(Array.isArray(workspace.deletedProjects) ? workspace.deletedProjects : []),
          ].map((name: unknown) => String(name || '').trim()).filter(Boolean));
        };
        const excludedActivityProjects = excludedProjectsFor('activity_workspace');
        const excludedDailyProjects = excludedProjectsFor('daily_workspace');
        // 将工作内容统一映射到 content 字段（workflows 中可能为 description）
        const workflowTasks = rawTasks
          .filter((task: any) => {
            if (task.canvas_data?.activityTask?.templateOnly === true) return false;
            const project = String(task.canvas_data?.activityTask?.department || task.project || '').trim();
            if (task.category === 'activity' && excludedActivityProjects.has(project)) return false;
            if (task.category === 'daily_activity' && excludedDailyProjects.has(project)) return false;
            return true;
          })
          .map((t: any) => ({
            ...t,
            content: t.content || t.description || t.work_content || '',
          }));
        const platformActivityTasks = extractPlatformActivityTasks(rawTasks);
        const allTasks = [...workflowTasks, ...platformActivityTasks];
        setTasks(dedupeTasks(allTasks));
      }
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  // 从固定工作表和会议登记表中筛选今天星期几的任务（根据选中的执行人过滤）
  useEffect(() => {
    
    if ((fixedWorks.length > 0 || meetingRegisters.length > 0) && selectedExecutor) {
      const weekDays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      const today = new Date();
      const todayStr = fixedWorkDateKey(today);
      const todayWeekDay = weekDays[today.getDay()];
      
      // 获取选中执行人的名字
      const selectedUser = users.find((u) => {
        const userId = Array.isArray(u.id) ? bytesToUuid(u.id) : u.id;
        return userId === selectedExecutor;
      });
      const selectedUserName = selectedUser?.display_name || selectedUser?.username || '';
      const executorMatches = (value: unknown) => String(value || '').split(/[,，、;；\n]+/)
        .map(item => item.trim()).filter(Boolean)
        .some(item => item === selectedUserName || item.toLowerCase() === selectedUserName.toLowerCase());
      
      
      // 筛选固定日期为今天星期几 且 执行人匹配的固定工作
      const todayFixedWorks = fixedWorks
        .filter((work: any) => {
          const executorMatch = executorMatches(work.executor)
            || (Array.isArray(work.subtasks) && work.subtasks.some((subtask: any) => executorMatches(subtask.executor)));
          const reminderDay = work.reminder_date || work.day;
          const occurrenceDate = fixedWorkOccurrenceDate(work, today);
          // 本周期内到期但尚未完成的固定工作继续显示，避免隔天无法补做。
          const dayMatch = Boolean(occurrenceDate) && occurrenceDate <= todayStr;
          const unfinished = work.status !== '已完成' && work.status !== '取消';
          return dayMatch && executorMatch && unfinished;
        })
        .map((work): SuggestedTask => {
          const occurrenceDate = fixedWorkOccurrenceDate(work, today);
          const occurrenceId = `fixed:${work.id}:${occurrenceDate}`;
          const fixedCycle: 'daily' | 'weekly' | 'monthly' = work.frequency === '每日'
            ? 'daily' : work.frequency === '每月' ? 'monthly' : 'weekly';
          const sourceLabel = fixedCycle === 'daily' ? '固定工作 · 每日工作'
            : fixedCycle === 'monthly' ? '固定工作 · 每月工作' : '固定工作 · 每周工作';
          const childTasks = (Array.isArray(work.subtasks) ? work.subtasks : [])
            // 父任务与当前负责人相关时，完整带出其所有未完成子任务。
            // 子任务保留各自负责人，不能再按当前负责人二次过滤，否则跨负责人协作任务会“有展开按钮但没有内容”。
            .filter((subtask: any) => subtask.status !== '已完成' && subtask.status !== '取消')
            .map((subtask: any, subtaskIndex: number): SuggestedTask => ({
              id: `fixed-subtask:${work.id}:${subtask.id || subtaskIndex}:${occurrenceDate}`,
              category: 'fixed_work_subtask',
              name: subtask.task_name || `子任务 ${subtaskIndex + 1}`,
              project: work.project || '', brand: work.brand || '', platform: work.platform || '', department: '',
              assigner_id: work.assigner || '', executor_id: subtask.executor || work.executor || '', collaborators: [],
              content: subtask.work_content || '', notes: subtask.notes || '', start_date: '', end_date: '',
              estimated_time: Number(subtask.duration) > 0 ? Number(subtask.duration) : null,
              progress: subtask.status === '已完成' ? 100 : 0,
              priority: normalizeTaskPriority(work.priority), skill_id: '', assigner_priority_weight: null,
              fixed_date_weight_id: '', registration_date_weight_id: '',
              status: subtask.status === '已完成' ? 'completed' : subtask.status === '延期' ? 'paused' : subtask.status === '正常' ? 'draft' : 'active',
              actual_completion_dates: normalizeCompletionDates(subtask.actual_completion_dates || (subtask.actual_completion_date ? [subtask.actual_completion_date] : [])),
              suggestionType: 'today', dispatchSource: 'fixed', sourceRecordId: String(work.id), occurrenceDate,
              sourceLabel, fixedCycle, subtaskId: String(subtask.id || `subtask-${subtaskIndex + 1}`),
              isMustDo: false, reason: '每日工作子任务', attention: '按子任务分别完成并填写日期',
              solution: '逐项执行并记录实际完成日期', order: subtaskIndex + 1, aiScore: 0,
            }));
          return ({
          id: occurrenceId,
          name: work.task_name || '',
          project: work.project || '',
          brand: work.brand || '',
          platform: work.platform || '',
          department: '',
          assigner_id: work.assigner || '',
          executor_id: work.executor || '',
          collaborators: [],
          content: work.work_content || '',
          notes: work.notes || '',
          start_date: '',
          end_date: '',
          estimated_time: Number(work.duration) > 0 ? Number(work.duration) : null,
          progress: 0,
          priority: normalizeTaskPriority(work.priority),
          skill_id: '',
          assigner_priority_weight: null,
          fixed_date_weight_id: '',
          registration_date_weight_id: '',
          status: 'active' as const,
          actual_completion_dates: normalizeCompletionDates(work.actual_completion_dates || (work.actual_completion_date ? [work.actual_completion_date] : [])),
          suggestionType: 'today' as const,
          dispatchSource: 'fixed' as const,
          sourceRecordId: String(work.id),
          occurrenceDate,
          sourceLabel,
          fixedCycle,
          childTasks,
          isMustDo: savedTasks.some((task) => task.id === occurrenceId),
          reason: occurrenceDate < todayStr
            ? `固定工作逾期提醒：${occurrenceDate}`
            : `固定工作提醒：${work.reminder_date || work.day}`,
          attention: '周期性固定工作，注意按时完成',
          solution: '按照标准流程执行，保持工作质量',
          order: 0,
          aiScore: 0,
        });
        });
      
      // 筛选固定日期为今天星期几 且 执行人匹配的会议登记
      const todayMeetingRegisters = meetingRegisters
        .filter((meeting: any) => {
          const executorMatch = executorMatches(meeting.executor);
          const dayMatch = meeting.day === todayWeekDay;
          const unfinished = meeting.status !== '已完成' && meeting.status !== '取消';
          return dayMatch && executorMatch && unfinished;
        })
        .map((meeting): SuggestedTask => ({
          id: meeting.id,
          name: meeting.task_name || '',
          project: meeting.project || '',
          brand: meeting.brand || '',
          platform: meeting.platform || '',
          department: '',
          assigner_id: meeting.assigner || '',
          executor_id: meeting.executor || '',
          collaborators: [],
          content: meeting.work_content || '',
          notes: meeting.notes || '',
          start_date: '',
          end_date: '',
          estimated_time: Number(meeting.duration) > 0 ? Number(meeting.duration) : null,
          progress: 0,
          priority: normalizeTaskPriority(meeting.priority),
          skill_id: '',
          assigner_priority_weight: null,
          fixed_date_weight_id: '',
          registration_date_weight_id: '',
          status: meeting.status === '已完成' ? 'completed' as const
            : meeting.status === '延期' ? 'paused' as const
              : meeting.status === '正常' ? 'draft' as const : 'active' as const,
          actual_completion_dates: normalizeCompletionDates(meeting.actual_completion_dates || (meeting.actual_completion_date ? [meeting.actual_completion_date] : [])),
          suggestionType: 'today' as const,
          dispatchSource: 'meeting' as const,
          sourceRecordId: String(meeting.id),
          sourceLabel: '固定工作 · 会议',
          isMustDo: false,
          reason: `会议登记提醒：${meeting.day}`,
          attention: '周期性会议任务，注意按时参加',
          solution: '按照会议议程准备，保持会议质量',
          order: 0,
          aiScore: 0,
        }));
      
      setFixedDateReminders([...todayFixedWorks, ...todayMeetingRegisters]);
    } else {
      setFixedDateReminders([]);
    }
  }, [fixedWorks, meetingRegisters, selectedExecutor, users, savedTaskIdentityKey]);

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/users?page=1&pageSize=1000', {
        headers: { 'x-session': session?.access_token || '' },
      });
      if (res.ok) {
        const data = await res.json();
        const usersList = data.users || [];
        setUsers(usersList);
        // 如果有用户数据且未选择执行人，自动选择第一个用户并加载已保存任务
        if (usersList.length > 0 && !selectedExecutor) {
          const firstUser = usersList[0];
          let userId = firstUser.id;
          let userBytes = null;
          if (Array.isArray(firstUser.id)) {
            userId = bytesToUuid(firstUser.id);
            userBytes = firstUser.id;
          }
          setSelectedExecutor(userId);
          if (typeof window !== 'undefined') {
            localStorage.setItem('ai_selected_executor', userId);
          }
          setSelectedExecutorBytes(userBytes);
          if (typeof window !== 'undefined' && userBytes) {
            localStorage.setItem('ai_selected_executor_bytes', JSON.stringify(userBytes));
          }
          fetchSavedTasks(userId, userBytes);
        }
      }
    } catch (err) {
      console.error('Failed to fetch users:', err);
    }
  };

  // 当 selectedExecutor 有值时，加载已保存任务
  useEffect(() => {
    if (selectedExecutor && users.length > 0) {
      fetchSavedTasks(selectedExecutor, selectedExecutorBytes);
    }
  }, [selectedExecutor, users.length]);

  const fetchSkills = async () => {
    try {
      const res = await fetch('/api/work-data', {
        headers: { 'x-session': session?.access_token || '' },
      });
      if (res.ok) {
        const data = await res.json();
        setSkills(data.skills || []);
        setFixedDateWeights(data.fixedDateWeights || []);
        setRegistrationDateWeights(data.registrationDateWeights || []);
        setCompletionDateWeights(data.completionDateWeights || []);
        setTaskCycleWeights(data.taskCycleWeights || []);
        setDelayWeights(data.delayWeights || []);
        setRetentionDateWeights(data.retentionDateWeights || []);
        setDependencyUrgencyWeights(data.dependencyUrgencyWeights || []);
        setEstimatedTimeWeights(data.estimatedTimeWeights || []);
      }
    } catch (err) {
      console.error('Failed to fetch skills:', err);
    }
  };

  const generateSuggestion = (task: Task, type: 'today' | 'week' | 'month' | 'overdue' | 'noDate', order: number): string => {
    const reasons = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // AI综合评分
    if (task.aiScore !== undefined) {
      reasons.push(`【综合评分：${task.aiScore}分】`);
    }
    
    // 获取技能信息
    const skill = skills.find(s => s.id === task.skill_id);
    if (skill) {
      const weightText = skill.priority_weight !== null && skill.priority_weight !== undefined ? `权重${skill.priority_weight}` : '无权重';
      reasons.push(`技能：${skill.name}（${weightText}）`);
    }
    
    // 各维度得分明细（显示原始分×权重百分比）
    if (task.aiScore !== undefined) {
      const dimensionScores = [];
      
      // 委派人权重
      if (scoreDimensions.assigner > 0 && task.assigner_priority_weight) {
        const rawScore = task.assigner_priority_weight;
        const finalScore = Math.round(rawScore * (scoreDimensions.assigner / 100));
        dimensionScores.push(`委派人${rawScore}分×${scoreDimensions.assigner}%=${finalScore}分`);
      }
      
      // 完成日期权重
      if (scoreDimensions.endDate > 0 && task.end_date) {
        const endDate = new Date(task.end_date);
        const daysUntilEnd = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        const rawScore = daysUntilEnd === 0 ? 100 : daysUntilEnd > 0 ? Math.max(0, 100 - daysUntilEnd * 10) : 0;
        const finalScore = Math.round(rawScore * (scoreDimensions.endDate / 100));
        dimensionScores.push(`完成日期${rawScore}分×${scoreDimensions.endDate}%=${finalScore}分`);
      }
      
      // 任务周期权重（结束日期 vs 登记日期）
      if (scoreDimensions.taskCycle > 0 && task.end_date && task.start_date) {
        const endDate = new Date(task.end_date);
        const startDate = new Date(task.start_date);
        const cycleDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
        const matchedConfig = taskCycleWeights.find(c => {
          if (c.days_from !== null && c.days_to !== null) {
            return cycleDays >= c.days_from && cycleDays <= c.days_to;
          }
          return false;
        });
        const rawScore = matchedConfig?.weight_value ?? 0;
        const finalScore = Math.round(rawScore * (scoreDimensions.taskCycle / 100));
        dimensionScores.push(`任务周期${matchedConfig?.name || rawScore + '分'}×${scoreDimensions.taskCycle}%=${finalScore}分`);
      }
      
      // 延误权重
      if (scoreDimensions.delay > 0 && task.end_date) {
        const endDate = new Date(task.end_date);
        const delayDays = Math.ceil((today.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
        if (delayDays >= 0) {
          const matchedConfig = delayWeights.find(c => {
            if (c.days_from !== null && c.days_to !== null) {
              return delayDays >= c.days_from && delayDays <= c.days_to;
            }
            return false;
          });
          const rawScore = matchedConfig?.weight_value ?? 0;
          const finalScore = Math.round(rawScore * (scoreDimensions.delay / 100));
          dimensionScores.push(`延误${matchedConfig?.name || rawScore + '分'}×${scoreDimensions.delay}%=${finalScore}分`);
        }
      }
      
      // 滞留日期权重（当前日期 vs 登记日期）
      if (scoreDimensions.retention > 0 && task.start_date) {
        const startDate = new Date(task.start_date);
        const retentionDays = Math.ceil((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
        if (retentionDays >= 0) {
          const matchedConfig = retentionDateWeights.find(c => {
            if (c.days_from !== null && c.days_to !== null) {
              return retentionDays >= c.days_from && retentionDays <= c.days_to;
            }
            return false;
          });
          const rawScore = matchedConfig?.weight_value ?? 0;
          const finalScore = Math.round(rawScore * (scoreDimensions.retention / 100));
          dimensionScores.push(`滞留${matchedConfig?.name || rawScore + '分'}×${scoreDimensions.retention}%=${finalScore}分`);
        }
      }
      
      // 优先级权重
      if (scoreDimensions.priority > 0) {
        const priorityScores = { high: 100, medium: 70, low: 40 };
        const rawScore = priorityScores[task.priority] || 40;
        const finalScore = Math.round(rawScore * (scoreDimensions.priority / 100));
        dimensionScores.push(`优先级${rawScore}分×${scoreDimensions.priority}%=${finalScore}分`);
      }
      
      // 预估时间权重
      if (scoreDimensions.estimatedTime > 0 && task.estimated_time != null) {
        const minutes = Number(task.estimated_time);
        const matchedConfig = estimatedTimeWeights.find(c => {
          if (c.hours_from !== null && c.hours_to !== null) {
            return minutes >= c.hours_from && minutes < c.hours_to;
          }
          return false;
        });
        const rawScore = matchedConfig?.weight_value ?? 0;
        const finalScore = Math.round(rawScore * (scoreDimensions.estimatedTime / 100));
        dimensionScores.push(`预估时间${matchedConfig?.name || rawScore + '分'}×${scoreDimensions.estimatedTime}%=${finalScore}分`);
      }
      
      if (dimensionScores.length > 0) {
        reasons.push(`得分明细：${dimensionScores.join('、')}`);
      }
    }
    
    // 优先级理由
    if (task.priority === 'high') {
      reasons.push('高优先级任务');
    } else if (task.priority === 'medium') {
      reasons.push('中等优先级');
    } else {
      reasons.push('低优先级');
    }

    // 预估时间理由
    if (task.estimated_time) {
      reasons.push(`预估${formatMinutesWithHours(task.estimated_time)}`);
    }

    // 进度理由
    if (task.progress === 0) {
      reasons.push('尚未开始');
    } else if (task.progress < 50) {
      reasons.push(`进度${task.progress}%，需要加快推进`);
    } else if (task.progress < 100) {
      reasons.push(`进度${task.progress}%，接近完成`);
    }

    // 日期理由
    const endDate = task.end_date ? new Date(task.end_date) : null;
    
    if (type === 'overdue') {
      if (endDate) {
        const daysOverdue = Math.floor((today.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
        reasons.push(`已逾期${daysOverdue}天`);
      } else {
        reasons.push('已逾期');
      }
    } else if (type === 'today') {
      if (endDate && endDate.getTime() === today.getTime()) {
        reasons.push('今天到期');
      }
    } else if (type === 'week') {
      if (endDate) {
        const daysUntilEnd = Math.floor((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (daysUntilEnd <= 3) {
          reasons.push(`${daysUntilEnd}天后到期`);
        } else {
          reasons.push(`本周内到期`);
        }
      }
    } else if (type === 'month') {
      if (endDate) {
        const daysUntilEnd = Math.floor((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (daysUntilEnd <= 7) {
          reasons.push(`${daysUntilEnd}天后到期`);
        } else {
          reasons.push(`本月内到期`);
        }
      }
    }

    // 项目/品牌理由
    if (task.project) {
      reasons.push(`项目：${task.project}`);
    }
    if (task.brand) {
      reasons.push(`品牌：${task.brand}`);
    }

    return reasons.join('，');
  };

  // 生成注意问题
  const generateAttention = (task: Task, type: 'today' | 'week' | 'month' | 'overdue' | 'noDate'): string => {
    const attentions = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 逾期风险
    if (task.end_date) {
      const endDate = new Date(task.end_date);
      const daysUntilEnd = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysUntilEnd < 0) {
        attentions.push('已逾期，需立即处理');
      } else if (daysUntilEnd === 0) {
        attentions.push('今天截止，时间紧迫');
      } else if (daysUntilEnd <= 2) {
        attentions.push(`剩余${daysUntilEnd}天，注意时间分配`);
      }
    }

    // 进度风险
    if (task.progress === 0 && task.end_date) {
      const endDate = new Date(task.end_date);
      const daysUntilEnd = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysUntilEnd <= 3) {
        attentions.push('尚未开始，存在延期风险');
      }
    } else if (task.progress > 0 && task.progress < 50 && task.end_date) {
      const endDate = new Date(task.end_date);
      const daysUntilEnd = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysUntilEnd <= 2) {
        attentions.push('进度滞后，需加快节奏');
      }
    }

    // 优先级注意
    if (task.priority === 'high') {
      attentions.push('高优先级，优先保障资源');
    }

    // 协作注意
    if (task.collaborators && task.collaborators.length > 1) {
      attentions.push('多人协作，注意沟通同步');
    }

    // 技能匹配
    const skill = skills.find(s => s.id === task.skill_id);
    if (skill && skill.priority_weight !== null && skill.priority_weight < 30) {
      attentions.push('技能权重较低，可能需要额外支持');
    }

    return attentions.length > 0 ? attentions.join('；') : '暂无特别注意事项';
  };

  // 生成解决方向/办法
  const generateSolution = (task: Task, type: 'today' | 'week' | 'month' | 'overdue' | 'noDate'): string => {
    const solutions = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 时间管理建议
    if (task.end_date) {
      const endDate = new Date(task.end_date);
      const daysUntilEnd = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysUntilEnd < 0) {
        solutions.push('立即与相关方沟通，评估延期影响并制定补救计划');
      } else if (daysUntilEnd <= 2) {
        solutions.push('集中时间优先处理，必要时申请资源支持');
      } else if (daysUntilEnd <= 7) {
        solutions.push('制定每日进度目标，确保按时完成');
      } else {
        solutions.push('按正常节奏推进，定期检查进度');
      }
    }

    // 进度建议
    if (task.progress === 0) {
      solutions.push('尽快启动，先完成核心部分');
    } else if (task.progress < 30) {
      solutions.push('分解任务，逐个击破关键节点');
    } else if (task.progress < 70) {
      solutions.push('保持当前节奏，注意质量控制');
    } else if (task.progress < 100) {
      solutions.push('收尾阶段，注意细节和验收标准');
    }

    // 优先级建议
    if (task.priority === 'high') {
      solutions.push('优先安排时间段，避免被打断');
    } else if (task.priority === 'low') {
      solutions.push('利用碎片时间处理，或委托他人');
    }

    // 协作建议
    if (task.collaborators && task.collaborators.length > 1) {
      solutions.push('建立沟通机制，定期同步进展');
    }

    // 技能建议
    const skill = skills.find(s => s.id === task.skill_id);
    if (skill) {
      if (skill.priority_weight !== null && skill.priority_weight < 30) {
        solutions.push(`可寻求${skill.name}方面的专家支持`);
      } else {
        solutions.push(`发挥${skill.name}技能优势`);
      }
    }

    // 依赖建议
    return solutions.length > 0 ? solutions.join('；') : '按常规流程推进即可';
  };

  useEffect(() => {
    if (!selectedExecutor) {
      setSuggestedTasks([]);
      return;
    }

    // 计算本周范围（自然周：周一到周日）
    const today = new Date();
    today.setHours(0, 0, 0, 0); // 设置为当天0点，避免时间比较问题
    const dayOfWeek = today.getDay(); // 0=周日, 1=周一, ..., 6=周六
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek; // 周日特殊处理
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() + mondayOffset);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    // 计算本月范围（自然月：1号到月底）
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    monthEnd.setHours(23, 59, 59, 999);

    const selectedUserForFilter = users.find(user => normalizeId(user.id) === normalizeId(selectedExecutor));
    const selectedExecutorCandidates = new Set([
      normalizeId(selectedExecutor),
      normalizeId(selectedUserForFilter?.username),
      normalizeId(selectedUserForFilter?.display_name),
    ].filter(Boolean));

    const executorTasks = dedupeTasks(tasks.filter((t) => {
      // 如果没有选中执行人，不返回任何任务
      if (!selectedExecutor) return false;
      
      // 只保留活跃状态的任务（排除已完成和已归档）
      if (isCompletedTask(t)) return false;

      // S级活动、每日巡事有各自独立板块，不参与普通建议的每日时长分配和延期分类。
      if (['activity', 'daily_activity', 'activity_schedule'].includes(String(t.category || ''))) return false;
      
      // 同时兼容 UUID 字符串、bytea 数组和旧 Buffer 结构。
      const executorIds = [
        t.executor_id,
        ...(Array.isArray(t.executor_ids) ? t.executor_ids : []),
        t.executor?.id,
        t.executor?.username,
        t.executor?.display_name,
        ...(t.executors || []).flatMap(executor => [executor.id, executor.username, executor.display_name]),
      ].map(normalizeId).filter(Boolean);
      
      // 如果两个字段都为空，不匹配
      if (executorIds.length === 0) {
        return false;
      }

      const match = executorIds.some(id => selectedExecutorCandidates.has(id));
      
      return match;
    }));

    // 先计算所有任务的AI综合评分
    const calculateScore = (task: Task): number => {
      let score = 0;
      
      // 1. 委派人权重分（0-99）× 权重百分比
      if (scoreDimensions.assigner > 0) {
        const rawScore = task.assigner_priority_weight ?? 50; // 未填写默认50分
        score += Math.round(rawScore * (scoreDimensions.assigner / 100));
      }
      
      // 2. 完成日期权重分（当前日期 vs 结束日期）× 权重百分比
      // 从工作资料 - 完成日期配置中读取
      if (scoreDimensions.endDate > 0) {
        const endDate = task.end_date ? new Date(task.end_date) : null;
        if (endDate) {
          const daysUntilEnd = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          // 查找匹配的配置
          const matchedConfig = completionDateWeights.find(c => {
            if (c.days_from !== null && c.days_to !== null) {
              return daysUntilEnd >= c.days_from && daysUntilEnd <= c.days_to;
            }
            return false;
          });
          const rawScore = matchedConfig?.weight_value ?? 50; // 未匹配默认50分
          score += Math.round(rawScore * (scoreDimensions.endDate / 100));
        } else {
          // 未填写结束日期，给默认50分
          score += Math.round(50 * (scoreDimensions.endDate / 100));
        }
      }
      
      // 3. 任务周期权重分（结束日期 vs 登记日期）× 权重百分比
      // 从工作资料 - 任务周期配置中读取
      if (scoreDimensions.taskCycle > 0) {
        const endDate = task.end_date ? new Date(task.end_date) : null;
        const startDate = task.start_date ? new Date(task.start_date) : null;
        if (endDate && startDate) {
          const cycleDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
          // 查找匹配的配置
          const matchedConfig = taskCycleWeights.find(c => {
            if (c.days_from !== null && c.days_to !== null) {
              return cycleDays >= c.days_from && cycleDays <= c.days_to;
            }
            return false;
          });
          const rawScore = matchedConfig?.weight_value ?? 50; // 未匹配默认50分
          score += Math.round(rawScore * (scoreDimensions.taskCycle / 100));
        } else {
          // 未填写日期，给默认50分
          score += Math.round(50 * (scoreDimensions.taskCycle / 100));
        }
      }
      
      // 4. 延误权重分（延误日期）× 权重百分比
      // 从工作资料 - 延误权重配置中读取
      if (scoreDimensions.delay > 0) {
        const endDate = task.end_date ? new Date(task.end_date) : null;
        if (endDate) {
          const delayDays = Math.ceil((today.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
          if (delayDays >= 0) {
            // 查找匹配的配置
            const matchedConfig = delayWeights.find(c => {
              if (c.days_from !== null && c.days_to !== null) {
                return delayDays >= c.days_from && delayDays <= c.days_to;
              }
              return false;
            });
            const rawScore = matchedConfig?.weight_value ?? 50; // 未匹配默认50分
            score += Math.round(rawScore * (scoreDimensions.delay / 100));
          } else {
            // 未延误，给默认50分
            score += Math.round(50 * (scoreDimensions.delay / 100));
          }
        } else {
          // 未填写结束日期，给默认50分
          score += Math.round(50 * (scoreDimensions.delay / 100));
        }
      }
      
      // 5. 滞留日期权重分（当前日期 vs 登记日期）× 权重百分比
      // 从工作资料 - 滞留日期权重配置中读取
      if (scoreDimensions.retention > 0) {
        const startDate = task.start_date ? new Date(task.start_date) : null;
        if (startDate) {
          const retentionDays = Math.ceil((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
          if (retentionDays >= 0) {
            // 查找匹配的配置
            const matchedConfig = retentionDateWeights.find(c => {
              if (c.days_from !== null && c.days_to !== null) {
                return retentionDays >= c.days_from && retentionDays <= c.days_to;
              }
              return false;
            });
            const rawScore = matchedConfig?.weight_value ?? 50; // 未匹配默认50分
            score += Math.round(rawScore * (scoreDimensions.retention / 100));
          } else {
            // 未滞留，给默认50分
            score += Math.round(50 * (scoreDimensions.retention / 100));
          }
        } else {
          // 未填写登记日期，给默认50分
          score += Math.round(50 * (scoreDimensions.retention / 100));
        }
      }
      
      // 6. 优先级权重分（高=100，中=70，低=40）× 权重百分比
      if (scoreDimensions.priority > 0) {
        const priorityScores = { high: 100, medium: 70, low: 40 };
        const rawScore = priorityScores[task.priority] ?? 50; // 未填写默认50分
        score += Math.round(rawScore * (scoreDimensions.priority / 100));
      }
      
      // 7. 预估时间权重分（时间越短权重越高）× 权重百分比
      // 从工作资料 - 预估时间配置中读取
      if (scoreDimensions.estimatedTime > 0) {
        if (task.estimated_time != null) {
          const minutes = Number(task.estimated_time);
          // 查找匹配的配置
          const matchedConfig = estimatedTimeWeights.find(c => {
            if (c.hours_from !== null && c.hours_to !== null) {
              return minutes >= c.hours_from && minutes < c.hours_to;
            }
            return false;
          });
          const rawScore = matchedConfig?.weight_value ?? 50; // 未匹配默认50分
          score += Math.round(rawScore * (scoreDimensions.estimatedTime / 100));
        } else {
          // 未填写预估时间，给默认50分
          score += Math.round(50 * (scoreDimensions.estimatedTime / 100));
        }
      }
      
      return score;
    };

    const suggested: SuggestedTask[] = [];
    const todaySuggestions: SuggestedTask[] = [];
    const weekSuggestions: SuggestedTask[] = [];
    const monthSuggestions: SuggestedTask[] = [];
    const overdueSuggestions: SuggestedTask[] = [];
    const noDateSuggestions: SuggestedTask[] = []; // 无时间任务

    // “品牌方/小二”既可能写在姓名，也可能写在角色中；关联对象和用户列表都要识别。
    const getTaskAssigner = (task: Task) => {
      const assignerId = normalizeId(task.assigner_id || task.assigner?.id);
      return users.find((user) => normalizeId(user.id) === assignerId);
    };

    const getRoleText = (user: User | undefined) => {
      if (!user?.roles) return '';
      const roles = Array.isArray(user.roles) ? user.roles : [user.roles];
      return roles.map(role => `${role.display_name || ''} ${role.name || ''}`).join(' ');
    };

    const isBrandOrXiaoer = (task: Task) => {
      const user = getTaskAssigner(task);
      const text = [
        task.assigner?.display_name,
        task.assigner?.username,
        user?.display_name,
        user?.username,
        getRoleText(user),
      ].filter(Boolean).join(' ');
      return text.includes('品牌方') || text.includes('小二');
    };

    const compareBrandThenTime = (a: Task, b: Task) => {
      const brandDifference = Number(isBrandOrXiaoer(b)) - Number(isBrandOrXiaoer(a));
      if (brandDifference !== 0) return brandDifference;

      const timeDifference = estimatedMinutes(a) - estimatedMinutes(b);
      if (timeDifference !== 0) return timeDifference;

      const aDate = parseCalendarDate(a.end_date)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bDate = parseCalendarDate(b.end_date)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      if (aDate !== bDate) return aDate - bDate;
      return (a.name || '').localeCompare(b.name || '', 'zh-CN');
    };

    // A方案分类逻辑（评分制）
    if (activePlan === 'A') {
      executorTasks.forEach((task) => {
        if (isCompletedTask(task)) return;
        
        const score = calculateScore(task);
        const suggestionType = score >= 70 ? 'today' : score >= 40 ? 'week' : 'month';
        
        const suggestedTask: SuggestedTask = {
          ...task,
          suggestionType: suggestionType as any,
          dispatchSource: suggestionType === 'today' ? 'score' : suggestionType === 'week' ? 'week' : 'month',
          isMustDo: false,
          reason: generateSuggestion(task, suggestionType as any, 0),
          attention: generateAttention(task, suggestionType as any),
          solution: generateSolution(task, suggestionType as any),
          order: 0,
          aiScore: score,
        };
        
        if (suggestionType === 'today') todaySuggestions.push(suggestedTask);
        else if (suggestionType === 'week') weekSuggestions.push(suggestedTask);
        else monthSuggestions.push(suggestedTask);
      });
      
      // 按AI评分排序
      todaySuggestions.sort((a, b) => b.aiScore - a.aiScore);
      weekSuggestions.sort((a, b) => b.aiScore - a.aiScore);
      monthSuggestions.sort((a, b) => b.aiScore - a.aiScore);
      
      // 设置序号
      todaySuggestions.forEach((t, i) => t.order = i + 1);
      weekSuggestions.forEach((t, i) => t.order = i + 1);
      monthSuggestions.forEach((t, i) => t.order = i + 1);
    }
    // B方案分类逻辑（智能分类制）
    else {
      const remainingTasks: Task[] = [];

      const toSuggestion = (
        task: Task,
        suggestionType: 'today' | 'week' | 'month' | 'overdue' | 'noDate',
        order: number,
        dispatchSource?: DispatchSource,
      ): SuggestedTask => ({
        ...task,
        suggestionType,
        dispatchSource: dispatchSource
          || (suggestionType === 'week' ? 'week'
            : suggestionType === 'month' ? 'month'
            : suggestionType === 'overdue' ? 'overdue'
            : suggestionType === 'noDate' ? 'no-date'
            : undefined),
        isMustDo: false,
        reason: generateSuggestion(task, suggestionType, order),
        attention: generateAttention(task, suggestionType),
        solution: generateSolution(task, suggestionType),
        order,
        aiScore: 0,
      });

      // 分类优先级：已过期先进入延期；其余无日期或0分钟进入无时间。
      executorTasks.forEach((task) => {
        const endDate = parseCalendarDate(task.end_date);
        if (endDate && endDate.getTime() < today.getTime()) {
          overdueSuggestions.push(toSuggestion(task, 'overdue', 0));
        } else if (!endDate || estimatedMinutes(task) === 0) {
          noDateSuggestions.push(toSuggestion(task, 'noDate', 0));
        } else {
          remainingTasks.push(task);
        }
      });

      // 当天建议严格不超过390分钟：今天到期 → 本周 → 本月 → 延期未完成。
      let totalMinutes = 0;
      const todayTaskIds = new Set<string>();
      const todayTaskSources = new Map<string, DispatchSource>();
      const addUntilDailyLimit = (
        candidates: Task[],
        dispatchSource: DispatchSource,
        compare: (a: Task, b: Task) => number = compareBrandThenTime,
      ) => {
        for (const task of [...candidates].sort(compare)) {
          const minutes = estimatedMinutes(task);
          if (minutes > 0 && totalMinutes + minutes <= DAILY_SUGGESTION_MINUTES + Number.EPSILON) {
            todayTaskIds.add(task.id);
            todayTaskSources.set(task.id, dispatchSource);
            totalMinutes += minutes;
          }
        }
      };

      const dueToday = remainingTasks.filter(task => (
        parseCalendarDate(task.end_date)?.getTime() === today.getTime()
      ));
      addUntilDailyLimit(dueToday, 'today-due');

      const dueThisWeek = remainingTasks.filter(task => {
        if (todayTaskIds.has(task.id)) return false;
        const endDate = parseCalendarDate(task.end_date);
        return Boolean(endDate && endDate >= weekStart && endDate <= weekEnd);
      });
      if (totalMinutes < DAILY_SUGGESTION_MINUTES) addUntilDailyLimit(dueThisWeek, 'week-fill');

      const dueThisMonth = remainingTasks.filter(task => {
        if (todayTaskIds.has(task.id)) return false;
        const endDate = parseCalendarDate(task.end_date);
        return Boolean(endDate && endDate >= monthStart && endDate <= monthEnd);
      });
      if (totalMinutes < DAILY_SUGGESTION_MINUTES) addUntilDailyLimit(dueThisMonth, 'month-fill');

      const compareOverdue = (a: Task, b: Task) => {
        const aEndDate = parseCalendarDate(a.end_date)?.getTime() ?? today.getTime();
        const bEndDate = parseCalendarDate(b.end_date)?.getTime() ?? today.getTime();
        const aDelayDays = Math.floor((today.getTime() - aEndDate) / DAY_IN_MS);
        const bDelayDays = Math.floor((today.getTime() - bEndDate) / DAY_IN_MS);
        return bDelayDays - aDelayDays || compareBrandThenTime(a, b);
      };
      const promotedOverdueIds = new Set<string>();
      if (totalMinutes < DAILY_SUGGESTION_MINUTES) {
        for (const task of [...overdueSuggestions].sort(compareOverdue)) {
          const minutes = estimatedMinutes(task);
          if (minutes > 0 && totalMinutes + minutes <= DAILY_SUGGESTION_MINUTES + Number.EPSILON) {
            promotedOverdueIds.add(task.id);
            totalMinutes += minutes;
          }
        }
      }

      remainingTasks
        .filter(task => todayTaskIds.has(task.id))
        .sort(compareBrandThenTime)
        .forEach((task, index) => todaySuggestions.push(toSuggestion(task, 'today', index + 1, todayTaskSources.get(task.id))));
      [...overdueSuggestions]
        .filter(task => promotedOverdueIds.has(task.id))
        .sort(compareOverdue)
        .forEach((task) => {
          const promoted = toSuggestion(task, 'overdue', todaySuggestions.length + 1, 'overdue-fill');
          todaySuggestions.push({ ...promoted, suggestionType: 'today' });
        });
      // 未被当天建议选中的本周任务保留在周建议。
      const weekTaskIds = new Set<string>();
      remainingTasks
        .filter(task => {
          if (todayTaskIds.has(task.id)) return false;
          const endDate = parseCalendarDate(task.end_date);
          return Boolean(endDate && endDate >= weekStart && endDate <= weekEnd);
        })
        .sort(compareBrandThenTime)
        .forEach((task, index) => {
          weekTaskIds.add(task.id);
          weekSuggestions.push(toSuggestion(task, 'week', index + 1));
        });

      // 月建议采用自然月范围，并排除已归入当天/周建议的任务。
      remainingTasks
        .filter(task => {
          if (todayTaskIds.has(task.id) || weekTaskIds.has(task.id)) return false;
          const endDate = parseCalendarDate(task.end_date);
          return Boolean(endDate && endDate >= monthStart && endDate <= monthEnd);
        })
        .sort(compareBrandThenTime)
        .forEach((task, index) => monthSuggestions.push(toSuggestion(task, 'month', index + 1)));

      // 延期：延误天数多优先；同天数再按品牌方/小二及预估时间排序。
      overdueSuggestions.sort(compareOverdue);

      // 无时间及其他Tab也使用统一排序，保证品牌方/小二始终优先。
      noDateSuggestions.sort(compareBrandThenTime);
      overdueSuggestions.forEach((task, index) => { task.order = index + 1; });
      noDateSuggestions.forEach((task, index) => { task.order = index + 1; });
    } // B方案结束

    // 合并所有建议
    // 每个分类内部去重；同一延期任务即使被补入当天建议，也必须继续保留在延期任务中。
    const allSuggestions = [
      ...dedupeTasks(todaySuggestions),
      ...dedupeTasks(weekSuggestions),
      ...dedupeTasks(monthSuggestions),
      ...dedupeTasks(overdueSuggestions),
      ...dedupeTasks(noDateSuggestions),
    ];

    // 为勾选的任务创建副本，同步到"当天已选"Tab（保留在原Tab）
    const selectedTasks = allSuggestions
      .filter((t) => t.isMustDo)
      .map((t) => ({ ...t, suggestionType: 'selected' as const }));
    
    setSuggestedTasks([...allSuggestions, ...selectedTasks]);

    // AI 功能已暂停
    // generateAISuggestions(allTasks);
  }, [selectedExecutor, tasks, users, activePlan, scoreDimensions, completionDateWeights, taskCycleWeights, delayWeights, retentionDateWeights, dependencyUrgencyWeights, estimatedTimeWeights]);

  // 生成 AI 个性化建议（已暂停）
  const generateAISuggestions = async (allTasks: Task[]) => {
    if (!selectedExecutor || allTasks.length === 0) return;

    try {
      // 准备任务数据（只发送必要的字段）
      const tasksData = allTasks.map((t) => ({
        id: t.id,
        name: t.name,
        project: t.project,
        brand: t.brand,
        platform: t.platform,
        content: t.content,
        start_date: t.start_date,
        end_date: t.end_date,
        priority: t.priority,
      }));


      const response = await fetch('/api/ai-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tasks: tasksData,
          executor: users.find((u) => u.id === selectedExecutor)?.name || selectedExecutor,
        }),
      });

      if (!response.ok) {
        console.error('AI 建议生成失败');
        return;
      }

      const data = await response.json();
      const suggestions = data.suggestions || [];


      // 更新任务建议 - 根据任务来源更新不同的数组
      // 更新 suggestedTasks（普通建议任务）
      setSuggestedTasks((prev) =>
        prev.map((task) => {
          const taskIndex = allTasks.findIndex((t) => t.id === task.id);
          const suggestion = suggestions.find((s: any) => s.taskIndex === taskIndex);
          if (suggestion) {
            return {
              ...task,
              reason: suggestion.reason || task.reason,
              attention: suggestion.warning || task.attention,
              solution: suggestion.solution || task.solution,
            };
          }
          return task;
        })
      );

      // 更新 fixedDateReminders（固定工作和会议登记任务）
      setFixedDateReminders((prev) =>
        prev.map((task) => {
          const taskIndex = allTasks.findIndex((t) => t.id === task.id);
          const suggestion = suggestions.find((s: any) => s.taskIndex === taskIndex);
          if (suggestion) {
            return {
              ...task,
              reason: suggestion.reason || task.reason,
              attention: suggestion.warning || task.attention,
              solution: suggestion.solution || task.solution,
            };
          }
          return task;
        })
      );

      // 更新 savedTasks（当天已选任务）
      setSavedTasks((prev) =>
        prev.map((task) => {
          const taskIndex = allTasks.findIndex((t) => t.id === task.id);
          const suggestion = suggestions.find((s: any) => s.taskIndex === taskIndex);
          if (suggestion) {
            return {
              ...task,
              reason: suggestion.reason || task.reason,
              attention: suggestion.warning || task.attention,
              solution: suggestion.solution || task.solution,
            };
          }
          return task;
        })
      );
    } catch (error) {
      console.error('调用 AI 建议 API 失败:', error);
    }
  };

  // 从当天已选列表中移除任务
  const removeFromSelected = (taskId: string) => {
    setSavedTasks((prev) => prev.filter((t) => t.id !== taskId));
    setFixedDateReminders((prev) =>
      prev.map((t) => t.id === taskId ? { ...t, isMustDo: false } : t)
    );
    setSuggestedTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, isMustDo: false } : t));
  };

  const updateCompletionDatesInState = (taskId: string, dates: string[], canvasData?: Record<string, any> | null) => {
    const applyDates = <T extends Task,>(task: T): T => task.id === taskId
      ? { ...task, actual_completion_dates: dates, ...(canvasData !== undefined ? { canvas_data: canvasData } : {}) }
      : task;
    const applySuggestedDates = (task: SuggestedTask): SuggestedTask => ({
      ...applyDates(task),
      childTasks: task.childTasks?.map(child => applySuggestedDates(child)),
    });
    setTasks((current) => current.map(applyDates));
    setSuggestedTasks((current) => current.map(applySuggestedDates));
    setSavedTasks((current) => current.map(applySuggestedDates));
    setFixedDateReminders((current) => current.map(applySuggestedDates));
  };

  const refreshActivityWorkbenchFrames = async (workspace: 'activity' | 'daily' = 'activity') => {
    try {
      const suffix = workspace === 'daily' ? '?workspace=daily' : '';
      const response = await fetch(`/api/activity-workbench${suffix}`, {
        headers: { 'x-session': session?.access_token || '' },
        cache: 'no-store',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result?.state) return;
      window.dispatchEvent(new CustomEvent('activity-workbench-state-updated', {
        detail: { workspace, state: result.state, source: 'ai-suggestions-task-cards' },
      }));
    } catch (error) {
      console.warn('活动板块刷新失败，可手动刷新查看最新数据', error);
    }
  };

  const persistVirtualActivityTask = async (
    task: Task,
    updates: { completionDates?: string[]; status?: Task['status']; priority?: Task['priority']; progress?: number },
  ) => {
    const target = task.canvas_data?.activityVirtual as ActivityVirtualTarget | undefined;
    if (!target) return false;

    const loadResponse = await fetch('/api/activity-workbench', {
      headers: { 'x-session': session?.access_token || '' },
      cache: 'no-store',
    });
    const loadResult = await loadResponse.json().catch(() => ({}));
    if (!loadResponse.ok || !loadResult?.state) throw new Error(loadResult.error || '活动数据读取失败');

    const nextState = structuredClone(loadResult.state);
    const schedules = Array.isArray(nextState?.activity?.platformSchedules)
      ? nextState.activity.platformSchedules
      : [];
    const schedule = schedules.find((item: any) => String(item.id) === target.scheduleId);
    if (!schedule) throw new Error('对应的平台活动已经变更，请刷新后重试');

    let source: any = schedule;
    if (target.type === 'milestone') {
      source = Array.isArray(schedule.milestones) ? schedule.milestones[target.nodeIndex ?? -1] : null;
    } else if (target.type === 'cell') {
      const matrix = nextState?.activity?.storeExecution?.matrices?.[target.scheduleId];
      const rows = Array.isArray(matrix?.rows) ? matrix.rows : [];
      const row = rows.find((item: any) => String(item.id || '') === String(target.rowId || ''))
        || rows[target.rowIndex ?? -1];
      source = row?.cells?.[String(target.dimensionId || '')];
    }
    if (!source) throw new Error('对应的活动任务已经变更，请刷新后重试');

    if (updates.completionDates) source.actualCompletionDates = normalizeCompletionDates(updates.completionDates);
    if (updates.status) {
      const statusLabel: Record<Task['status'], string> = {
        draft: '未进行',
        active: '进行中',
        paused: '已暂停',
        completed: '已完成',
        archived: '已完成',
      };
      source.status = statusLabel[updates.status];
    }
    if (updates.priority) {
      source.priority = updates.priority === 'high' ? '高' : updates.priority === 'low' ? '低' : '中';
    }
    if (updates.progress != null) source.progress = clampTaskProgress(updates.progress);

    const saveResponse = await fetch('/api/activity-workbench', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-session': session?.access_token || '',
      },
      body: JSON.stringify({
        state: nextState,
        scope: 'workspace',
        ...(target.type === 'cell' ? { workspaceSection: 'storeExecution' } : {}),
      }),
    });
    const saveResult = await saveResponse.json().catch(() => ({}));
    if (!saveResponse.ok) throw new Error(saveResult.error || '活动数据保存失败');

    window.dispatchEvent(new CustomEvent('activity-workbench-state-updated', {
      detail: { workspace: 'activity', state: nextState, source: 'ai-suggestions-task-cards' },
    }));
    return true;
  };

  const persistActualCompletionDates = async (task: Task, dates: string[]): Promise<boolean> => {
    const nextDates = normalizeCompletionDates(dates);
    const sourceTask = tasks.find(item => item.id === task.id) || task;
    const sourceCanvas = sourceTask.canvas_data && typeof sourceTask.canvas_data === 'object'
      ? sourceTask.canvas_data
      : {};
    const nextCanvas = {
      ...sourceCanvas,
      actualCompletionDates: nextDates,
      ...(sourceCanvas.activityTask && typeof sourceCanvas.activityTask === 'object'
        ? { activityTask: { ...sourceCanvas.activityTask, actualCompletionDates: nextDates } }
        : {}),
    };

    updateCompletionDatesInState(task.id, nextDates, nextCanvas);

    if (sourceTask.dispatchSource === 'fixed' && sourceTask.sourceRecordId) {
      try {
        const statusLabel = sourceTask.status === 'completed' ? '已完成'
          : sourceTask.status === 'paused' ? '延期'
            : sourceTask.status === 'draft' ? '正常' : '进行中';
        const response = await fetch('/api/fixed-work', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({
            id: sourceTask.sourceRecordId,
            occurrence_id: sourceTask.id,
            subtask_id: sourceTask.subtaskId,
            status: statusLabel,
            actual_completion_dates: nextDates,
            actual_completion_date: nextDates.at(-1) || '',
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '固定工作实际完成日期保存失败');
        await fetchFixedWorks();
        return true;
      } catch (error) {
        alert(error instanceof Error ? error.message : '固定工作实际完成日期保存失败');
        await fetchFixedWorks();
        return false;
      }
    }

    if (sourceTask.dispatchSource === 'meeting' && sourceTask.sourceRecordId) {
      try {
        const response = await fetch('/api/meeting-register', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({
            id: sourceTask.sourceRecordId,
            actual_completion_dates: nextDates,
            actual_completion_date: nextDates.at(-1) || '',
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '会议实际完成日期保存失败');
        await fetchMeetingRegisters();
        return true;
      } catch (error) {
        alert(error instanceof Error ? error.message : '会议实际完成日期保存失败');
        await fetchMeetingRegisters();
        return false;
      }
    }

    if (sourceCanvas.activityVirtual) {
      try {
        await persistVirtualActivityTask(sourceTask, { completionDates: nextDates });
        return true;
      } catch (error) {
        console.error('平台活动实际完成日期保存失败:', error);
        alert(error instanceof Error ? error.message : '平台活动实际完成日期保存失败');
        await fetchTasks();
        return false;
      }
    }

    if (!tasks.some(item => item.id === task.id)) {
      try {
        localStorage.setItem(`ai-task-completion-dates:${task.id}`, JSON.stringify(nextDates));
      } catch {
        // 固定提醒没有工作流记录时仍保留当前页面中的日期。
      }
      return true;
    }

    try {
      const response = await fetch(`/api/workflows/${task.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({ canvas_data: nextCanvas }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || '实际完成日期保存失败');
      if (sourceTask.category === 'activity') await refreshActivityWorkbenchFrames('activity');
      if (sourceTask.category === 'daily_activity') await refreshActivityWorkbenchFrames('daily');
      return true;
    } catch (error) {
      console.error('实际完成日期保存失败:', error);
      alert(error instanceof Error ? error.message : '实际完成日期保存失败');
      await fetchTasks();
      return false;
    }
  };

  const saveActualCompletionDates = async (task: Task, dates: string[]) => {
    if (savingCompletionDateIds.has(task.id)) return false;
    setSavingCompletionDateIds(current => new Set(current).add(task.id));
    setCompletionDateMessages(current => {
      const next = { ...current };
      delete next[task.id];
      return next;
    });
    try {
      const saved = await persistActualCompletionDates(task, dates);
      setCompletionDateMessages(current => ({
        ...current,
        [task.id]: saved
          ? { type: 'success', text: '已保存' }
          : { type: 'error', text: '保存失败，请重试' },
      }));
      return saved;
    } finally {
      setSavingCompletionDateIds(current => {
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
    }
  };

  const addActualCompletionDate = async (task: Task) => {
    const today = currentCalendarDateKey();
    const date = completionDateDrafts[task.id] || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const saved = await saveActualCompletionDates(task, [...getTaskCompletionDates(task), date]);
    if (saved) setCompletionDateDrafts(current => ({ ...current, [task.id]: '' }));
  };

  const removeActualCompletionDate = async (task: Task, date: string) => {
    await saveActualCompletionDates(task, getTaskCompletionDates(task).filter(item => item !== date));
  };

  const persistTaskPriority = async (task: Task, priority: Task['priority']) => {
    if (task.priority === priority || savingPriorityIds.has(task.id)) return;
    const previousPriority = task.priority;
    const applyPriority = <T extends Task,>(item: T): T => item.id === task.id ? { ...item, priority } : item;
    const restorePriority = <T extends Task,>(item: T): T => item.id === task.id ? { ...item, priority: previousPriority } : item;
    const mapSuggested = (item: SuggestedTask, mapper: <T extends Task>(value: T) => T): SuggestedTask => ({
      ...mapper(item),
      childTasks: item.childTasks?.map(child => mapSuggested(child, mapper)),
    });
    setTasks(current => current.map(applyPriority));
    setSuggestedTasks(current => current.map(item => mapSuggested(item, applyPriority)));
    setSavedTasks(current => current.map(item => mapSuggested(item, applyPriority)));
    setFixedDateReminders(current => current.map(item => mapSuggested(item, applyPriority)));
    setSavingPriorityIds(current => new Set(current).add(task.id));

    try {
      if (task.canvas_data?.activityVirtual) {
        await persistVirtualActivityTask(task, { priority });
      } else if (task.dispatchSource === 'fixed' && task.sourceRecordId) {
        const response = await fetch('/api/fixed-work', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({ id: task.sourceRecordId, subtask_id: task.subtaskId, priority }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '固定工作级别保存失败');
      } else if (task.dispatchSource === 'meeting') {
        const response = await fetch('/api/meeting-register', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({ id: task.id, priority }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '会议级别保存失败');
      } else {
        const response = await fetch(`/api/workflows/${task.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({ priority }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '任务级别保存失败');
        if (task.category === 'activity') await refreshActivityWorkbenchFrames('activity');
        if (task.category === 'daily_activity') await refreshActivityWorkbenchFrames('daily');
      }

      if (savedTasks.some(item => item.id === task.id) && selectedExecutor) {
        const response = await fetch('/api/ai-suggestions/save', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({
            executor_id: selectedExecutor,
            executor_bytes: selectedExecutorBytes,
            task_id: task.id,
            priority,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '当天已选级别保存失败');
      }
    } catch (error) {
      setTasks(current => current.map(restorePriority));
      setSuggestedTasks(current => current.map(item => mapSuggested(item, restorePriority)));
      setSavedTasks(current => current.map(item => mapSuggested(item, restorePriority)));
      setFixedDateReminders(current => current.map(item => mapSuggested(item, restorePriority)));
      console.error('任务级别保存失败:', error);
      alert(error instanceof Error ? error.message : '任务级别保存失败');
    } finally {
      setSavingPriorityIds(current => {
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
    }
  };

  const updateTaskProgressInState = (
    taskId: string,
    progress: number,
    status: Task['status'],
    canvasData?: Record<string, any> | null,
  ) => {
    const updateTask = <T extends Task,>(item: T): T => item.id === taskId
      ? { ...item, progress, status, ...(canvasData !== undefined ? { canvas_data: canvasData } : {}) }
      : item;
    const updateSuggested = (item: SuggestedTask): SuggestedTask => ({
      ...updateTask(item),
      childTasks: item.childTasks?.map(updateSuggested),
    });
    setTasks(current => current.map(updateTask));
    setSuggestedTasks(current => current.map(updateSuggested));
    setSavedTasks(current => current.map(updateSuggested));
    setFixedDateReminders(current => current.map(updateSuggested));
  };

  const canEditTaskProgress = (task: ProgressTask) => (
    !(task.childTasks && task.childTasks.length > 0)
    && task.dispatchSource !== 'fixed'
    && task.dispatchSource !== 'meeting'
    && task.category !== 'activity_schedule'
  );

  const persistTaskProgress = async (task: SuggestedTask | Task, requestedProgress: number) => {
    const nextProgress = clampTaskProgress(requestedProgress);
    setProgressDrafts(current => {
      const next = { ...current };
      delete next[task.id];
      return next;
    });
    if (!canEditTaskProgress(task) || savingProgressIds.has(task.id) || nextProgress === clampTaskProgress(task.progress)) return;

    const completionDates = getTaskCompletionDates(task);
    if (nextProgress === 100 && completionDates.length === 0) {
      alert('进度达到 100% 前，请先填写实际完成日期');
      return;
    }

    const previousProgress = clampTaskProgress(task.progress);
    const previousStatus = task.status;
    const nextStatus: Task['status'] = nextProgress >= 100
      ? 'completed'
      : nextProgress <= 0
        ? 'draft'
        : task.status === 'paused' ? 'paused' : 'active';
    const sourceCanvas = task.canvas_data && typeof task.canvas_data === 'object' ? task.canvas_data : {};
    const nextCanvas = {
      ...sourceCanvas,
      actualCompletionDates: completionDates,
      ...(sourceCanvas.activityTask && typeof sourceCanvas.activityTask === 'object'
        ? {
            activityTask: {
              ...sourceCanvas.activityTask,
              progress: nextProgress,
              status: nextStatus === 'completed' ? '已完成' : nextStatus === 'paused' ? '已暂停' : nextStatus === 'active' ? '进行中' : '未开始',
              actualCompletionDates: completionDates,
            },
          }
        : {}),
    };

    setSavingProgressIds(current => new Set(current).add(task.id));
    updateTaskProgressInState(task.id, nextProgress, nextStatus, nextCanvas);
    try {
      if (task.canvas_data?.activityVirtual) {
        await persistVirtualActivityTask(task, {
          completionDates,
          progress: nextProgress,
          status: nextStatus,
        });
      } else {
        const response = await fetch(`/api/workflows/${task.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({
            progress: nextProgress,
            status: nextStatus,
            canvas_data: nextCanvas,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '任务进度保存失败');
        if (task.category === 'activity') await refreshActivityWorkbenchFrames('activity');
        if (task.category === 'daily_activity') await refreshActivityWorkbenchFrames('daily');
      }
    } catch (error) {
      updateTaskProgressInState(task.id, previousProgress, previousStatus, sourceCanvas);
      console.error('任务进度保存失败:', error);
      alert(error instanceof Error ? error.message : '任务进度保存失败');
    } finally {
      setSavingProgressIds(current => {
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
    }
  };

  const makeActivityOperationCard = (task: Task, index: number): SuggestedTask => ({
    ...task,
    suggestionType: 'today',
    isMustDo: savedTasks.some(item => item.id === task.id),
    reason: '按负责人生成的活动任务',
    attention: '',
    solution: '',
    order: index + 1,
    aiScore: Number(task.aiScore || 0),
  });

  const toggleActivityOperationSelection = (task: Task, index: number) => {
    const exists = savedTasks.some(item => item.id === task.id);
    if (exists) {
      removeFromSelected(task.id);
      return;
    }
    const card = makeActivityOperationCard(task, index);
    setSavedTasks(current => [...current, { ...card, isMustDo: true, suggestionType: 'selected' }]);
    setSuggestedTasks(current => current.map(item => item.id === task.id ? { ...item, isMustDo: true } : item));
  };

  const toggleMustDo = async (taskId: string, fromFixedReminders: boolean = false) => {
    // 检查任务是否已经在已选任务中
    const alreadySelected = savedTasks.find((t) => t.id === taskId);
    
    // 从固定工作提醒中查找
    let task = fromFixedReminders 
      ? fixedDateReminders.find((t) => t.id === taskId)
      : suggestedTasks.find((t) => t.id === taskId);
    if (!task) return;

    const newMustDo = !task.isMustDo;
    
    // 如果是取消勾选，允许操作
    if (!newMustDo && alreadySelected) {
      // 从 savedTasks 中移除
      setSavedTasks((prev) => prev.filter((t) => t.id !== taskId));
    }
    
    
    // 如果是勾选，添加到 savedTasks
    if (newMustDo && !alreadySelected) {
      setSavedTasks((prev) => [...prev, { ...task, isMustDo: true }]);
    }
    // 如果是勾选，且已在已选任务中，提示并自动切换到当天已选Tab
    if (newMustDo && alreadySelected) {
      alert('该任务已在当天已选中');
      setActiveTab('selected');
      return;
    }

    if (fromFixedReminders) {
      setFixedDateReminders((prev) =>
        prev.map((t) => t.id === taskId ? { ...t, isMustDo: newMustDo } : t)
      );
      if (newMustDo) {
        setSuggestedTasks((prev) => [...prev, { ...task, suggestionType: 'selected' as const }]);
      } else {
        setSuggestedTasks((prev) => prev.filter((t) => !(t.id === taskId && t.suggestionType === 'selected')));
      }
    } else {
      setSuggestedTasks((prev) => {
        const updated = prev.map((t) =>
          t.id === taskId ? { ...t, isMustDo: newMustDo } : t
        );
        if (newMustDo) {
          const taskToSync = updated.find((t) => t.id === taskId && t.suggestionType !== 'selected');
          if (taskToSync) {
            updated.push({ ...taskToSync, suggestionType: 'selected' as const });
          }
        } else {
          return updated.filter((t) => !(t.id === taskId && t.suggestionType === 'selected'));
        }
        return updated;
      });

    }
  };

  // 保存已选任务到数据库
  const handleSaveSelectedTasks = async () => {
    if (isSavingSelectedTasks) return;
    // 获取所有已勾选的任务（包括之前保存的）
    const selectedFromSuggested = suggestedTasks.filter((t) => t.isMustDo && t.suggestionType !== 'selected');
    const selectedFromFixed = fixedDateReminders.filter((t) => t.isMustDo);
    // 包含之前保存的任务（避免被删除）
    const allSelected = [...selectedFromSuggested, ...selectedFromFixed, ...savedTasks];
    
    // 去重
    const uniqueTasks = allSelected.filter((task, index, self) => 
      index === self.findIndex((t) => t.id === task.id)
    );

    if (uniqueTasks.length === 0) {
      alert('没有已选任务需要保存');
      return;
    }

    setIsSavingSelectedTasks(true);
    try {
      const res = await fetch('/api/ai-suggestions/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({
          executor_id: selectedExecutor,
          executor_bytes: selectedExecutorBytes,
          tasks: uniqueTasks.map((t) => ({
            id: t.id,
            name: t.name,
            project: t.project,
            brand: t.brand,
            platform: t.platform,
            content: t.content,
            notes: t.notes,
            priority: t.priority,
            source: t.dispatchSource === 'fixed' ? 'fixed' : t.dispatchSource === 'meeting' ? 'meeting' : 'suggested',
          })),
        }),
      });

      if (res.ok) {
        await fetchSavedTasks(selectedExecutor, selectedExecutorBytes);
        setActiveTab('selected');
        alert('保存成功，已从数据库核对！');
      } else {
        const error = await res.json();
        alert(`保存失败：${error.error || '未知错误'}`);
      }
    } catch (err) {
      console.error('Failed to save tasks:', err);
      alert('保存失败，请重试');
    } finally {
      setIsSavingSelectedTasks(false);
    }
  };

  // 状态变更
  const [statusChangeTaskId, setStatusChangeTaskId] = useState<string | null>(null);

  const openStatusChange = (taskId: string) => {
    setStatusChangeTaskId(taskId);
  };

  const closeStatusChange = () => {
    setStatusChangeTaskId(null);
  };

  const changeTaskStatus = async (taskId: string, newStatus: 'draft' | 'active' | 'paused' | 'completed') => {
    const fixedTask = [...fixedDateReminders, ...savedTasks]
      .flatMap(task => [task, ...(task.childTasks || [])])
      .find((task) => task.id === taskId && task.dispatchSource === 'fixed');
    if (fixedTask?.sourceRecordId) {
      const fixedStatus = newStatus === 'completed'
        ? '已完成'
        : newStatus === 'active'
          ? '进行中'
          : newStatus === 'paused'
            ? '延期'
            : '正常';
      try {
        const fixedCompletionDates = getTaskCompletionDates(fixedTask);
        if (newStatus === 'completed' && !fixedCompletionDates.length) {
          alert('请先填写实际完成日期，再标记已完成');
          return;
        }
        const response = await fetch('/api/fixed-work', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-session': session?.access_token || '',
          },
          body: JSON.stringify({
            id: fixedTask.sourceRecordId,
            occurrence_id: fixedTask.id,
            subtask_id: fixedTask.subtaskId,
            status: fixedStatus,
            actual_completion_dates: fixedCompletionDates,
            actual_completion_date: fixedCompletionDates.at(-1) || '',
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '固定工作状态变更失败');

        if (newStatus === 'completed') {
          setFixedDateReminders((prev) => prev.filter((task) => task.id !== taskId));
          setSavedTasks((prev) => prev.filter((task) => task.id !== taskId));
        } else {
          setFixedDateReminders((prev) => prev.map((task) => task.id === taskId
            ? { ...task, status: newStatus, progress: newStatus === 'draft' ? 0 : task.progress }
            : task));
          setSavedTasks((prev) => prev.map((task) => task.id === taskId
            ? { ...task, status: newStatus, progress: newStatus === 'draft' ? 0 : task.progress }
            : task));
        }
        await fetchFixedWorks();
        alert(`固定工作状态已变更为：${fixedStatus}！`);
        closeStatusChange();
      } catch (error) {
        console.error('固定工作状态变更失败:', error);
        alert(error instanceof Error ? error.message : '固定工作状态变更失败，请重试');
      }
      return;
    }


    const meetingTask = [...fixedDateReminders, ...savedTasks]
      .flatMap(task => [task, ...(task.childTasks || [])])
      .find(task => task.id === taskId && task.dispatchSource === 'meeting');
    if (meetingTask?.sourceRecordId) {
      const completionDates = getTaskCompletionDates(meetingTask);
      if (newStatus === 'completed' && completionDates.length === 0) {
        alert('请先填写实际完成日期，再标记已完成');
        return;
      }
      const statusLabel = newStatus === 'completed' ? '已完成' : newStatus === 'active' ? '进行中' : newStatus === 'paused' ? '延期' : '正常';
      try {
        const response = await fetch('/api/meeting-register', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: JSON.stringify({ id: meetingTask.sourceRecordId, status: statusLabel, actual_completion_dates: completionDates }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || '会议状态变更失败');
        await fetchMeetingRegisters();
        closeStatusChange();
      } catch (error) {
        alert(error instanceof Error ? error.message : '会议状态变更失败');
      }
      return;
    }

    const taskToChange = tasks.find((t) => t.id === taskId);
    if (!taskToChange) return;

    // 根据状态设置进度
    let newProgress = taskToChange.progress || 0;
    if (newStatus === 'completed') {
      newProgress = 100;
    } else if (newStatus === 'draft') {
      newProgress = 0;
    }
    // active和paused保持当前进度
    const existingCompletionDates = getTaskCompletionDates(taskToChange);
    if (newStatus === 'completed' && existingCompletionDates.length === 0) {
      alert('请先填写实际完成日期，再标记已完成');
      return;
    }
    const completionDates = existingCompletionDates;
    const sourceCanvas = taskToChange.canvas_data && typeof taskToChange.canvas_data === 'object'
      ? taskToChange.canvas_data
      : {};
    const activityStatusLabel = newStatus === 'completed'
      ? '已完成'
      : newStatus === 'active'
        ? '进行中'
        : newStatus === 'paused'
          ? '已暂停'
          : '未开始';
    const nextCanvas = {
      ...sourceCanvas,
      actualCompletionDates: completionDates,
      ...(sourceCanvas.activityTask && typeof sourceCanvas.activityTask === 'object'
        ? {
            activityTask: {
              ...sourceCanvas.activityTask,
              status: activityStatusLabel,
              progress: newProgress,
              actualCompletionDates: completionDates,
            },
          }
        : {}),
    };

    if (sourceCanvas.activityVirtual) {
      try {
        await persistVirtualActivityTask(taskToChange, { completionDates, status: newStatus });
        setTasks((current) => current.map((item) => item.id === taskId
          ? { ...item, progress: newProgress, status: newStatus, actual_completion_dates: completionDates, canvas_data: nextCanvas }
          : item));
        setSavedTasks((current) => newStatus === 'completed'
          ? current.filter((item) => item.id !== taskId)
          : current.map((item) => item.id === taskId ? { ...item, progress: newProgress, status: newStatus } : item));
        alert(`任务状态已变更为：${newStatus === 'draft' ? '未进行' : newStatus === 'active' ? '进行中' : newStatus === 'paused' ? '已暂停' : '已完成'}！`);
        closeStatusChange();
      } catch (error) {
        console.error('平台活动状态变更失败:', error);
        alert(error instanceof Error ? error.message : '平台活动状态变更失败，请重试');
        await fetchTasks();
      }
      return;
    }

    let saveError = '';
    try {
      const res = await fetch(`/api/workflows/${taskId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({
          progress: newProgress,
          status: newStatus,
          canvas_data: nextCanvas,
        }),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => ({}));
        saveError = result.error || '状态变更失败，请重试';
      }
    } catch (error) {
      console.error('状态变更失败:', error);
      saveError = error instanceof Error ? error.message : '状态变更失败，请重试';
    }

    // 某些旧数据在主任务已写入后，后续活动同步或回执可能报错。
    // 先回读真实状态；如果已经保存成功，不再向用户误报“保存失败”。
    if (saveError) {
      try {
        const verifyResponse = await fetch(`/api/workflows/${taskId}`, {
          headers: { 'x-session': session?.access_token || '' },
          cache: 'no-store',
        });
        const verifyResult = await verifyResponse.json().catch(() => ({}));
        const savedWorkflow = verifyResult?.workflow;
        const statusMatches = newStatus === 'completed'
          ? savedWorkflow?.status === 'completed' || savedWorkflow?.status === 'archived' || Number(savedWorkflow?.progress) >= 100
          : savedWorkflow?.status === newStatus;
        if (!verifyResponse.ok || !statusMatches) {
          alert(saveError);
          return;
        }
      } catch {
        alert(saveError);
        return;
      }
    }

    if (taskToChange.category === 'activity') await refreshActivityWorkbenchFrames('activity');
    if (taskToChange.category === 'daily_activity') await refreshActivityWorkbenchFrames('daily');
    // 如果变为已完成，从建议列表和已选列表中移除
    if (newStatus === 'completed') {
      setSuggestedTasks((prev) => prev.filter((t) => t.id !== taskId));
      setSavedTasks((prev) => prev.filter((t) => t.id !== taskId));
    } else {
      setSuggestedTasks((prev) =>
        prev.map((t): SuggestedTask =>
          t.id === taskId ? { ...t, status: newStatus, progress: newProgress } : t
        )
      );
      setSavedTasks((prev) =>
        prev.map((t): SuggestedTask =>
          t.id === taskId ? { ...t, status: newStatus, progress: newProgress } : t
        )
      );
    }
    setTasks((prev) =>
      prev.map((t): Task =>
        t.id === taskId ? { ...t, progress: newProgress, status: newStatus, actual_completion_dates: completionDates, canvas_data: nextCanvas } : t
      )
    );
    alert(`任务状态已变更为：${newStatus === 'draft' ? '未进行' : newStatus === 'active' ? '进行中' : newStatus === 'paused' ? '已暂停' : '已完成'}！`);
    closeStatusChange();
  };

  const isVisualDepartment = (task: Pick<Task, 'department'>) => /视觉|设计/.test(String(task.department || '').trim());
  const getVisualGanttTasks = () => tasks.filter(task => task.category === 'daily_activity');
  const getActivityVisualGanttTasks = () => tasks.filter(task => task.category === 'activity' && isVisualDepartment(task));

  const taskMatchesExecutor = (task: Task, executor: string) => {
    if (!executor || executor.startsWith('__all')) return true;
    const selectedUser = users.find(user => normalizeId(user.id) === normalizeId(executor));
    const ownerCandidates = [
      executor,
      selectedUser?.id,
      selectedUser?.username,
      selectedUser?.display_name,
    ].map(normalizeId).filter(Boolean);
    const activityTask = task.canvas_data?.activityTask || {};
    const owners = [
      task.executor_id,
      ...(task.executor_ids || []),
      task.executor?.id,
      task.executor?.username,
      task.executor?.display_name,
      ...(task.executors || []).flatMap(owner => [owner.id, owner.username, owner.display_name]),
      activityTask.owner,
      ...(Array.isArray(activityTask.owners) ? activityTask.owners : []),
    ].map(normalizeId).filter(Boolean);
    return owners.some(owner => ownerCandidates.some(candidate => owner === candidate || owner.includes(candidate) || candidate.includes(owner)));
  };

  const getPlatformActivityTasks = () => tasks
    .filter(task => task.category === 'activity_schedule' && !isCompletedTask(task) && taskMatchesExecutor(task, selectedExecutor))
    .sort((left, right) => String(left.end_date || left.start_date || '').localeCompare(String(right.end_date || right.start_date || '')));

  const getActivityVisualCardTasks = () => getActivityVisualGanttTasks()
    .filter(task => !isCompletedTask(task) && taskMatchesExecutor(task, selectedExecutor))
    .sort((left, right) => String(left.end_date || left.start_date || '').localeCompare(String(right.end_date || right.start_date || '')));

  const getActivityOperationTasks = () => {
    return tasks.filter(task => {
      if (task.category !== 'activity' || isVisualDepartment(task) || isCompletedTask(task)) return false;
      return taskMatchesExecutor(task, activityOperationsExecutor);
    }).sort((left, right) => {
      const leftDate = String(left.end_date || left.start_date || '');
      const rightDate = String(right.end_date || right.start_date || '');
      return leftDate.localeCompare(rightDate) || left.name.localeCompare(right.name, 'zh-CN');
    });
  };

  const getRegularSuggestionTasks = (type: SuggestedTask['suggestionType']) => suggestedTasks.filter(task => (
    task.suggestionType === type
    && !['activity', 'daily_activity', 'activity_schedule'].includes(String(task.category || ''))
  ));

  const getGroupedFixedDateReminders = () => {
    const groups = new Map<string, SuggestedTask>();
    fixedDateReminders.forEach(task => {
      const key = [task.sourceLabel || task.dispatchSource || '', task.project || '', task.name || ''].join('::').toLowerCase();
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, { ...task, childTasks: task.childTasks ? [...task.childTasks] : [] });
        return;
      }
      const nestedTask: SuggestedTask = { ...task, childTasks: undefined, order: (existing.childTasks?.length || 0) + 1 };
      existing.childTasks = [...(existing.childTasks || []), nestedTask, ...(task.childTasks || [])];
    });
    return [...groups.values()];
  };

  const getFilteredTasks = () => {
    if (activeTab === 'selected') {
      // 当天已选只显示 savedTasks 中的任务，避免重复
      return savedTasks;
    }
    if (activeTab === 'fixed') {
      // 固定工作提醒已经根据执行人过滤了
      return getGroupedFixedDateReminders();
    }
    if (activeTab === 'visual' || activeTab === 'platformActivity' || activeTab === 'activityVisual' || activeTab === 'activityOperations' || activeTab === 'dailyPatrol') {
      return [];
    }
    return getRegularSuggestionTasks(activeTab);
  };

  const getTabLabel = (tab: SuggestionTab) => {
    const labels: Record<SuggestionTab, string> = {
      selected: '当天已选',
      fixed: '固定工作',
      visual: '日常视觉',
      dailyPatrol: '每日巡店',
      today: '当天建议',
      week: '周建议',
      month: '月建议',
      overdue: '延期任务',
      noDate: '无时间任务',
      platformActivity: '平台活动',
      activityVisual: 'S级视觉',
      activityOperations: 'S级运营',
    };
    return labels[tab];
  };

  const getDispatchSourceMeta = (source: DispatchSource) => {
    const metadata: Record<DispatchSource, { label: string; className: string }> = {
      'today-due': {
        label: '当天到期',
        className: 'border-blue-500/45 bg-blue-500/15 text-blue-300',
      },
      'week-fill': {
        label: '本周调入',
        className: 'border-cyan-500/45 bg-cyan-500/15 text-cyan-300',
      },
      'month-fill': {
        label: '本月调入',
        className: 'border-violet-500/45 bg-violet-500/15 text-violet-300',
      },
      'overdue-fill': {
        label: '延期调入',
        className: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
      },
      score: {
        label: '评分调入',
        className: 'border-fuchsia-500/45 bg-fuchsia-500/15 text-fuchsia-300',
      },
      week: {
        label: '周建议',
        className: 'border-cyan-500/45 bg-cyan-500/15 text-cyan-300',
      },
      month: {
        label: '月建议',
        className: 'border-violet-500/45 bg-violet-500/15 text-violet-300',
      },
      overdue: {
        label: '延期任务',
        className: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
      },
      'no-date': {
        label: '无时间任务',
        className: 'border-slate-500/50 bg-slate-600/20 text-slate-300',
      },
      fixed: {
        label: '固定工作',
        className: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
      },
      meeting: {
        label: '会议提醒',
        className: 'border-orange-500/50 bg-orange-500/15 text-orange-300',
      },
    };
    return metadata[source];
  };

  const getTaskSourceMeta = (task: Pick<Task, 'category' | 'dispatchSource' | 'sourceLabel' | 'fixedCycle' | 'canvas_data'>) => {
    if (task.sourceLabel) return { label: task.sourceLabel, className: 'border-amber-500/45 bg-amber-500/12 text-amber-200' };
    if (task.dispatchSource === 'meeting') return { label: '固定工作 · 会议', className: 'border-orange-500/45 bg-orange-500/12 text-orange-200' };
    if (task.dispatchSource === 'fixed') {
      const label = task.fixedCycle === 'daily' ? '固定工作 · 每日工作'
        : task.fixedCycle === 'monthly' ? '固定工作 · 每月工作' : '固定工作 · 每周工作';
      return { label, className: 'border-amber-500/45 bg-amber-500/12 text-amber-200' };
    }
    if (task.category === 'activity' || task.category === 'daily_activity' || task.category === 'activity_schedule') {
      return { label: '活动/产品/设计', className: 'border-fuchsia-500/45 bg-fuchsia-500/12 text-fuchsia-200' };
    }
    if (fixedFlowTaskMeta(task)) return { label: '固定工作 · 每日工作', className: 'border-cyan-500/45 bg-cyan-500/12 text-cyan-200' };
    return { label: '日常登记', className: 'border-sky-500/45 bg-sky-500/12 text-sky-200' };
  };

  const renderTaskSourceTags = (task: SuggestedTask | Task) => {
    const source = getTaskSourceMeta(task);
    const hasMultipleTasks = 'childTasks' in task && Array.isArray(task.childTasks) && task.childTasks.length > 0;
    return (
      <>
        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${source.className}`}>{source.label}</span>
        {hasMultipleTasks && <span className="shrink-0 rounded border border-violet-500/45 bg-violet-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">多任务</span>}
      </>
    );
  };

  const resolveDispatchSource = (task: SuggestedTask): DispatchSource | undefined => {
    if (task.dispatchSource) return task.dispatchSource;
    const regularTask = suggestedTasks.find((candidate) => (
      candidate.id === task.id
      && candidate.suggestionType !== 'selected'
      && Boolean(candidate.dispatchSource)
    ));
    if (regularTask?.dispatchSource) return regularTask.dispatchSource;
    return fixedDateReminders.find((candidate) => candidate.id === task.id)?.dispatchSource;
  };

  const resolveTaskDepartment = (task: SuggestedTask): string => {
    if (task.department) return task.department;
    return suggestedTasks.find((candidate) => (
      candidate.id === task.id && candidate.suggestionType !== 'selected'
    ))?.department || '';
  };

  const getExecutorName = (executorId: unknown) => {
    const normalizedExecutorId = normalizeId(executorId);
    const user = users.find((u) =>
      [u.id, u.username, u.display_name]
        .filter(Boolean)
        .some((candidate) => normalizeId(candidate) === normalizedExecutorId)
    );
    if (user) return user.display_name || user.username || '-';
    return normalizedExecutorId.includes('@') ? '未匹配人员' : String(executorId || '-');
  };

  const peopleDirectory = useMemo(() => {
    const directory = new Map<string, string>();
    for (const person of users) {
      const name = person.display_name || person.username;
      if (!name) continue;
      for (const reference of [person.id, person.display_name, person.username]) {
        if (reference) directory.set(normalizeId(reference), name);
      }
    }
    return directory;
  }, [users]);

  const renderTaskPeople = (task: Task) => {
    const collaborators = task.collaborators || [];
    const legacyExecutors = collaborators.filter(person => (
      typeof person === 'object' && person && !Array.isArray(person) && person.role === 'executor'
    ));
    const executorNames = participantNames([
      task.executor,
      ...(task.executors || []),
      ...(task.executor_ids || []),
      task.executor_id,
      ...legacyExecutors,
    ], peopleDirectory);
    const collaboratorNames = participantNames([
      ...collaborators.filter(person => !legacyExecutors.includes(person)),
      ...(task.collaborator_ids || []),
    ], peopleDirectory);

    return (
      <>
        <span className="min-w-0 break-words text-xs text-slate-400">
          <span className="text-slate-500">执行人：</span>{executorNames || '未分配'}
        </span>
        <span className="min-w-0 break-words text-xs text-slate-400">
          <span className="text-slate-500">协助人：</span>{collaboratorNames || '无'}
        </span>
      </>
    );
  };

  const getAssignerName = (assignerId: unknown) => {
    const normalizedAssignerId = normalizeId(assignerId);
    const user = users.find((u) => normalizeId(u.id) === normalizedAssignerId);
    return user?.display_name || user?.username || '';
  };

  const getDailyPatrolStoreGroups = () => {
    const stores = new Map<string, DailyPatrolTask[]>();
    dailyPatrolTasks.forEach((task) => {
      const key = task.tableId || task.tableName;
      stores.set(key, [...(stores.get(key) || []), task]);
    });
    return [...stores.entries()]
      .map(([key, items]) => {
        const completed = items.filter(item => item.status === 'done').length;
        return {
          key,
          name: items[0]?.tableName || '未命名店铺',
          owner: items[0]?.owner || '待分配',
          date: items[0]?.date || '',
          items,
          completed,
          remaining: items.length - completed,
          totalDuration: items.reduce((sum, item) => sum + item.durationMinutes, 0),
          remainingDuration: items.filter(item => item.status !== 'done').reduce((sum, item) => sum + item.durationMinutes, 0),
        };
      })
      .sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name, 'zh-CN'));
  };

  const toggleDailyPatrolStore = (key: string) => {
    setExpandedDailyPatrolStores((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const getDailyPatrolSummary = () => {
    const stores = getDailyPatrolStoreGroups();
    return {
      stores,
      totalStores: stores.length,
      remainingStores: stores.filter(store => store.remaining > 0).length,
      totalItems: dailyPatrolTasks.length,
      remainingItems: dailyPatrolTasks.filter(task => task.status !== 'done').length,
      totalDuration: dailyPatrolTasks.reduce((sum, task) => sum + task.durationMinutes, 0),
      remainingDuration: dailyPatrolTasks.filter(task => task.status !== 'done').reduce((sum, task) => sum + task.durationMinutes, 0),
    };
  };

  // 获取当天已选任务的统计数据
  const getSelectedTasksStats = () => {
    const completedTasks = savedTasks.filter(isCompletedTask);
    const remainingTasks = savedTasks.filter(task => !isCompletedTask(task));
    const remainingDuration = remainingTasks.reduce((sum, t) => {
      return sum + remainingEstimatedMinutes(t);
    }, 0);
    
    return {
      total: savedTasks.length,
      completed: completedTasks.length,
      remaining: remainingTasks.length,
      remainingDuration: remainingDuration.toFixed(1),
    };
  };

  // 获取任意Tab的统计数据（剩余完成多少个，预估耗时多少分钟）
  const getTabStats = () => {
    if (activeTab === 'dailyPatrol') {
      return {
        remaining: getDailyPatrolSummary().remainingItems,
        remainingDuration: getDailyPatrolSummary().remainingDuration.toFixed(2),
      };
    }

    const tasks = getFilteredTasks();
    const remainingTasks = tasks.filter(task => !isCompletedTask(task));
    const remainingDuration = remainingTasks.reduce((sum, t) => {
      return sum + remainingEstimatedMinutes(t);
    }, 0);
    
    return {
      remaining: remainingTasks.length,
      remainingDuration: remainingDuration.toFixed(1),
    };
  };

  const activityOperationTasks = getActivityOperationTasks();
  const platformActivityTasks = getPlatformActivityTasks();
  const activityVisualCardTasks = getActivityVisualCardTasks();
  const filteredSuggestionTasks = getFilteredTasks();
  const fixedFlowSuggestionCount = filteredSuggestionTasks.filter(task => Boolean(fixedFlowTaskMeta(task))).length;
  const visibleSuggestionTasks = !showFixedFlowTasks
    ? filteredSuggestionTasks.filter(task => !fixedFlowTaskMeta(task))
    : filteredSuggestionTasks;
  const projectTaskGroups = Object.entries(visibleSuggestionTasks.reduce((groups, task) => {
    const project = String(task.project || '').trim() || '未分类项目';
    (groups[project] ||= []).push(task);
    return groups;
  }, {} as Record<string, SuggestedTask[]>)).map(([project, items]) => ({ project, items }));
  const projectGroupKey = (project: string) => `${activeTab}::${project}`;
  const toggleProjectGroup = (project: string) => {
    const key = projectGroupKey(project);
    setCollapsedProjectGroups(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };
  const activityOperationRemainingMinutes = activityOperationTasks
    .filter(task => !isCompletedTask(task))
    .reduce((sum, task) => sum + remainingEstimatedMinutes(task), 0);
  const selectedExecutorUser = users.find(user => normalizeId(user.id) === normalizeId(selectedExecutor));
  const selectedExecutorName = String(selectedExecutorUser?.display_name || selectedExecutorUser?.username || '').trim();
  const activityOperationsExecutorUser = users.find(user => normalizeId(user.id) === normalizeId(activityOperationsExecutor));
  const activityOperationsExecutorName = String(
    activityOperationsExecutor === '__all_operations__'
      ? '__all_non_visual__'
      : activityOperationsExecutorUser?.display_name || activityOperationsExecutorUser?.username || selectedExecutorName,
  ).trim();

  const renderCompletionDatesEditor = (task: Task) => {
    const dates = getTaskCompletionDates(task);
    return (
      <div className="mt-2 rounded-md border border-slate-700/80 bg-slate-900/45 p-2">
        <div className="mb-1 flex flex-wrap items-center gap-1">
          <span className="mr-1 text-[11px] text-slate-400">实际完成日期：</span>
          {dates.length === 0 ? (
            <span className="text-[11px] text-slate-500">暂未填写</span>
          ) : dates.map(date => (
            <span key={date} className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] text-emerald-300">
              <input
                type="date"
                value={date}
                onChange={event => {
                  const replacement = event.target.value;
                  if (!replacement || replacement === date) return;
                  void saveActualCompletionDates(task, dates.map(item => item === date ? replacement : item));
                }}
                className="w-[108px] bg-transparent text-[11px] text-emerald-300 outline-none [color-scheme:dark]"
                title="直接修改实际完成日期"
              />
              <button
                type="button"
                onClick={() => removeActualCompletionDate(task, date)}
                disabled={savingCompletionDateIds.has(task.id)}
                className="text-emerald-200 hover:text-white"
                title="删除该完成日期"
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={completionDateDrafts[task.id] ?? currentCalendarDateKey()}
            onChange={event => setCompletionDateDrafts(current => ({ ...current, [task.id]: event.target.value }))}
            className="h-7 min-w-0 flex-1 rounded border border-slate-600 bg-slate-950 px-2 text-[11px] text-slate-200"
          />
          <button
            type="button"
            onClick={() => addActualCompletionDate(task)}
              disabled={savingCompletionDateIds.has(task.id)}
              className="h-7 shrink-0 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:cursor-wait disabled:opacity-60"
          >
              {savingCompletionDateIds.has(task.id) ? '保存中…' : '＋添加'}
          </button>
        </div>
          {completionDateMessages[task.id] && (
            <div className={`mt-1 text-[10px] ${completionDateMessages[task.id].type === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {completionDateMessages[task.id].text}
            </div>
          )}
      </div>
    );
  };

  const renderTaskProgress = (task: SuggestedTask | Task, compact = false) => {
    const hasChildren = Boolean((task as SuggestedTask).childTasks?.length);
    const editable = canEditTaskProgress(task as ProgressTask);
    const savedProgress = effectiveTaskProgress(task as ProgressTask);
    const progress = editable && progressDrafts[task.id] != null
      ? clampTaskProgress(progressDrafts[task.id])
      : savedProgress;
    const originalMinutes = originalEstimatedMinutes(task as ProgressTask);
    const remainingMinutes = hasChildren
      ? remainingEstimatedMinutes(task as ProgressTask)
      : originalMinutes * (100 - progress) / 100;

    return (
      <div className={`${compact ? 'mt-2 p-2' : 'mt-2.5 p-2.5'} rounded-lg border border-cyan-500/20 bg-slate-950/35`}>
        <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
          <span className="font-medium text-cyan-200">完成进度</span>
          <span className="font-bold tabular-nums text-cyan-300">{progress}%</span>
        </div>
        {editable ? (
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={progress}
            disabled={savingProgressIds.has(task.id)}
            onChange={event => setProgressDrafts(current => ({ ...current, [task.id]: Number(event.target.value) }))}
            onPointerUp={event => void persistTaskProgress(task, Number(event.currentTarget.value))}
            onKeyUp={event => void persistTaskProgress(task, Number(event.currentTarget.value))}
            className="h-2 w-full cursor-pointer accent-cyan-500 disabled:cursor-wait disabled:opacity-60"
            title="拖动调整任务完成进度"
          />
        ) : (
          <div className="h-2 overflow-hidden rounded-full bg-slate-700/80" title={hasChildren ? '由子任务完成情况自动汇总' : '该来源按任务状态自动计算'}>
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px]">
          <span className="font-medium text-blue-300">
            预计剩余用时：{originalMinutes > 0 ? formatMinutesWithHours(remainingMinutes) : '时长不确定'}
          </span>
          <span className="text-slate-500">
            原预计用时：{originalMinutes > 0 ? formatMinutesWithHours(originalMinutes) : '时长不确定'}
          </span>
          {hasChildren && <span className="w-full text-violet-300/80">由子任务进度自动汇总</span>}
          {savingProgressIds.has(task.id) && <span className="w-full text-cyan-400">正在保存进度…</span>}
        </div>
      </div>
    );
  };

  const taskCardPalette = {
    indigo: {
      border: 'border-indigo-500/30',
      surface: 'bg-indigo-500/5',
      title: 'text-indigo-200',
      marker: 'text-indigo-300',
      checkbox: 'text-indigo-500',
    },
    fuchsia: {
      border: 'border-fuchsia-500/30',
      surface: 'bg-fuchsia-500/5',
      title: 'text-fuchsia-200',
      marker: 'text-fuchsia-300',
      checkbox: 'text-fuchsia-500',
    },
    orange: {
      border: 'border-orange-500/30',
      surface: 'bg-orange-500/5',
      title: 'text-orange-200',
      marker: 'text-orange-300',
      checkbox: 'text-orange-500',
    },
  } as const;

  const renderResponsibleTaskCards = (
    items: Task[],
    options: { title: string; emptyText: string; accent: keyof typeof taskCardPalette },
  ) => {
    const palette = taskCardPalette[options.accent];
    const remainingMinutes = items.filter(task => !isCompletedTask(task)).reduce((sum, task) => sum + remainingEstimatedMinutes(task), 0);
    return (
      <section className={`space-y-3 rounded-xl border ${palette.border} ${palette.surface} p-3`}>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <h3 className={`mr-auto text-sm font-semibold ${palette.title}`}>{options.title}</h3>
          <span className={palette.title}>任务 {items.length} 项</span>
          <span className="text-amber-300">未完成 {items.filter(task => !isCompletedTask(task)).length} 项</span>
          <span className="text-blue-300">剩余用时 {formatMinutesWithHours(remainingMinutes)}</span>
        </div>
        {items.length === 0 ? (
          <div className={`rounded-lg border border-dashed ${palette.border} p-6 text-center text-sm text-slate-400`}>
            {options.emptyText}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            {items.map((task, index) => {
              const selected = savedTasks.some(item => item.id === task.id);
              const completed = isCompletedTask(task);
              const statusLabel = completed
                ? '已完成'
                : task.status === 'paused'
                  ? '已暂停'
                  : task.status === 'active' || Number(task.progress || 0) > 0
                    ? '进行中'
                    : '未开始';
              return (
                <article
                  key={task.id}
                  className={`rounded-lg border p-3 transition-colors ${
                    completed
                      ? 'border-emerald-500/60 bg-emerald-950/20'
                      : selected
                        ? 'border-emerald-500 bg-[#1e293b]'
                        : 'border-dashed border-slate-700 bg-[#1e293b]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleActivityOperationSelection(task, index)}
                      className={`mt-0.5 h-3.5 w-3.5 rounded border-slate-600 bg-slate-700 ${palette.checkbox}`}
                      title="选择到当天已选"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start gap-2">
                        <span className={`text-xs font-medium ${palette.marker}`}>#{index + 1}</span>
                        <h3 className="min-w-[160px] flex-1 whitespace-normal break-words text-sm font-semibold leading-5 text-white">
                          {task.name || task.content || '未命名任务'}
                        </h3>
                        {renderTaskSourceTags(task)}
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          completed
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : statusLabel === '进行中'
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                              : statusLabel === '已暂停'
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                : 'border-slate-600 bg-slate-800/70 text-slate-400'
                        }`}>{statusLabel}</span>
                        {selected && <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300">当天已选</span>}
                      </div>
                      {task.content && (
                        <div className="mt-2 rounded bg-slate-800/55 p-2 text-xs leading-relaxed text-slate-300">
                          <span className="font-medium text-yellow-400">工作内容：</span>{task.content}
                        </div>
                      )}
                      <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-400">
                        <span>项目：{task.project || '-'}</span>
                        <span>品牌：{task.brand || '-'}</span>
                        <span>平台：{task.platform || '-'}</span>
                        {renderTaskPeople(task)}
                        <span>截止：{task.end_date ? new Date(task.end_date).toLocaleDateString('zh-CN') : '待定'}</span>
                      </div>
                      {renderTaskProgress(task, true)}
                      {renderCompletionDatesEditor(task)}
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      <select
                        value={task.priority}
                        disabled={savingPriorityIds.has(task.id)}
                        onChange={(event) => void persistTaskPriority(task, event.target.value as Task['priority'])}
                        className={`rounded border px-2 py-1 text-xs font-semibold outline-none ${priorityStyle(task.priority).className} disabled:opacity-60`}
                        title="选择并立即保存任务级别"
                      >
                        <option value="high">高级别</option>
                        <option value="medium">中级别</option>
                        <option value="low">低级别</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => openStatusChange(task.id)}
                        className="rounded border border-green-600/30 bg-green-600/15 px-2 py-1 text-xs font-medium text-green-400 hover:bg-green-600/25"
                      >
                        状态变更
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderTaskExecutionReport = (
    items: Task[],
    options: { title: string; description: string; accent: keyof typeof taskCardPalette },
  ) => {
    const palette = taskCardPalette[options.accent];
    return (
      <section className={`overflow-hidden rounded-lg border ${palette.border} bg-[#111a27]`}>
        <div className={`border-b ${palette.border} px-3 py-2`}>
          <h3 className={`text-sm font-semibold ${palette.title}`}>{options.title}</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">{options.description}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="bg-slate-900/60 text-slate-400">
              <tr>
                <th className="px-3 py-2">实际日期</th>
                <th className="px-3 py-2">负责人</th>
                <th className="px-3 py-2">已完成内容</th>
                <th className="px-3 py-2">缺少/未做内容</th>
                <th className="px-3 py-2">预计剩余用时</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-5 text-center text-slate-500">当前负责人暂无任务记录</td></tr>
              ) : items.map(task => {
                const dates = getTaskCompletionDates(task);
                const completed = isCompletedTask(task);
                const hasCompletionRecord = completed || dates.length > 0;
                return (
                  <tr key={`report-${task.id}`} className="border-t border-slate-800 text-slate-300">
                    <td className="px-3 py-2 text-emerald-300">{dates.join('、') || '未填写'}</td>
                    <td className="px-3 py-2">{getExecutorName(task.executor_id)}</td>
                    <td className="px-3 py-2">{hasCompletionRecord ? (task.content || task.name) : '—'}</td>
                    <td className={`px-3 py-2 ${completed ? 'text-slate-600' : 'text-rose-300'}`}>{completed ? '—' : (task.content || task.name)}</td>
                    <td className="px-3 py-2 text-blue-300">{originalEstimatedMinutes(task) <= 0 ? '时长不确定' : formatMinutesWithHours(remainingEstimatedMinutes(task))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400 text-sm">加载中...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-white">个人AI建议</h1>
        <p className="text-xs text-slate-400 mt-1">选择执行人后，AI为您生成个性化工作安排建议</p>
      </div>

      {/* 固定日期工作提醒 */}
      {/* 执行人选择 */}
      <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs text-slate-400">选择执行人</label>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="text-xs text-blue-400 hover:text-blue-300"
          >
            {showSettings ? '隐藏设置' : '评分设置'}
          </button>
        </div>
        <select
          value={selectedExecutor}
          onChange={(e) => {
            const value = e.target.value;
            let executorId = value;
            let executorBytes = null;
            // 如果 value 是字节数组格式，转换为 UUID
            if (value.startsWith('[')) {
              try {
                const bytes = JSON.parse(value);
                executorId = bytesToUuid(bytes);
                executorBytes = bytes;
              } catch {
                executorId = value;
              }
            } else {
              // 从 users 中找到对应的字节数组
              const user = users.find((u) => {
                let uid = u.id;
                if (Array.isArray(u.id)) {
                  uid = bytesToUuid(u.id);
                }
                return uid === value;
              });
              if (user) {
                if (Array.isArray(user.id)) {
                  executorBytes = user.id;
                } else if (typeof user.id === 'string' && user.id.includes('-')) {
                  // UUID 字符串格式，转换为字节数组
                  executorBytes = uuidToBytes(user.id);
                }
              }
            }
            setSelectedExecutor(executorId);
            setSelectedExecutorBytes(executorBytes);
            if (typeof window !== 'undefined') {
              localStorage.setItem('ai_selected_executor', executorId);
              if (executorBytes) {
                localStorage.setItem('ai_selected_executor_bytes', JSON.stringify(executorBytes));
              }
            }
            // 加载该执行人的已保存任务
            if (executorId) {
              fetchSavedTasks(executorId, executorBytes);
            }
          }}
          className="w-full bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
        >
          <option value="">请选择执行人</option>
          {users.map((user) => {
            // 将user.id转换为UUID格式作为value
            let userId = user.id;
            if (Array.isArray(user.id)) {
              userId = bytesToUuid(user.id);
            }
            return (
              <option key={user.id} value={userId}>
                {user.display_name || user.username}
              </option>
            );
          })}
        </select>
      </div>

      {/* 评分维度设置 */}
      {showSettings && (
        <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
          {/* A/B方案切换 */}
          <div className="mb-3">
            <label className="text-xs text-slate-400 block mb-2">选择生效方案</label>
            <div className="flex gap-4 items-center">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="plan"
                  value="A"
                  checked={activePlan === 'A'}
                  onChange={(e) => setActivePlan(e.target.value as 'A' | 'B')}
                  className="w-4 h-4 text-blue-600 bg-slate-700 border-slate-600 focus:ring-blue-500"
                />
                <span className="text-xs text-slate-300">A方案 - 评分制</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="plan"
                  value="B"
                  checked={activePlan === 'B'}
                  onChange={(e) => setActivePlan(e.target.value as 'A' | 'B')}
                  className="w-4 h-4 text-blue-600 bg-slate-700 border-slate-600 focus:ring-blue-500"
                />
                <span className="text-xs text-slate-300">B方案 - 智能分类制</span>
              </label>
              <button
                onClick={() => {
                  localStorage.setItem('ai_suggestion_active_plan', activePlan);
                  alert(`已保存${activePlan}方案，任务分类已更新`);
                }}
                className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-xs rounded transition-colors"
              >
                保存生效
              </button>
            </div>
          </div>

          {/* A方案说明 */}
          {activePlan === 'A' && (
            <div className="mb-3 p-2 bg-slate-800/50 rounded border border-slate-700">
              <div className="text-xs text-slate-400 mb-1">A方案 - 评分制说明：</div>
              <div className="text-xs text-slate-500">
                根据8个维度（委派人、完成日期、任务周期、延误、滞留日期、优先级、预估时间、被依赖紧急度）的权重计算总分，
                按分数高低分类到当天建议（&gt;=70分）、周建议（&gt;=40分）、月建议（&lt;40分）。
              </div>
            </div>
          )}

          {/* B方案说明 */}
          {activePlan === 'B' && (
            <div className="mb-3 p-2 bg-slate-800/50 rounded border border-slate-700">
              <div className="text-xs text-slate-400 mb-1">B方案 - 智能分类制说明：</div>
              <div className="text-xs text-slate-500 space-y-1">
                <div>• <strong>延期任务</strong>：截止日期 &lt; 今天（已过期未完成的任务）</div>
                <div className="pl-4 text-slate-600">- 排序：延误日期越多优先级越高 → 品牌方/小二优先 → 预估时间少优先</div>
                <div>• <strong>无时间任务</strong>：时长不确定（兼容旧0分钟）或截止日期为空的任务</div>
                <div>• <strong>当天建议</strong>：智能填充至390分钟（6.5H）</div>
                <div className="pl-4 text-slate-600">- 第1步：当天日期的任务全部放到当天建议里面去（截止日期是今天的任务）</div>
                <div className="pl-4 text-slate-600">- 第2步：当天建议不足390分钟，优先从周建议任务中选择（品牌方/小二优先 → 预估时间少优先）智能填充到390分钟</div>
                <div className="pl-4 text-slate-600">- 第3步：周智能填充后仍不足390分钟，到月建议任务中选择；仍不足时再加入延期未完成任务</div>
                <div className="pl-4 text-slate-600">- 总时间严格≤390分钟（6.5H）</div>
                <div>• <strong>周建议</strong>：截止日期在本周内（自然周：周一到周日）</div>
                <div>• <strong>月建议</strong>：截止日期在本月内（自然月：1号到月底）</div>
                <div className="text-slate-600 mt-1">• <strong>所有Tab排序</strong>：品牌方/小二优先 → 预估时间少→多（延期任务除外）</div>
              </div>
            </div>
          )}

          {/* A方案权重设置（仅A方案显示） */}
          {activePlan === 'A' && (
            <>
              <label className="text-xs text-slate-400 block mb-2">评分维度权重（0%-100%，0%表示不生效）</label>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">委派人权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.assigner}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, assigner: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">完成日期权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.endDate}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, endDate: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">任务周期权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.taskCycle}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, taskCycle: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">延误权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.delay}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, delay: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">滞留日期权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.retention}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, retention: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">依赖紧急度权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.dependencyUrgency}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, dependencyUrgency: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">优先级权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.priority}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, priority: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-300 w-24">预估时间权重</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreDimensions.estimatedTime}
                    onChange={(e) => setScoreDimensions({...scoreDimensions, estimatedTime: Math.min(100, Math.max(0, parseInt(e.target.value) || 0))})}
                    className="w-16 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-xs text-slate-400">%</span>
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-500">
                提示：建议比例 - 完成日期24%、延误19%、滞留14%、依赖紧急度14%、委派人10%、任务周期9%、预估时间5%、优先级4%（总计99%）。最终得分 = 各维度原始分 × 权重百分比
              </div>
            </>
          )}
        </div>
      )}

      {selectedExecutor && (
        <>
          {/* Tab切换和保存按钮 */}
          <div className="space-y-2">
            <div className="flex gap-2 flex-wrap items-center">
            <button
              onClick={() => setActiveTab('selected')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'selected'
                  ? 'bg-green-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              当天已选 ({savedTasks.length})
            </button>
            <button
              onClick={() => setActiveTab('fixed')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'fixed'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              固定工作/会议提醒 ({fixedDateReminders.length})
            </button>
            <button
              onClick={() => setActiveTab('today')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'today'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              当天建议 ({getRegularSuggestionTasks('today').length})
            </button>
            <button
              onClick={() => setActiveTab('week')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'week'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              周建议 ({getRegularSuggestionTasks('week').length})
            </button>
            <button
              onClick={() => setActiveTab('month')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'month'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              月建议 ({getRegularSuggestionTasks('month').length})
            </button>
            <button
              onClick={() => setActiveTab('overdue')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'overdue'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              延期任务 ({getRegularSuggestionTasks('overdue').length})
            </button>
            <button
              onClick={() => setActiveTab('noDate')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'noDate'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              无时间任务 ({getRegularSuggestionTasks('noDate').length})
            </button>
            <button
              onClick={handleSaveSelectedTasks}
              disabled={isSavingSelectedTasks}
              className="ml-auto px-3 py-1.5 rounded text-xs font-medium bg-green-600 text-white hover:bg-green-700 transition-colors disabled:cursor-wait disabled:opacity-60"
            >
              {isSavingSelectedTasks ? '保存并核对中…' : '保存已选任务'}
            </button>
            </div>

            <div className="flex gap-2 items-center overflow-x-auto border-t border-slate-700/70 pt-2 pb-1 [&>button]:shrink-0">
            <button
              onClick={() => setActiveTab('dailyPatrol')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'dailyPatrol'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              每日巡店 ({getDailyPatrolSummary().remainingItems})
            </button>
            <button
              onClick={() => setActiveTab('platformActivity')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'platformActivity'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              平台活动 ({platformActivityTasks.length})
            </button>
            <button
              onClick={() => setActiveTab('visual')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'visual'
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              日常视觉 ({getVisualGanttTasks().length})
            </button>
            <button
              onClick={() => setActiveTab('activityVisual')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'activityVisual'
                  ? 'bg-fuchsia-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              S级视觉 ({getActivityVisualGanttTasks().length})
            </button>
            <button
              onClick={() => setActiveTab('activityOperations')}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === 'activityOperations'
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              S级运营 ({activityOperationTasks.length})
            </button>
            </div>
          </div>

          {/* 当天已选统计版块 - 所有Tab都显示 */}
          {(activeTab === 'dailyPatrol' ? dailyPatrolTasks.length : getFilteredTasks().length) > 0 && (
            <div className="bg-[#1e293b] rounded-lg border border-slate-700 px-3 py-2">
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-4">
                  <span className="text-slate-400">
                    {getTabLabel(activeTab)}统计：
                  </span>
                  {activeTab === 'dailyPatrol' ? (
                    <>
                      <span className="text-amber-400 font-medium">未完成检查项 {getDailyPatrolSummary().remainingItems} 个</span>
                      <span className="text-rose-400 font-medium">未完成店铺 {getDailyPatrolSummary().remainingStores} 家</span>
                      <span className="text-emerald-400 font-medium">已完成 {getDailyPatrolSummary().totalItems - getDailyPatrolSummary().remainingItems}/{getDailyPatrolSummary().totalItems} 项</span>
                      <span className="text-blue-400 font-medium">剩余用时 {formatMinutesWithHours(getDailyPatrolSummary().remainingDuration)}</span>
                      <span className="text-cyan-400 font-medium">总用时 {formatMinutesWithHours(getDailyPatrolSummary().totalDuration)}</span>
                    </>
                  ) : (
                    <span className="text-amber-400 font-medium">剩余完成 {getTabStats().remaining} 个</span>
                  )}
                  {activeTab !== 'dailyPatrol' && (
                    <span className="text-blue-400 font-medium">预估耗时 {formatMinutesWithHours(getTabStats().remainingDuration)}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 任务列表 */}
          {fixedFlowSuggestionCount > 0 && (
            <div className="flex items-center gap-3 rounded-lg border border-cyan-500/25 bg-cyan-500/5 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-cyan-200">固定流程任务（{fixedFlowSuggestionCount}）</div>
                <div className="mt-0.5 text-[11px] text-slate-500">当前页默认隐藏流程步骤，按需展开查看</div>
              </div>
              <button
                type="button"
                onClick={() => setShowFixedFlowTasks(value => !value)}
                className="rounded-md border border-cyan-500/35 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-950/40"
                aria-expanded={showFixedFlowTasks}
              >
                {showFixedFlowTasks ? '隐藏固定流程' : '展开固定流程'}
              </button>
            </div>
          )}
          {mountedPersistentBoards.includes('visual') && (
            <div className={activeTab === 'visual' ? 'block' : 'hidden'}>
              <ActivityWorkbenchFrame
                workspace="daily"
                boardMode="ai-visual"
                className="h-[760px] min-h-[680px] rounded-xl border border-cyan-500/30"
              />
            </div>
          )}
          {mountedPersistentBoards.includes('platformActivity') && (
            <div className={activeTab === 'platformActivity' ? 'space-y-3' : 'hidden'}>
              <ActivityWorkbenchFrame
                boardMode="ai-platform"
                className="h-[760px] min-h-[680px] rounded-xl border border-indigo-500/30"
              />
              {renderResponsibleTaskCards(platformActivityTasks, {
                title: `当前负责人平台活动任务${selectedExecutorName ? ` · ${selectedExecutorName}` : ''}`,
                emptyText: '当前负责人暂无平台活动任务，请先在平台活动中设置负责人',
                accent: 'indigo',
              })}
            </div>
          )}
          {mountedPersistentBoards.includes('activityVisual') && (
            <div className={activeTab === 'activityVisual' ? 'space-y-3' : 'hidden'}>
              <ActivityWorkbenchFrame
                boardMode="ai-visual"
                className="h-[760px] min-h-[680px] rounded-xl border border-fuchsia-500/30"
              />
              {renderResponsibleTaskCards(activityVisualCardTasks, {
                title: `当前负责人S级视觉任务${selectedExecutorName ? ` · ${selectedExecutorName}` : ''}`,
                emptyText: '当前负责人暂无S级视觉任务',
                accent: 'fuchsia',
              })}
              {renderTaskExecutionReport(activityVisualCardTasks, {
                title: 'S级视觉执行总结',
                description: '按当前负责人显示实际完成内容、未做内容和统计用时',
                accent: 'fuchsia',
              })}
            </div>
          )}
          {mountedPersistentBoards.includes('activityOperations') && (
            <div className={activeTab === 'activityOperations' ? 'space-y-3' : 'hidden'}>
              <div className="flex items-center justify-end gap-2 rounded-lg border border-orange-500/25 bg-orange-500/5 px-3 py-2">
                <div className="mr-auto flex items-center gap-4 text-xs">
                  <span className="text-orange-200">任务 {activityOperationTasks.length} 项</span>
                  <span className="text-amber-300">未完成 {activityOperationTasks.filter(task => !isCompletedTask(task)).length} 项</span>
                  <span className="text-blue-300">剩余用时 {formatMinutesWithHours(activityOperationRemainingMinutes)}</span>
                </div>
                <label htmlFor="activity-operations-owner" className="text-xs font-medium text-orange-200">
                  负责人筛选
                </label>
                <select
                  id="activity-operations-owner"
                  value={activityOperationsExecutor}
                  onChange={(event) => setActivityOperationsExecutor(event.target.value)}
                  className="min-w-44 rounded-md border border-orange-400/35 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none focus:border-orange-300"
                >
                  <option value="__all_operations__">所有人（不含视觉部）</option>
                  {users.map((user) => (
                    <option key={normalizeId(user.id)} value={normalizeId(user.id)}>
                      {user.display_name || user.username}
                    </option>
                  ))}
                </select>
              </div>
              <ActivityWorkbenchFrame
                boardMode="ai-operations"
                selectedExecutor={activityOperationsExecutorName}
                className="h-[760px] min-h-[680px] rounded-xl border border-orange-500/30"
              />
              {renderResponsibleTaskCards(activityOperationTasks, {
                title: '负责人S级运营任务',
                emptyText: '当前负责人暂无S级运营任务',
                accent: 'orange',
              })}
              {renderTaskExecutionReport(activityOperationTasks, {
                title: 'S级运营执行报表',
                description: '按负责人显示实际完成内容与仍缺少的工作内容',
                accent: 'orange',
              })}
            </div>
          )}
          {PERSISTENT_BOARD_TABS.includes(activeTab as PersistentBoardTab) ? null : visualArrangements.length < 0 ? (
            // 视觉安排 tab - 使用与其他板块相同的卡片式布局
            <div className="grid grid-cols-3 gap-3">
              {visualArrangements.length === 0 ? (
                <div className="col-span-3 bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-8 text-center">
                  <div className="text-slate-400 text-sm">
                    暂无视觉安排数据，请在工作规划页面同步任务
                  </div>
                </div>
              ) : (
                visualArrangements.flatMap((row) => 
                  Object.entries(row.day_data || {}).map(([date, content]: [string, any]) => {
                    // 解析内容：负责人 - 项目 - 具体工作
                    const contentStr = content as string;
                    const parts = contentStr.split('-');
                    const person = parts[0] || '';
                    const project = parts[1] || '';
                    const work = parts.slice(2).join('-') || row.extra || '';
                    const isCompleted = contentStr.includes('-完成');
                    const assignees = row.assignee_names || row.assignees || [];
                    
                    return (
                      <div
                        key={`${row.id}-${date}`}
                        className={`bg-[#1e293b] rounded-lg border p-3 transition-all ${
                          isCompleted
                            ? 'border-red-500 border-solid'
                            : 'border-dashed border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1">
                            <div className="text-sm font-medium text-white mb-1">
                              {work || project}
                            </div>
                            <div className="text-xs text-slate-400 space-y-0.5">
                              {project && <div>项目：{project}</div>}
                              {person && <div>负责人：{person}</div>}
                              {assignees.length > 0 && (
                                <div className="flex items-center gap-1 flex-wrap">
                                  <span>执行人：</span>
                                  {assignees.map((assignee: string) => (
                                    <span
                                      key={assignee}
                                      className="px-1.5 py-0.5 bg-blue-600/20 text-blue-400 text-[10px] rounded border border-blue-600/30"
                                    >
                                      {getExecutorName(assignee)}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div>日期：{date}</div>
                            </div>
                          </div>
                          <div className="flex-shrink-0 ml-2">
                            <span
                              className={`px-2 py-1 rounded text-xs font-medium ${
                                isCompleted
                                  ? 'bg-red-600/20 text-red-400 border border-red-600/30'
                                  : 'bg-blue-600/20 text-blue-400 border border-blue-600/30'
                              }`}
                            >
                              {isCompleted ? '已完成' : '进行中'}
                            </span>
                          </div>
                        </div>

                        {/* 状态变更按钮 */}
                        <div className="flex gap-2 mt-2">
                          <button
                            onClick={() => syncVisualTaskStatus(row, date, isCompleted ? '未开始' : '已完成')}
                            className={`flex-1 px-2 py-1 rounded text-xs font-medium transition-colors ${
                              isCompleted
                                ? 'bg-slate-700 hover:bg-slate-600 text-white'
                                : 'bg-green-600/20 hover:bg-green-600/30 text-green-400 border border-green-600/30'
                            }`}
                          >
                            {isCompleted ? '标记未开始' : '标记已完成'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )
              )}
            </div>
          ) : activeTab === 'dailyPatrol' ? (
            <div className="space-y-2">
              {dailyPatrolTasks.length === 0 ? (
                <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-8 text-center">
                  <div className="text-slate-400 text-sm">
                    暂无该执行人今天的巡店任务
                  </div>
                </div>
              ) : (
                getDailyPatrolStoreGroups().map((store) => {
                  const expanded = expandedDailyPatrolStores.has(store.key);
                  const complete = store.remaining === 0;
                  return (
                    <section key={store.key} className="overflow-hidden rounded-lg border border-slate-700 bg-[#152031]">
                      <button
                        type="button"
                        onClick={() => toggleDailyPatrolStore(store.key)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-800/55"
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${complete ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                        <strong className="min-w-0 flex-1 whitespace-normal break-words text-sm text-white">{store.name}</strong>
                        <span className="text-xs text-slate-400">负责人：{store.owner}</span>
                        <span className="rounded border border-teal-500/45 bg-teal-500/12 px-2 py-0.5 text-[10px] font-semibold text-teal-200">每日巡事 · 每日巡店</span>
                        <span className={`rounded-md border px-2 py-1 text-xs font-semibold ${complete ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300' : 'border-amber-500/40 bg-amber-950/30 text-amber-300'}`}>
                          {store.completed}/{store.items.length} 完成
                        </span>
                        <span className="min-w-[120px] text-right text-xs text-blue-300">
                          用时 {formatDurationCompact(store.totalDuration)}
                          {!complete && store.remainingDuration > 0 ? ' · 剩' + formatDurationCompact(store.remainingDuration) : ''}
                        </span>
                        <span className={`min-w-[76px] text-right text-xs font-medium ${complete ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {complete ? '全部完成' : '未完成 ' + store.remaining + ' 项'}
                        </span>
                        <span className="text-xs text-slate-400">{expanded ? '收起' : '查看详情'}</span>
                      </button>
                      {expanded && (
                        <div className="border-t border-slate-700 bg-[#0f1825] px-4 py-2">
                          {store.items.map((task, index) => (
                            <div key={task.id} className="grid grid-cols-[32px_minmax(150px,1fr)_76px_90px_90px_minmax(120px,1.2fr)] items-center gap-3 border-b border-slate-800 py-2 text-xs last:border-b-0">
                              <span className="text-slate-500">{index + 1}</span>
                              <span className={task.status === 'done' ? 'text-slate-500 line-through' : 'text-slate-200'}>{task.statement || task.dimension || task.post || '巡店检查'}</span>
                              <span className={task.status === 'done' ? 'text-emerald-400' : task.status === 'doing' ? 'text-blue-400' : 'text-slate-400'}>{task.status === 'done' ? '已完成' : task.status === 'doing' ? '进行中' : '未进行'}</span>
                              <span className="text-slate-400">{task.owner}</span>
                              <span className={task.durationMinutes > 0 ? 'font-medium text-blue-300' : 'text-slate-600'}>{formatDurationCompact(task.durationMinutes)}</span>
                              <span className="truncate text-slate-500">{task.note || task.content || '暂无记录'}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })
              )}
            </div>
          ) : (
          <div className="space-y-3">
            {visibleSuggestionTasks.length === 0 ? (
              <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-8 text-center">
                <div className="text-slate-400 text-sm">
                  {fixedFlowSuggestionCount > 0
                    ? '固定流程任务当前已隐藏，可点击上方按钮展开'
                    : activeTab === 'fixed'
                    ? '暂无该执行人的固定工作/会议提醒'
                    : '暂无' + getTabLabel(activeTab) + '任务'}
                </div>
              </div>
            ) : (
              projectTaskGroups.map(({ project, items }) => {
                const collapsed = collapsedProjectGroups.has(projectGroupKey(project));
                const completed = items.filter(isCompletedTask).length;
                return (
                <section key={project} className="overflow-hidden rounded-xl border border-cyan-700/35 bg-[#101a2a] shadow-[0_10px_28px_rgba(2,8,23,0.2)]">
                  <button
                    type="button"
                    onClick={() => toggleProjectGroup(project)}
                    className="flex w-full items-center gap-3 border-b border-cyan-900/45 bg-gradient-to-r from-cyan-950/45 via-slate-900/75 to-slate-900/35 px-4 py-3 text-left hover:from-cyan-950/65"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/10 text-sm text-cyan-300">{collapsed ? '›' : '⌄'}</span>
                    <strong className="min-w-0 flex-1 whitespace-normal break-words text-sm text-cyan-100">{project}</strong>
                    <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] text-blue-300">任务 {items.length} 项</span>
                    {completed > 0 && <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">已完成 {completed} 项</span>}
                    <span className="text-[11px] text-slate-400">{collapsed ? '展开' : '收起'}</span>
                  </button>
                  {!collapsed && (
                  <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-2 xl:grid-cols-3">
                  {items.map((task, index) => (
                <div
                  key={task.id}
                  className={`bg-[#1e293b] rounded-lg border p-3 transition-all ${
                    task.isMustDo
                      ? 'border-green-500 border-solid'
                      : 'border-dashed border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {/* 勾选框 */}
                    {task.category !== 'activity_schedule' && (
                      <input
                        type="checkbox"
                        checked={task.isMustDo}
                        onChange={() => toggleMustDo(task.id, activeTab === 'fixed')}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500"
                      />
                    )}

                    {/* 任务内容 */}
                    <div className="flex-1 min-w-0">
                      <div className="mb-1 flex flex-wrap items-start gap-2">
                        <span className="text-xs font-medium text-blue-400">#{task.order}</span>
                        <h3 className="min-w-[160px] flex-1 whitespace-normal break-words text-sm font-semibold leading-5 text-white">
                          {task.name || task.content || task.childTasks?.[0]?.name || '未命名任务'}
                        </h3>
                        {renderTaskSourceTags(task)}
                        {fixedFlowTaskMeta(task) && (
                          <span
                            className="shrink-0 rounded border border-cyan-500/45 bg-cyan-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-cyan-300"
                            title={fixedFlowTaskMeta(task)!.title}
                          >
                            {fixedFlowTaskMeta(task)!.label}
                          </span>
                        )}
                        {(activeTab === 'today' || activeTab === 'selected') && resolveDispatchSource(task) && (
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${getDispatchSourceMeta(resolveDispatchSource(task)!).className}`}
                            title="任务进入当天已选前的来源"
                          >
                            {getDispatchSourceMeta(resolveDispatchSource(task)!).label}
                          </span>
                        )}
                        {(activeTab === 'today' || activeTab === 'selected') && resolveTaskDepartment(task) && (
                          <span
                            className="shrink-0 rounded border border-slate-500/50 bg-slate-700/60 px-1.5 py-0.5 text-[11px] font-medium text-slate-200"
                            title="任务所属部门"
                          >
                            {resolveTaskDepartment(task)}
                          </span>
                        )}
                        {task.isMustDo && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-green-600/20 text-green-400 border border-green-600/30">
                            必须完成
                          </span>
                        )}
                        {task.childTasks && task.childTasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedFixedTaskIds(current => {
                              const next = new Set(current);
                              if (next.has(task.id)) next.delete(task.id); else next.add(task.id);
                              return next;
                            })}
                            className="ml-auto shrink-0 rounded border border-violet-500/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/20"
                          >
                            {expandedFixedTaskIds.has(task.id) ? '收起子任务' : `展开子任务（${task.childTasks.length}）`}
                          </button>
                        )}
                      </div>

                      {/* 工作内容描述 - 卡片主内容区 */}
                      {task.content && (
                        <div className="bg-slate-800/50 rounded p-2 mb-1.5">
                          <div className="text-xs text-slate-300 leading-relaxed">
                            <span className="text-yellow-400 font-medium">工作内容：</span>
                            {task.content}
                          </div>
                        </div>
                      )}

                      {/* 任务详情 */}
                      <div className="grid grid-cols-2 gap-1 mb-1">
                        {task.project && (
                          <div className="text-xs text-slate-400">
                            <span className="text-slate-500">项目：</span>
                            {task.project}
                          </div>
                        )}
                        {task.brand && (
                          <div className="text-xs text-slate-400">
                            <span className="text-slate-500">品牌：</span>
                            {task.brand}
                          </div>
                        )}
                        {task.platform && (
                          <div className="text-xs text-slate-400">
                            <span className="text-slate-500">平台：</span>
                            {task.platform}
                          </div>
                        )}
                        {renderTaskPeople(task)}
                        {task.category === 'activity_schedule' && (
                          <div className="col-span-2 text-xs text-slate-400">
                            <span className="text-slate-500">排期：</span>
                            {formatActivityDateTime(task.start_date)}—{formatActivityDateTime(task.end_date)}
                          </div>
                        )}
                        {task.assigner_id && getAssignerName(task.assigner_id) && (
                          <div className="text-xs text-slate-400">
                            <span className="text-slate-500">委派人：</span>
                            {getAssignerName(task.assigner_id)}
                          </div>
                        )}
                        {task.category !== 'activity_schedule' && task.end_date && (
                          <div className="text-xs text-slate-400">
                            <span className="text-slate-500">截止日期：</span>
                            {new Date(task.end_date).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })}
                          </div>
                        )}
                      </div>
                      {task.category !== 'activity_schedule' && renderTaskProgress(task)}
                      {task.category !== 'activity_schedule' && renderCompletionDatesEditor(task)}
                      {task.childTasks && task.childTasks.length > 0 && expandedFixedTaskIds.has(task.id) && (
                        <div className="mt-3 space-y-2 border-t border-violet-500/25 pt-3">
                          {task.childTasks.map((child, childIndex) => (
                            <div key={child.id} className="rounded-lg border border-violet-500/30 bg-[#111b2a] p-2.5">
                              <div className="flex flex-wrap items-start gap-2">
                                <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">子任务 {childIndex + 1}</span>
                                <strong className="min-w-0 flex-1 text-xs text-white">{child.name}</strong>
                                {renderTaskSourceTags(child)}
                                <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${priorityStyle(child.priority).className}`}>
                                  <i className={`h-1.5 w-1.5 rounded-full ${priorityStyle(child.priority).dot}`} />
                                  {priorityStyle(child.priority).label}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openStatusChange(child.id)}
                                  className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                                >状态变更</button>
                              </div>
                              {child.content && <p className="mt-2 text-xs leading-relaxed text-slate-300"><span className="text-yellow-400">工作内容：</span>{child.content}</p>}
                              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                                {renderTaskPeople(child)}
                              </div>
                              {renderTaskProgress(child, true)}
                              {renderCompletionDatesEditor(child)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 优先级标签和按钮 */}
                    <div className="flex-shrink-0 flex flex-col gap-1">
                      <select
                        value={task.priority}
                        disabled={savingPriorityIds.has(task.id)}
                        onChange={(event) => void persistTaskPriority(task, event.target.value as Task['priority'])}
                        className={`rounded border px-1.5 py-0.5 text-xs font-medium outline-none ${priorityStyle(task.priority).className} disabled:opacity-60`}
                        title="选择并立即保存任务级别"
                      >
                        <option value="high">高级别</option>
                        <option value="medium">中级别</option>
                        <option value="low">低级别</option>
                      </select>
                      {task.category === 'activity_schedule' && (
                        <span className="rounded border border-indigo-500/40 bg-indigo-500/15 px-1.5 py-0.5 text-xs font-medium text-indigo-300">
                          平台同步
                        </span>
                      )}
                      {task.isMustDo && (
                        <button
                          onClick={() => activeTab === 'selected' ? removeFromSelected(task.id) : toggleMustDo(task.id, activeTab === 'fixed')}
                          className="px-2 py-0.5 rounded text-xs font-medium bg-red-600/20 text-red-400 border border-red-600/30 hover:bg-red-600/30 transition-colors"
                          title="从已选列表移除"
                        >
                          移除
                        </button>
                      )}
                      {task.category !== 'activity_schedule' && (
                        <button
                          onClick={() => openStatusChange(task.id)}
                          className="px-2 py-0.5 rounded text-xs font-medium bg-green-600/20 text-green-400 border border-green-600/30 hover:bg-green-600/30 transition-colors"
                          title="变更任务状态"
                        >
                          状态变更
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                  ))}
                  </div>
                  )}
                </section>
                );
              })
            )}
          </div>
          )}

          {/* 状态变更弹窗 */}
          {statusChangeTaskId && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
              <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-6 max-w-md w-full mx-4">
                <h3 className="text-lg font-semibold text-white mb-4">变更任务状态</h3>
                <div className="space-y-3">
                  <button
                    onClick={() => changeTaskStatus(statusChangeTaskId, 'draft')}
                    className="w-full px-4 py-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium transition-colors text-left flex items-center justify-between"
                  >
                    <span>未进行（草稿）</span>
                    <span className="text-xs text-slate-400">进度 0%</span>
                  </button>
                  <button
                    onClick={() => changeTaskStatus(statusChangeTaskId, 'active')}
                    className="w-full px-4 py-3 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-600/30 text-sm font-medium transition-colors text-left flex items-center justify-between"
                  >
                    <span>进行中</span>
                    <span className="text-xs text-slate-400">保持当前进度</span>
                  </button>
                  <button
                    onClick={() => changeTaskStatus(statusChangeTaskId, 'paused')}
                    className="w-full px-4 py-3 rounded-lg bg-orange-600/20 hover:bg-orange-600/30 text-orange-400 border border-orange-600/30 text-sm font-medium transition-colors text-left flex items-center justify-between"
                  >
                    <span>已暂停</span>
                    <span className="text-xs text-slate-400">保持当前进度</span>
                  </button>
                  <button
                    onClick={() => changeTaskStatus(statusChangeTaskId, 'completed')}
                    className="w-full px-4 py-3 rounded-lg bg-green-600/20 hover:bg-green-600/30 text-green-400 border border-green-600/30 text-sm font-medium transition-colors text-left flex items-center justify-between"
                  >
                    <span>已完成</span>
                    <span className="text-xs text-slate-400">进度 100%</span>
                  </button>
                </div>
                <button
                  onClick={closeStatusChange}
                  className="w-full mt-4 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm transition-colors"
                >
                  取消
                </button>
              </div>
            </div>
          )}

          {/* 统计卡片 */}
          <div className="grid grid-cols-5 gap-3">
            <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
              <div className="text-xs text-slate-400 mb-1">当天建议</div>
              <div className="text-lg font-semibold text-white">
                {suggestedTasks.filter((t) => t.suggestionType === 'today').length}
              </div>
            </div>
            <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
              <div className="text-xs text-slate-400 mb-1">周建议</div>
              <div className="text-lg font-semibold text-white">
                {suggestedTasks.filter((t) => t.suggestionType === 'week').length}
              </div>
            </div>
            <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
              <div className="text-xs text-slate-400 mb-1">月建议</div>
              <div className="text-lg font-semibold text-white">
                {suggestedTasks.filter((t) => t.suggestionType === 'month').length}
              </div>
            </div>
            <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
              <div className="text-xs text-slate-400 mb-1">延期任务</div>
              <div className="text-lg font-semibold text-white">
                {suggestedTasks.filter((t) => t.suggestionType === 'overdue').length}
              </div>
            </div>
            <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
              <div className="text-xs text-slate-400 mb-1">无日期任务</div>
              <div className="text-lg font-semibold text-white">
                {suggestedTasks.filter((t) => t.suggestionType === 'noDate').length}
              </div>
            </div>
            <div className="bg-[#1e293b] rounded-lg border border-dashed border-slate-700 p-3">
              <div className="text-xs text-slate-400 mb-1">当天已选</div>
              <div className="text-lg font-semibold text-green-400">
                {suggestedTasks.filter((t) => t.isMustDo).length}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
