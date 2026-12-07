import { NextRequest, NextResponse } from 'next/server';
import { fixedWorkCalendar, fixedWorkDateKey, isDailyFixedWork, isMonthlyFixedWork, validMonthDay } from '@/lib/fixed-work-calendar';
import { getSupabaseClient } from '@/storage/database/supabase-client';

type WeeklyStatusRecord = { week: string; status: string; completionDate?: string; completionDates?: string[] };
type SubtaskDailyRecord = { day: string; status: string; completionDates?: string[] };
type FixedWorkSubtask = {
  id: string;
  task_name: string;
  work_content: string;
  executor: string;
  duration: string;
  status: string;
  actual_completion_date: string;
  actual_completion_dates: string[];
  day: string;
  reminder_date: string;
  status_date: string;
  last_day_status: string;
  history: SubtaskDailyRecord[];
  notes: string;
};
type FixedWorkWeeklyMeta = {
  currentWeek: string;
  history: WeeklyStatusRecord[];
  completionDate?: string;
  completionDates?: string[];
  sortOrder?: number;
  subtasks?: FixedWorkSubtask[];
  priority?: 'high' | 'medium' | 'low';
};

const WEEK_META_PATTERN = /\n?\[\[FW_WEEK_META:([A-Za-z0-9_-]+)\]\]\s*$/;
const DAY_INDEX: Record<string, number> = {
  星期一: 1, 星期二: 2, 星期三: 3, 星期四: 4, 星期五: 5, 星期六: 6, 星期日: 7,
};

