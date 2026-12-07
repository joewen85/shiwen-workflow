import { researchIdeasCategory, researchScheduleCategory } from '@/lib/product-development';
import { Buffer } from 'node:buffer';
import { BoardSource, BoardTask, boardToday } from './task-board-statistics';
type Row = Record<string, any>;
const text = (value: unknown) => String(value ?? '').trim();
const split = (value: unknown) => text(value).split(/[,，、;；\n]+/).map(value => value.trim()).filter(Boolean);
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
export function calendarDate(value: unknown): string | null {
  const match = text(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  if (Number(match[1]) < 2000 || Number(match[1]) > 2200) return null;
  const date = new Date(match[0] + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === match[0] ? match[0] : null;
}
function minutes(value: unknown) {
  const label = text(value).toLowerCase();
  if (!label || /不确定|未知|无/.test(label)) return null;
  const hours = label.match(/(\d+(?:\.\d+)?)\s*(?:小时|h(?:ours?)?)/i);
  const minutePart = label.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分|min(?:utes?)?|m)(?!s)/i);
  const seconds = label.match(/(\d+(?:\.\d+)?)\s*(?:秒|s(?:ec(?:onds?)?)?)/i);
  if (hours || minutePart || seconds) {
    const result = Number(hours?.[1] || 0) * 60 + Number(minutePart?.[1] || 0) + Number(seconds?.[1] || 0) / 60;
    return result > 0 ? result : null;
  }
  const number = Number(label.replace(/,/g, ''));
  return Number.isFinite(number) && number > 0 ? number : null;
}
function completionDates(...values: unknown[]) {
  return unique(values.flatMap(value => Array.isArray(value) ? value : [value])
    .map(calendarDate).filter((value): value is string => Boolean(value))).sort();
}
function status(value: unknown, progress = 0): BoardTask['status'] {
  const label = text(value);
  if (progress >= 100 || ['completed', 'archived', '已完成'].includes(label)) return 'completed';
  if (label === 'unknown' || label === '未记录') return 'unknown';
  return progress > 0 || ['active', 'in_progress', 'paused', '进行中', '已暂停'].includes(label) ? 'in_progress' : 'not_started';
}
const cancelled = (value: unknown) => ['cancelled', '取消', '已取消'].includes(text(value));
function monday(date: string) { const value = new Date(date + 'T00:00:00Z'); value.setUTCDate(value.getUTCDate() - (value.getUTCDay() + 6) % 7); return value.toISOString().slice(0, 10); }
function meta(notes: unknown): { currentWeek: string; history: { week: string; status: string; completionDate?: string; completionDates?: string[] }[]; completionDate?: string; completionDates?: string[] } | null {
  const match = text(notes).match(/\[\[FW_WEEK_META:([A-Za-z0-9_-]+)\]\]\s*$/);
  try { const parsed = match ? JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8')) : null;
    return parsed && typeof parsed.currentWeek === 'string' ? { currentWeek: parsed.currentWeek, history: Array.isArray(parsed.history) ? parsed.history : [], completionDate: text(parsed.completionDate), completionDates: completionDates(parsed.completionDates, parsed.completionDate) } : null;
  } catch { return null; }
}
export function buildBoardTasks(data: { workflows: Row[]; fixedWorks: Row[]; meetings: Row[]; patrolTables: Row[]; profiles: Row[]; shops?: Row[] }, cutoff: string, input = new Date()) {
  const today = boardToday(input), tasks = new Map<string, BoardTask>(), warnings: string[] = [];
  const profiles = new Map(data.profiles.map(profile => [text(profile.id), profile])), aliases = new Map<string, string[]>();
  for (const profile of data.profiles) for (const name of unique([text(profile.display_name), text(profile.username)])) {
    const key = name.toLowerCase(); aliases.set(key, unique([...(aliases.get(key) || []), text(profile.id)]));
  }
  function owners(ids: string[], names: string[]) {
    const resultIds = unique(ids), resultNames = [...names];
    for (const name of names) { const matches = aliases.get(name.toLowerCase()) || [], id = matches.length === 1 ? matches[0] : 'name:' + name.toLowerCase(); if (!resultIds.includes(id)) resultIds.push(id); }
    for (const id of resultIds) { const profile = profiles.get(id); if (profile) resultNames.push(text(profile.display_name || profile.username || id)); }
    return { ownerIds: resultIds, ownerNames: resultIds.map((id, index) => {
      const profile = profiles.get(id);
      return profile ? text(profile.display_name || profile.username || id) : id.startsWith('name:') ? (names.find(name => name.toLowerCase() === id.slice(5)) || id.slice(5)) : resultNames[index] || id;
    }) };
  }
  function add(task: BoardTask) { if ((task.dueDate || task.createdDate || '') <= cutoff) tasks.set(task.id, task); }
  const excluded = (kind: string) => {
    const current = data.workflows.filter(row => row.category === kind).sort((a, b) => text(b.updated_at || b.created_at).localeCompare(text(a.updated_at || a.created_at)))[0];
    const workspace = current?.canvas_data?.activityWorkspace || {};
    return new Set<string>([
      ...(Array.isArray(workspace.deletedProjects) ? workspace.deletedProjects : []),
      ...(Array.isArray(workspace.hiddenProjects) ? workspace.hiddenProjects : []),
      ...(Array.isArray(workspace.templateProjects) ? workspace.templateProjects : []),
    ].map(text).filter(Boolean));
  };
  const excludedDaily = excluded('daily_workspace'), excludedActivity = excluded('activity_workspace');
  const shopRows = data.shops || [];
  const shopById = new Map(shopRows.map(shop => [text(shop.id), shop]));
  const shopByName = new Map(shopRows.map(shop => [text(shop.shop_name || shop.name).toLowerCase(), shop]));
  const shopInfo = (id: unknown, name: unknown): Row => shopById.get(text(id)) || shopByName.get(text(name).toLowerCase()) || {};
  for (const row of data.workflows) {
    if (['activity_workspace', 'daily_workspace', researchIdeasCategory, researchScheduleCategory].includes(row.category) || cancelled(row.status)) continue;
    const activityTask = row.canvas_data?.activityTask;
    if (cancelled(activityTask?.status)) continue;
    const fixed = row.category === 'fixed_flow_task' || Boolean(activityTask?.fixedFlowId);
    const source: BoardSource = fixed ? 'fixedFlow' : row.category === 'activity' ? 'activity' : row.category === 'daily_activity' ? 'daily' : 'work';
    if (activityTask?.templateOnly === true) continue;
    if (!fixed && (source === 'activity' ? excludedActivity : source === 'daily' ? excludedDaily : new Set()).has(text(activityTask?.department || row.project))) continue;
    const participants: Row[] = Array.isArray(row.collaborators) ? row.collaborators : [];
    const ids = unique([...(row.executor_ids || []), text(row.executor_id), ...participants.filter(person => person.role === 'executor').map(person => text(person.id))]);
    const people = owners(ids, unique([...(activityTask?.owners || []), ...split(activityTask?.owner)]));
    const progress = Math.min(100, Math.max(0, Number(row.progress) || 0)), state = status(row.status, progress);
    const id = fixed && activityTask?.fixedFlowId && activityTask?.fixedFlowStepUid ? `flow:${activityTask.fixedFlowId}:${activityTask.fixedFlowStepUid}` : 'workflow:' + text(row.id);
    const storedActualDates = completionDates(row.actual_completion_dates, row.canvas_data?.actualCompletionDates, activityTask?.actualCompletionDates);
    // 已完成报表只认明确填写的实际完成日期；更新时间、计划日期都不能代替。
    const actualDates = storedActualDates;
    const reportSource = source === 'activity'
      ? (/视觉|设计/.test(text(row.department)) ? 'S级活动 · S级视觉' : 'S级活动 · S级运营')
      : source === 'daily' ? '日常专属 · 日常视觉' : undefined;
    if (!tasks.has(id) || row.category === 'fixed_flow_task') add({ id, name: text(row.name || activityTask?.title || '未命名任务'), source, reportSource,
      dueDate: activityTask?.fixedFlowEndPending ? null : calendarDate(row.end_date), createdDate: calendarDate(row.created_at),
      status: state, progress: state === 'completed' ? 100 : progress, minutes: minutes(row.estimated_time), ...people,
      project: text(row.project || activityTask?.department), brand: text(row.brand || activityTask?.subItem),
      platform: text(row.platform || activityTask?.platform), workContent: text(row.description || row.content || activityTask?.workContent), completionDates: actualDates });
  }

  const activityWorkspaceRow = data.workflows.filter(row => row.category === 'activity_workspace')
    .sort((a, b) => text(b.updated_at || b.created_at).localeCompare(text(a.updated_at || a.created_at)))[0];
  const activityWorkspace = activityWorkspaceRow?.canvas_data?.activityWorkspace;
  const activity = activityWorkspace?.activity || {};
  const schedules = Array.isArray(activity.platformSchedules) ? activity.platformSchedules : [];
  const matrices = activity.storeExecution?.matrices || {};
  const addPlatformTask = (value: { id: string; name: string; owner?: unknown; project?: unknown; brand?: unknown; platform?: unknown; content?: unknown; dueDate?: unknown; createdDate?: unknown; status?: unknown; progress?: unknown; minutes?: unknown; dates?: unknown; storeName?: unknown }) => {
    const dates = completionDates(value.dates);
    const taskStatus = dates.length ? 'completed' : status(value.status, Number(value.progress) || 0);
    add({ id: value.id, name: text(value.name || '未命名平台活动任务'), source: 'platformActivity', reportSource: '平台活动',
      dueDate: calendarDate(value.dueDate), createdDate: calendarDate(value.createdDate || activityWorkspaceRow?.created_at),
      status: taskStatus, progress: taskStatus === 'completed' ? 100 : Math.min(100, Math.max(0, Number(value.progress) || 0)), minutes: minutes(value.minutes),
      ...owners([], split(value.owner)), project: text(value.project), brand: text(value.brand), platform: text(value.platform),
      workContent: text(value.content), completionDates: dates, storeName: text(value.storeName) || undefined });
  };
  for (const schedule of schedules) {
    const project = text(schedule.name || activity.name || '平台活动'), platform = text(schedule.platform);
    addPlatformTask({ id: `platform:${activityWorkspaceRow?.id || 'workspace'}:${schedule.id}:main`, name: project, owner: schedule.owner,
      project, platform, content: '平台活动总排期', dueDate: schedule.end, status: schedule.status, progress: schedule.progress,
      minutes: schedule.estimatedMinutes, dates: schedule.actualCompletionDates });
    (Array.isArray(schedule.milestones) ? schedule.milestones : []).forEach((node: Row, index: number) => addPlatformTask({
      id: `platform:${activityWorkspaceRow?.id || 'workspace'}:${schedule.id}:node:${node.id || index}`,
      name: text(node.name || '活动节点'), owner: node.owner, project, brand: text(node.brand), platform,
      content: text(node.content || node.name), dueDate: node.endDate || node.date, status: node.status, progress: node.progress,
      minutes: node.estimatedMinutes, dates: node.actualCompletionDates,
    }));
    const matrix = matrices?.[schedule.id];
    const dimensions = Array.isArray(matrix?.dimensions) ? matrix.dimensions : [];
    (Array.isArray(matrix?.rows) ? matrix.rows : []).forEach((matrixRow: Row, rowIndex: number) => {
      const storeName = text(matrixRow.shop || '未选择店铺'), linkedShop = shopInfo('', storeName);
      dimensions.forEach((dimension: Row, dimensionIndex: number) => {
        const cell = matrixRow.cells?.[dimension.id]; if (!cell) return;
        addPlatformTask({ id: `platform:${activityWorkspaceRow?.id || 'workspace'}:${schedule.id}:store:${matrixRow.id || rowIndex}:${dimension.id || dimensionIndex}`,
          name: `${storeName} · ${text(dimension.name || '活动执行')}`, owner: cell.owner, project,
          brand: linkedShop.brand, platform: platform || linkedShop.platform, storeName,
          content: text(dimension.name || '活动执行'), dueDate: cell.end, status: cell.status, progress: cell.progress,
          minutes: cell.estimatedMinutes, dates: cell.actualCompletionDates });
      });
    });
  }
  const weekdays: Record<string, number> = { 星期日: 0, 星期一: 1, 星期二: 2, 星期三: 3, 星期四: 4, 星期五: 5, 星期六: 6 };
  function recurring(row: Row, meeting: boolean) {
    if (meeting && cancelled(row.status)) return;
    const monthly = !meeting && row.frequency === '每月', day = text(meeting ? row.meeting_date : row.day), frequency = text(meeting ? row.duration : row.frequency);
    const actualDate = calendarDate(day), people = owners([], split(meeting ? row.participants : row.executor));
    const historyCompletionDates = (meta(row.notes)?.history || []).flatMap(item => completionDates(item.completionDates, item.completionDate));
    const rowCompletionDates = completionDates(row.actual_completion_dates, row.actualCompletionDates, row.actual_completion_date, row.canvas_data?.actualCompletionDates, meta(row.notes)?.completionDates, meta(row.notes)?.completionDate, historyCompletionDates);
    const source: BoardSource = meeting ? 'meeting' : monthly ? 'monthly' : 'weekly', history = !meeting ? meta(row.notes) : null;
    const created = calendarDate(row.created_at), currentPeriod = monthly ? today.slice(0, 7) : monday(today);
    const statusPeriod = history?.currentWeek || (monthly ? (calendarDate(row.updated_at)?.slice(0, 7) || currentPeriod) : monday(calendarDate(row.updated_at) || created || today));
    const earliest = [created ? (monthly ? created.slice(0, 7) + '-01' : monday(created)) : null,
      ...(history?.history || []).map(item => monthly ? calendarDate(item.week + '-01') : calendarDate(item.week)),
      history ? (monthly ? calendarDate(history.currentWeek + '-01') : calendarDate(history.currentWeek)) : null].filter((value): value is string => Boolean(value)).sort()[0];
    const push = (date: string | null, period: string, historical: boolean) => {
      const historicStatus = history?.history.find(item => item.week === period)?.status;
      const beforeEstablished = Boolean(date && created && date < created && !history);
      const rawStatus = historicStatus || (beforeEstablished && !['已完成', 'completed', '取消', 'cancelled'].includes(text(row.status)) ? 'unknown' : period === statusPeriod ? row.status : historical ? 'unknown' : '正常');
      if (cancelled(rawStatus)) return;
      const state = status(rawStatus);
      add({ id: `${source}:${row.id}:${date || 'pending'}`, name: text(meeting ? row.meeting_name : row.task_name) || '未命名任务', source,
        dueDate: date, createdDate: created, status: state, progress: state === 'completed' ? 100 : 0, minutes: minutes(meeting ? row.estimated_time : row.duration), ...people,
        project: text(row.project), brand: text(row.brand), platform: text(row.platform),
        workContent: text(meeting ? row.content || row.notes : row.work_content || row.content),
        completionDates: rowCompletionDates
          .filter(actual => !date || (monthly ? actual.slice(0, 7) === period : monday(actual) === period)) });
    };
    if (actualDate) { if (!cancelled(row.status)) push(actualDate, statusPeriod, false); return; }
    if (!earliest || (monthly ? !/^(?:[1-9]|[12][0-9]|3[01])号$/.test(day) : !(day in weekdays) || (frequency && frequency !== '每周'))) {
      if (!cancelled(row.status)) push(null, statusPeriod, false);
      warnings.push('部分固定工作或会议缺少可识别的周期/日期，已列入日期待定，不猜测执行次数。'); return;
    }
    for (let cursor = new Date(earliest + 'T00:00:00Z'); cursor.toISOString().slice(0, 10) <= cutoff; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      const date = cursor.toISOString().slice(0, 10), period = monthly ? date.slice(0, 7) : monday(date);
      const dueDay = monthly ? Math.min(parseInt(day, 10), new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate()) : weekdays[day];
      if (monthly ? cursor.getUTCDate() !== dueDay : cursor.getUTCDay() !== dueDay) continue;
      push(date, period, period < currentPeriod);
    }
  }
  data.fixedWorks.forEach(row => recurring(row, false)); data.meetings.forEach(row => recurring(row, true));
  for (const table of data.patrolTables) {
    if (!Array.isArray(table.rows_data)) continue;
    const lastDay = Math.min(30, new Date(Date.UTC(Number(table.year), Number(table.month), 0)).getUTCDate());
    const linkedShop = shopInfo(table.shop_id, table.table_name), storeName = text(table.table_name || linkedShop.shop_name || '未命名店铺');
    const durationColumn = Array.isArray(table.fixed_columns) ? table.fixed_columns.find((column: Row) => /^(用时|预计用时|预估用时|统计用时|时长)$/i.test(text(column?.label))) : null;
    const patrolRows = table.rows_data
      .map((row: Row, index: number) => ({ row, index }))
      .filter(({ row }: { row: Row }) => ['post', 'dimension', 'statement', 'content'].some(key => text(row[key])));
    if (!patrolRows.length) continue;
    const totalMinutes = patrolRows.reduce((sum: number, { row }: { row: Row }) => sum + (minutes(durationColumn ? row[durationColumn.key] : null) || 0), 0);
    const hasMinutes = patrolRows.some(({ row }: { row: Row }) => minutes(durationColumn ? row[durationColumn.key] : null) != null);
    for (let day = 1; day <= lastDay; day++) {
      const date = `${table.year}-${String(table.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (date > cutoff) continue;
      const completedRows = patrolRows.filter(({ row, index }: { row: Row; index: number }) => {
        // 报表只读取带完整日期的登记；旧的纯列号无法证明实际完成日期，不再推算。
        const value = table.day_status?.[`${index}:${date}`] ?? row.day_status?.[date];
        return value === true || value === 1 || ['done', '√', 'completed', '已完成', '1'].includes(text(value));
      }).length;
      const completed = completedRows === patrolRows.length;
      const partial = completedRows > 0 && !completed;
      const patrolOwner = linkedShop.owner || table.table_owner || patrolRows.map(({ row }: { row: Row }) => row.owner).find(Boolean);
      add({ id: `patrol:${table.shop_id || table.id}:${date}`, name: storeName,
        source: 'patrol', dueDate: date, createdDate: calendarDate(table.created_at), status: completed ? 'completed' : partial ? 'in_progress' : 'not_started', progress: Math.round(completedRows / patrolRows.length * 100),
        minutes: hasMinutes ? totalMinutes : null, ...owners([], split(patrolOwner)),
        project: '', brand: text(linkedShop.brand), platform: text(linkedShop.platform),
        workContent: '', completionDates: completed ? [date] : [], storeName });
    }
  }
  return { tasks: [...tasks.values()], warnings: unique(warnings) };
}
