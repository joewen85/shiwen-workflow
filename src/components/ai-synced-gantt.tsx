'use client';

import { useMemo } from 'react';

type GanttUser = {
  id?: unknown;
  username?: string;
  display_name?: string;
};

export type SyncedGanttTask = {
  id: string;
  name?: string;
  project?: string;
  brand?: string;
  platform?: string;
  department?: string;
  start_date?: string;
  end_date?: string;
  executor_id?: unknown;
  executor_ids?: unknown[];
  executor?: GanttUser | null;
  executors?: GanttUser[];
  status?: string;
  progress?: number;
};

type Props = {
  tasks: SyncedGanttTask[];
  users: GanttUser[];
  currentUserId?: unknown;
  emptyText: string;
  sourceLabel: string;
  accent: 'cyan' | 'fuchsia' | 'indigo';
  notice?: string;
  highlightLabel?: string;
};

const DAY_WIDTH = 36;
const DAY_MS = 24 * 60 * 60 * 1000;

function normalize(value: unknown) {
  if (Array.isArray(value) && value.length === 16 && value.every(item => typeof item === 'number')) {
    const hex = value.map(item => item.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`.toLowerCase();
  }
  if (value && typeof value === 'object' && 'data' in value) {
    return normalize((value as { data?: unknown }).data);
  }
  return String(value ?? '').trim().toLocaleLowerCase('zh-CN');
}

function dateKey(value: unknown) {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : '';
}

function parseDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(value: string, amount: number) {
  const date = parseDate(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function dayDiff(start: string, end: string) {
  return Math.round((parseDate(end).getTime() - parseDate(start).getTime()) / DAY_MS);
}

function taskExecutorNames(task: SyncedGanttTask, users: GanttUser[]) {
  const rawIds = [task.executor_id, ...(Array.isArray(task.executor_ids) ? task.executor_ids : [])]
    .filter(value => Boolean(normalize(value)));
  const names = [
    task.executor?.display_name,
    task.executor?.username,
    ...(task.executors || []).flatMap(user => [user.display_name, user.username]),
  ].map(value => String(value || '').trim()).filter(Boolean);
  for (const rawId of rawIds) {
    const id = normalize(rawId);
    const user = users.find(item => [item.id, item.username, item.display_name].some(value => normalize(value) === id));
    if (user) names.push(String(user.display_name || user.username || '').trim());
    else if (id !== normalize('待分配')) names.push(String(rawId));
  }
  return [...new Set(names.filter(Boolean))];
}

function isMyTask(task: SyncedGanttTask, users: GanttUser[], currentUserId: unknown) {
  const currentId = normalize(currentUserId);
  if (!currentId) return false;
  const currentUser = users.find(user => normalize(user.id) === currentId);
  const currentCandidates = new Set([
    currentId,
    normalize(currentUser?.username),
    normalize(currentUser?.display_name),
  ].filter(Boolean));
  return [
    task.executor_id,
    ...(Array.isArray(task.executor_ids) ? task.executor_ids : []),
    task.executor?.username,
    task.executor?.display_name,
    ...(task.executors || []).flatMap(user => [user.id, user.username, user.display_name]),
  ].some(value => currentCandidates.has(normalize(value)));
}

export default function AISyncedGantt({
  tasks,
  users,
  currentUserId,
  emptyText,
  sourceLabel,
  accent,
  notice,
  highlightLabel = '我的',
}: Props) {
  const view = useMemo(() => {
    const rows = tasks.map(task => ({
      task,
      start: dateKey(task.start_date),
      end: dateKey(task.end_date) || dateKey(task.start_date),
    }));
    const dates = rows.flatMap(row => [row.start, row.end]).filter(Boolean).sort();
    const today = new Date().toISOString().slice(0, 10);
    const start = dates.length ? addDays(dates[0], -1) : today.slice(0, 8) + '01';
    const end = dates.length ? addDays(dates.at(-1) || dates[0], 1) : addDays(start, 30);
    const days = Array.from({ length: Math.max(1, dayDiff(start, end) + 1) }, (_, index) => addDays(start, index));
    return { rows, start, days };
  }, [tasks]);

  if (!tasks.length) {
    return <div className="rounded-lg border border-dashed border-slate-700 bg-[#101c2c] p-8 text-center text-sm text-slate-400">{emptyText}</div>;
  }

  const barClass = accent === 'cyan'
    ? 'border-cyan-300 bg-cyan-500/75 text-white'
    : accent === 'fuchsia'
      ? 'border-fuchsia-300 bg-fuchsia-500/75 text-white'
      : 'border-indigo-300 bg-indigo-500/75 text-white';

  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-blue-700/60 bg-blue-950/35 px-3 py-2 text-xs text-blue-200">
        {notice || <>本板块直接读取“{sourceLabel}”甘特图，不另外生成任务，也不按执行人筛选；当前账号负责的排期使用亮绿色并标注“我的”。</>}
      </div>
      <div className="overflow-auto rounded-lg border border-slate-700 bg-[#0c1725]">
        <div style={{ minWidth: 310 + view.days.length * DAY_WIDTH }}>
          <div className="flex h-12 border-b border-slate-700 bg-[#132238]">
            <div className="sticky left-0 z-20 flex w-[310px] shrink-0 items-center border-r border-slate-700 bg-[#132238] px-3 text-xs font-semibold text-slate-200">
              工作内容 / 执行人
            </div>
            <div className="flex" style={{ width: view.days.length * DAY_WIDTH }}>
              {view.days.map(day => {
                const date = parseDate(day);
                const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
                return (
                  <div key={day} className={`flex w-9 shrink-0 flex-col items-center justify-center border-r border-slate-700/70 text-[10px] ${weekend ? 'bg-amber-950/25 text-amber-300' : 'text-slate-400'}`}>
                    <span>{Number(day.slice(8))}</span>
                    <span>周{'日一二三四五六'[date.getUTCDay()]}</span>
                  </div>
                );
              })}
            </div>
          </div>
          {view.rows.map(({ task, start, end }) => {
            const mine = isMyTask(task, users, currentUserId);
            const owners = taskExecutorNames(task, users);
            const unassigned = owners.length === 0;
            const left = start ? Math.max(0, dayDiff(view.start, start)) * DAY_WIDTH + 2 : 0;
            const width = start && end ? Math.max(1, dayDiff(start, end) + 1) * DAY_WIDTH - 4 : 0;
            return (
              <div key={task.id} className="flex h-14 border-b border-slate-800 last:border-b-0">
                <div className="sticky left-0 z-10 flex w-[310px] shrink-0 items-center justify-between gap-2 border-r border-slate-700 bg-[#101d2d] px-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-100" title={task.name}>{task.name || '未命名工作'}</div>
                    <div className="truncate text-[10px] text-slate-500">{[task.project, task.brand, task.platform].filter(Boolean).join(' · ')}</div>
                  </div>
                  <div className={`max-w-[112px] shrink-0 truncate rounded px-1.5 py-0.5 text-[10px] ${mine ? 'bg-emerald-500/20 font-semibold text-emerald-300 ring-1 ring-emerald-400/60' : 'bg-slate-800 text-slate-400'}`} title={owners.join('、') || '待分配'}>
                    {mine ? `${highlightLabel} · ` : ''}{owners.join('、') || '待分配'}
                  </div>
                </div>
                <div className="relative" style={{ width: view.days.length * DAY_WIDTH }}>
                  <div className="absolute inset-0 flex">{view.days.map(day => <div key={day} className="w-9 shrink-0 border-r border-slate-800" />)}</div>
                  {start && end ? (
                    <div
                      className={`absolute top-3 flex h-8 items-center overflow-hidden rounded border px-2 text-[10px] font-medium shadow ${mine ? 'border-emerald-200 bg-emerald-500 text-slate-950 shadow-emerald-500/30' : unassigned ? 'border-slate-500 bg-slate-700 text-slate-300' : barClass}`}
                      style={{ left, width }}
                      title={`${task.name || '未命名工作'}｜${owners.join('、') || '待分配'}｜${start}—${end}`}
                    >
                      <span className="truncate">{mine ? `${highlightLabel} · ` : ''}{task.name}</span>
                    </div>
                  ) : <span className="absolute left-3 top-5 text-[10px] text-slate-500">未排期</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