function completionDates(...values: unknown[]) {
  return [...new Set(values.flatMap(value => Array.isArray(value) ? value : [value])
    .map(value => String(value || '').trim())
    .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort();
}

function shanghaiDateParts(input: Date | string = new Date()) {
  const value = input instanceof Date ? input : new Date(input);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value || 0);
  return { year: get('year'), month: get('month'), day: get('day') };
}

function weekStartKey(input: Date | string = new Date()) {
  const parts = shanghaiDateParts(input);
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

function previousWeekKey(currentWeek: string) {
  const date = new Date(currentWeek + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - 7);
  return date.toISOString().slice(0, 10);
}

function previousDayKey(currentDay: string) {
  const date = new Date(currentDay + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

type FixedWorkCycle = 'daily' | 'weekly' | 'monthly';

function fixedWorkCycle(row: { frequency?: unknown }): FixedWorkCycle {
  if (isDailyFixedWork(row)) return 'daily';
  if (isMonthlyFixedWork(row)) return 'monthly';
  return 'weekly';
}

function normalizeSubtasks(value: unknown): FixedWorkSubtask[] {
  if (!Array.isArray(value)) return [];
  const currentDay = fixedWorkDateKey();
  const previousDay = previousDayKey(currentDay);
  return value.map((item: any, index) => {
    let status = String(item?.status || '正常');
    let statusDate = /^\d{4}-\d{2}-\d{2}$/.test(String(item?.status_date || '')) ? String(item.status_date) : currentDay;
    let dates = completionDates(item?.actual_completion_dates, item?.actual_completion_date);
    let history: SubtaskDailyRecord[] = Array.isArray(item?.history)
      ? item.history.map((record: any) => ({
          day: String(record?.day || ''),
          status: String(record?.status || '未完成'),
          completionDates: completionDates(record?.completionDates),
        })).filter((record: SubtaskDailyRecord) => /^\d{4}-\d{2}-\d{2}$/.test(record.day))
      : [];
    if (statusDate < currentDay) {
      history = [
        ...history.filter(record => record.day !== statusDate),
        { day: statusDate, status: finalWeeklyStatus(status), completionDates: dates },
      ].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 31);
      status = '正常';
      statusDate = currentDay;
      dates = [];
    }
    const lastDay = history.find(record => record.day === previousDay);
    return {
      id: String(item?.id || `subtask-${index + 1}`),
      task_name: String(item?.task_name || ''),
      work_content: String(item?.work_content || ''),
      executor: String(item?.executor || ''),
      duration: String(item?.duration || ''),
      status,
      actual_completion_date: '',
      actual_completion_dates: dates,
      day: String(item?.day || '每天'),
      reminder_date: String(item?.reminder_date || '每天'),
      status_date: statusDate,
      last_day_status: lastDay?.status || '未记录',
      history,
      notes: String(item?.notes || ''),
    };
  });
}

function readWeeklyMeta(rawNotes: unknown) {
  const notes = String(rawNotes || '');
  const match = notes.match(WEEK_META_PATTERN);
  if (!match) return { notes, meta: null as FixedWorkWeeklyMeta | null };
  try {
    const parsed = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    return {
      notes: notes.slice(0, match.index).trimEnd(),
      meta: {
        currentWeek: String(parsed.currentWeek || ''),
        history: Array.isArray(parsed.history)
          ? parsed.history.map((item: any) => {
            const dates = completionDates(item.completionDates, item.completionDate);
            return { week: String(item.week || ''), status: String(item.status || ''), completionDate: dates.at(-1) || '', completionDates: dates };
          }).filter((item: WeeklyStatusRecord) => item.week)
          : [],
        completionDate: completionDates(parsed.completionDates, parsed.completionDate).at(-1) || '',
        completionDates: completionDates(parsed.completionDates, parsed.completionDate),
        sortOrder: Number.isFinite(Number(parsed.sortOrder)) ? Number(parsed.sortOrder) : undefined,
        subtasks: normalizeSubtasks(parsed.subtasks),
        priority: ['high', 'medium', 'low'].includes(String(parsed.priority)) ? parsed.priority : 'medium',
      },
    };
  } catch {
    return { notes, meta: null as FixedWorkWeeklyMeta | null };
  }
}

function writeWeeklyMeta(notes: unknown, meta: FixedWorkWeeklyMeta) {
  const cleanNotes = readWeeklyMeta(notes).notes;
  const encoded = Buffer.from(JSON.stringify(meta), 'utf8').toString('base64url');
  return cleanNotes + (cleanNotes ? '\n' : '') + `[[FW_WEEK_META:${encoded}]]`;
}

function finalWeeklyStatus(status: unknown) {
  const value = String(status || '');
  if (value === '已完成' || value === '取消') return value;
  return '未完成';
}

function normalizeFixedWorkRow(row: any) {
  const daily = isDailyFixedWork(row);
  const monthly = isMonthlyFixedWork(row);
  const today = fixedWorkCalendar();
  const currentWeek = daily
    ? fixedWorkDateKey()
    : monthly ? String(today.year) + '-' + String(today.month).padStart(2, '0') : weekStartKey();
  const previousMonth = new Date(Date.UTC(today.year, today.month - 2, 1));
  const previousWeek = daily
    ? previousDayKey(currentWeek)
    : monthly ? previousMonth.toISOString().slice(0, 7) : previousWeekKey(currentWeek);
  const decoded = readWeeklyMeta(row.notes);
  let history: WeeklyStatusRecord[] = decoded.meta?.history || [];
  let currentCompletionDates = completionDates(decoded.meta?.completionDates, decoded.meta?.completionDate);
  let statusWeek = decoded.meta?.currentWeek || (daily
    ? fixedWorkDateKey(new Date(row.updated_at || row.created_at || new Date()))
    : monthly ? currentWeek : weekStartKey(row.updated_at || row.created_at || new Date()));
  let status = String(row.status || '正常');
  if (status === '已完成' && !currentCompletionDates.length) {
    const parts = shanghaiDateParts(row.updated_at || row.created_at || new Date());
    currentCompletionDates = [`${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`];
  }

  if (!daily && !monthly && !decoded.meta && status === '已完成') {
    const today = shanghaiDateParts();
    const todayDate = new Date(Date.UTC(today.year, today.month - 1, today.day));
    const todayIndex = ((todayDate.getUTCDay() + 6) % 7) + 1;
    if ((DAY_INDEX[String(row.day || '')] || 0) > todayIndex) statusWeek = previousWeek;
  }

  if (statusWeek < currentWeek) {
    history = [
      ...history.filter(item => item.week !== statusWeek),
      { week: statusWeek, status: finalWeeklyStatus(status), completionDate: status === '已完成' ? currentCompletionDates.at(-1) : '', completionDates: status === '已完成' ? currentCompletionDates : [] },
    ].sort((a, b) => b.week.localeCompare(a.week)).slice(0, 16);
    status = '正常';
    statusWeek = currentWeek;
    currentCompletionDates = [];
  } else if (statusWeek > currentWeek) {
    statusWeek = currentWeek;
  }

  const lastWeek = history.find(item => item.week === previousWeek);
  return {
    ...row,
    id: String(row.id),
    notes: decoded.notes,
    status,
    status_week: statusWeek,
    last_week_key: previousWeek,
    last_week_status: lastWeek?.status || '未记录',
    weekly_history: history,
    actual_completion_date: currentCompletionDates.at(-1) || '',
    actual_completion_dates: currentCompletionDates,
    sort_order: decoded.meta?.sortOrder,
    subtasks: decoded.meta?.subtasks || [],
    priority: decoded.meta?.priority || 'medium',
  };
}

// GET - 获取固定工作列表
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
    const project = searchParams.get('project') || '';

    const serviceClient = getSupabaseClient();
    let query = serviceClient
      .from('fixed_works')
      .select('*')
      .order('created_at', { ascending: false });

    if (project) {
      query = query.eq('project', project);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Fetch fixed works error:', error);
      return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
    }

    const cycle = searchParams.get('cycle');
    const visibleRows = (data || []).filter(row =>
      cycle === 'daily' || cycle === 'weekly' || cycle === 'monthly'
        ? fixedWorkCycle(row) === cycle
        : true
    );
    const normalizedRows = visibleRows.map(normalizeFixedWorkRow).sort((a, b) => {
      const orderA = Number.isFinite(Number(a.sort_order)) ? Number(a.sort_order) : Number.MAX_SAFE_INTEGER;
      const orderB = Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });
    return NextResponse.json({ data: normalizedRows });
  } catch (error) {
    console.error('Get fixed works error:', error);
    return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
  }
}

// PATCH - 更新当前周期的单条固定工作状态（供个人 AI 建议使用）
export async function PATCH(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json();
    const id = String(body.id || '').trim();
    const statusInput = body.status === undefined ? '' : String(body.status || '').trim();
    const priorityInput = body.priority === undefined ? '' : String(body.priority || '').trim();
    const occurrenceId = String(body.occurrence_id || '').trim();
    const subtaskId = String(body.subtask_id || '').trim();
    const actualCompletionDates = completionDates(body.actual_completion_dates, body.actual_completion_date);
    const allowed = new Set(['正常', '进行中', '已完成', '延期', '取消']);
    if (!id || (!statusInput && !priorityInput) || (statusInput && !allowed.has(statusInput))) return NextResponse.json({ error: '固定工作更新参数错误' }, { status: 400 });
    if (priorityInput && !['high', 'medium', 'low'].includes(priorityInput)) return NextResponse.json({ error: '固定工作级别参数错误' }, { status: 400 });
    if (statusInput === '已完成' && !actualCompletionDates.length) {
      return NextResponse.json({ error: '请先填写实际完成日期，再标记已完成' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();
    const { data: current, error: readError } = await serviceClient
      .from('fixed_works').select('*').eq('id', id).maybeSingle();
    if (readError) return NextResponse.json({ error: '读取固定工作失败：' + readError.message }, { status: 500 });
    if (!current) return NextResponse.json({ error: '固定工作不存在或已删除' }, { status: 404 });

    const normalized = normalizeFixedWorkRow(current);
    if (subtaskId) {
      const subtasks = normalizeSubtasks(normalized.subtasks);
      const subtaskIndex = subtasks.findIndex(item => item.id === subtaskId);
      if (subtaskIndex < 0) return NextResponse.json({ error: '子任务不存在或已删除，请刷新后重试' }, { status: 404 });
      const currentSubtask = subtasks[subtaskIndex];
      const nextDates = body.actual_completion_dates !== undefined || body.actual_completion_date !== undefined
        ? actualCompletionDates : currentSubtask.actual_completion_dates;
      const nextStatus = statusInput || currentSubtask.status;
      if (nextStatus === '已完成' && !nextDates.length) {
        return NextResponse.json({ error: '请先填写实际完成日期，再标记子任务已完成' }, { status: 400 });
      }
      subtasks[subtaskIndex] = {
        ...currentSubtask,
        status: nextStatus,
        status_date: fixedWorkDateKey(),
        actual_completion_date: nextDates.at(-1) || '',
        actual_completion_dates: nextDates,
      };
      const notes = writeWeeklyMeta(normalized.notes, {
        currentWeek: normalized.status_week,
        history: normalized.weekly_history,
        completionDate: normalized.actual_completion_date || '',
        completionDates: normalized.actual_completion_dates || [],
        sortOrder: normalized.sort_order,
        subtasks,
        priority: (priorityInput || normalized.priority || 'medium') as 'high' | 'medium' | 'low',
      });
      const { data, error } = await serviceClient.from('fixed_works')
        .update({ notes }).eq('id', id).select().single();
      if (error) return NextResponse.json({ error: '更新子任务失败：' + error.message }, { status: 500 });
      if (nextStatus === '已完成' || nextStatus === '取消') {
        const selectedIds = Array.from(new Set([occurrenceId].filter(Boolean)));
        if (selectedIds.length) await serviceClient.from('ai_selected_tasks').delete().eq('source', 'fixed').in('task_id', selectedIds);
      }
      return NextResponse.json({ success: true, data: normalizeFixedWorkRow(data) });
    }
    const status = statusInput || normalized.status;
    const notes = writeWeeklyMeta(normalized.notes, {
      currentWeek: normalized.status_week,
      history: normalized.weekly_history,
      completionDate: actualCompletionDates.at(-1) || normalized.actual_completion_date || '',
      completionDates: actualCompletionDates.length ? actualCompletionDates : normalized.actual_completion_dates || [],
      sortOrder: normalized.sort_order,
      subtasks: normalizeSubtasks(normalized.subtasks),
      priority: (priorityInput || normalized.priority || 'medium') as 'high' | 'medium' | 'low',
    });
    const { data, error } = await serviceClient
      .from('fixed_works').update({ status, notes }).eq('id', id).select().single();
    if (error) return NextResponse.json({ error: '更新固定工作状态失败：' + error.message }, { status: 500 });

    if (status === '已完成' || status === '取消') {
      const selectedIds = Array.from(new Set([occurrenceId, id].filter(Boolean)));
      if (selectedIds.length) {
        const { error: cleanupError } = await serviceClient
          .from('ai_selected_tasks').delete().eq('source', 'fixed').in('task_id', selectedIds);
        if (cleanupError) console.error('Cleanup fixed selected task error:', cleanupError);
      }
    }

    return NextResponse.json({ success: true, data: normalizeFixedWorkRow(data) });
  } catch (error) {
    console.error('Update fixed work status error:', error);
    return NextResponse.json({ error: '更新固定工作状态失败' }, { status: 500 });
  }
}

// POST - 保存固定工作列表（批量保存）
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
    const { rows } = body;
    if (!Array.isArray(rows) || (body.cycle && !['daily', 'weekly', 'monthly'].includes(body.cycle))) {
      return NextResponse.json({ error: '数据格式错误' }, { status: 400 });
    }
    const cycle: FixedWorkCycle = body.cycle === 'daily' ? 'daily' : body.cycle === 'monthly' ? 'monthly' : 'weekly';
    const daily = cycle === 'daily';
    const monthly = body.cycle === 'monthly';
    if (rows.some((row: any) => row?.duration != null && String(row.duration).trim() !== '' && row.duration !== '时长不确定' && (!Number.isFinite(Number(row.duration)) || Number(row.duration) <= 0))) {
      return NextResponse.json({ error: '请输入大于 0 的分钟数，或选择时长不确定' }, { status: 400 });
    }
    if (rows.some((row: any) => normalizeSubtasks(row?.subtasks).some(subtask =>
      subtask.duration && subtask.duration !== '时长不确定' && (!Number.isFinite(Number(subtask.duration)) || Number(subtask.duration) <= 0)))) {
      return NextResponse.json({ error: '子任务请输入大于 0 的分钟数，或选择时长不确定' }, { status: 400 });
    }
    if (!daily && rows.some((row: any) => normalizeSubtasks(row?.subtasks).length > 0)) {
      return NextResponse.json({ error: '子任务仅支持每日工作' }, { status: 400 });
    }
    if (rows.some((row: any) => normalizeSubtasks(row?.subtasks).some(subtask => subtask.status === '已完成' && !completionDates(subtask.actual_completion_dates, subtask.actual_completion_date).length))) {
      return NextResponse.json({ error: '已完成的子任务必须填写实际完成日期' }, { status: 400 });
    }
    if (rows.some((row: any) => !row || fixedWorkCycle(row) !== cycle ||
      (monthly && (!validMonthDay(row.day) || (row.reminder_date && !validMonthDay(row.reminder_date)))))) {
      return NextResponse.json({ error: monthly ? '每月工作请选择 1—31 号；不能跨周期保存数据' : '不能跨周期保存数据' }, { status: 400 });
    }
    if (rows.some((row: any) => row?.status === '已完成' && !completionDates(row.actual_completion_dates, row.actual_completion_date).length)) {
      return NextResponse.json({ error: '已完成的固定工作必须填写实际完成日期' }, { status: 400 });
    }
    const serviceClient = getSupabaseClient();
    const { data: currentRows, error: readError } = await serviceClient.from('fixed_works').select('*');
    if (readError) return NextResponse.json({ error: '读取原数据失败，未执行保存' }, { status: 500 });
    const scopeRows = (currentRows || []).filter((row: any) => fixedWorkCycle(row) === cycle);
    const scopeIds = new Set(scopeRows.map((row: any) => String(row.id)));
    const otherIds = new Set((currentRows || []).filter((row: any) => fixedWorkCycle(row) !== cycle).map((row: any) => String(row.id)));
    if (rows.some((row: any) => otherIds.has(String(row.id)))) {
      return NextResponse.json({ error: '不能修改其他周期的工作' }, { status: 400 });
    }
    const insertData = rows.map((inputRow: any, rowIndex: number) => {
      const now = fixedWorkCalendar();
      const currentPeriod = daily
        ? fixedWorkDateKey()
        : monthly ? String(now.year) + '-' + String(now.month).padStart(2, '0') : weekStartKey();
      const row = normalizeFixedWorkRow({
        ...inputRow,
        notes: writeWeeklyMeta(inputRow.notes, {
          currentWeek: String(inputRow.status_week || currentPeriod),
          history: Array.isArray(inputRow.weekly_history) ? inputRow.weekly_history : [],
          completionDate: completionDates(inputRow.actual_completion_dates, inputRow.actual_completion_date).at(-1) || '',
          completionDates: completionDates(inputRow.actual_completion_dates, inputRow.actual_completion_date),
          sortOrder: rowIndex,
          subtasks: daily ? normalizeSubtasks(inputRow.subtasks) : [],
          priority: ['high', 'medium', 'low'].includes(String(inputRow.priority)) ? inputRow.priority : 'medium',
        }),
      });
      return {
        // Existing bigint IDs stay unchanged; new rows use the database identity default.
        ...(scopeIds.has(String(inputRow.id)) ? { id: String(inputRow.id) } : {}),
        project: String(row.project || ''), brand: String(row.brand || ''), platform: String(row.platform || ''),
        task_name: String(row.task_name || ''), work_content: String(row.work_content || ''),
        frequency: daily ? '每日' : monthly ? '每月' : '每周',
        assigner: String(row.assigner || ''), executor: String(row.executor || ''),
        day: String(row.day || ''), reminder_date: String(row.reminder_date || ''), status: String(row.status || '正常'),
        duration: String(row.duration || ''),
        notes: writeWeeklyMeta(row.notes, {
          currentWeek: row.status_week,
          history: row.weekly_history,
          completionDate: completionDates(row.actual_completion_dates, row.actual_completion_date).at(-1) || '',
          completionDates: completionDates(row.actual_completion_dates, row.actual_completion_date),
          sortOrder: rowIndex,
          subtasks: daily ? normalizeSubtasks(inputRow.subtasks) : [],
          priority: ['high', 'medium', 'low'].includes(String(inputRow.priority)) ? inputRow.priority : 'medium',
        }),
      };
    });
    if (new Set(rows.map((row: any) => String(row.id))).size !== rows.length) {
      return NextResponse.json({ error: '存在重复任务，请刷新后重试' }, { status: 400 });
    }
    // Save first. Never erase current rows, nor submit a UUID/client temporary ID to bigint.
    const updates = insertData.filter(row => row.id !== undefined);
    const additions = insertData.filter(row => row.id === undefined);
    const savedRows: any[] = [];
    if (updates.length) {
      const { data, error } = await serviceClient.from('fixed_works').upsert(updates, { onConflict: 'id' }).select();
      if (error) return NextResponse.json({ error: '保存失败，原数据未删除：' + error.message }, { status: 500 });
      savedRows.push(...(data || []));
    }
    if (additions.length) {
      const { data, error } = await serviceClient.from('fixed_works').insert(additions).select();
      if (error) return NextResponse.json({ error: '新增保存失败，原数据未删除：' + error.message }, { status: 500 });
      savedRows.push(...(data || []));
    }
    // Only explicitly deleted loaded IDs in this cycle; preserve other projects and concurrent new rows.
    const savedIds = new Set(savedRows.map((row: any) => String(row.id)));
    const deleteIds = (Array.isArray(body.deletedIds) ? body.deletedIds : []).map(String).filter((id: string) => scopeIds.has(id) && !savedIds.has(id));
    if (deleteIds.length) {
      const { error } = await serviceClient.from('fixed_works').delete().in('id', deleteIds);
      if (error) return NextResponse.json({ error: '内容已保存，但删除失败，请重试', data: savedRows.map(normalizeFixedWorkRow) }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: '保存成功', data: savedRows.map(normalizeFixedWorkRow) });
  } catch (error) {
    console.error('Save fixed works error:', error);
    return NextResponse.json({ error: '保存失败' }, { status: 500 });
  }
}
