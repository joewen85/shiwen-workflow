import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const MEETING_META_PATTERN = /\n?\[\[MR_META:([A-Za-z0-9_-]+)\]\]\s*$/;

function completionDates(...values: unknown[]) {
  return [...new Set(values.flatMap(value => Array.isArray(value) ? value : [value])
    .map(value => String(value || '').trim())
    .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort();
}

function readMeetingMeta(rawNotes: unknown) {
  const notes = String(rawNotes || '');
  const match = notes.match(MEETING_META_PATTERN);
  if (!match) return { notes, sortOrder: undefined as number | undefined, priority: 'medium' as const, completionDates: [] as string[] };
  try {
    const parsed = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    return {
      notes: notes.slice(0, match.index).trimEnd(),
      sortOrder: Number.isFinite(Number(parsed.sortOrder)) ? Number(parsed.sortOrder) : undefined,
      priority: (['high', 'medium', 'low'].includes(String(parsed.priority)) ? parsed.priority : 'medium') as 'high' | 'medium' | 'low',
      completionDates: completionDates(parsed.completionDates, parsed.completionDate),
    };
  } catch {
    return { notes, sortOrder: undefined as number | undefined, priority: 'medium' as const, completionDates: [] as string[] };
  }
}

function writeMeetingMeta(notes: unknown, sortOrder: number, priority: unknown = 'medium', dates: unknown = []) {
  const cleanNotes = readMeetingMeta(notes).notes;
  const safePriority = ['high', 'medium', 'low'].includes(String(priority)) ? String(priority) : 'medium';
  const safeDates = completionDates(dates);
  const encoded = Buffer.from(JSON.stringify({ sortOrder, priority: safePriority, completionDate: safeDates.at(-1) || '', completionDates: safeDates }), 'utf8').toString('base64url');
  return cleanNotes + (cleanNotes ? '\n' : '') + `[[MR_META:${encoded}]]`;
}

// GET - 获取会议登记列表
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
      .from('meeting_registers')
      .select('*')
      .order('created_at', { ascending: false });

    if (project) {
      query = query.eq('project', project);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Fetch meeting registers error:', error);
      return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
    }

    // 将数据库格式转换为前端格式
    const formattedData = (data || []).map((item: any) => {
      const meta = readMeetingMeta(item.notes);
      return {
        id: String(item.id),
        project: item.project || '',
        brand: item.meeting_type || '',
        platform: item.location || '',
        task_name: item.meeting_name || '',
        work_content: item.work_content || '',
        frequency: item.duration || '',
        day: item.meeting_date || '',
        reminder_date: item.meeting_time || '',
        status: item.status || '正常',
        assigner: item.organizer || '',
        executor: item.participants || '',
        duration: item.estimated_time || '',
        notes: meta.notes,
        sort_order: meta.sortOrder,
        priority: meta.priority,
        actual_completion_date: meta.completionDates.at(-1) || '',
        actual_completion_dates: meta.completionDates,
      };
    }).sort((a: any, b: any) => {
      const orderA = Number.isFinite(Number(a.sort_order)) ? Number(a.sort_order) : Number.MAX_SAFE_INTEGER;
      const orderB = Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });

    return NextResponse.json({ data: formattedData });
  } catch (error) {
    console.error('Get meeting registers error:', error);
    return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
  }
}

// POST - 保存会议登记列表（批量保存）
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

    console.log('会议登记收到保存请求，rows 数量:', rows?.length);
    console.log('会议登记 rows 数据:', JSON.stringify(rows?.slice(0, 2), null, 2));

    if (!rows || !Array.isArray(rows)) {
      return NextResponse.json({ error: '数据格式错误' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();

    // 先查询当前有多少条记录
    const { count: beforeCount } = await serviceClient
      .from('meeting_registers')
      .select('*', { count: 'exact', head: true });
    
    console.log('会议登记保存前记录数:', beforeCount);

    // 删除所有会议登记记录（多用户共享数据）
    // Supabase 要求 DELETE 必须有 WHERE 条件
    // 使用 not('id', 'is', null) 删除所有记录
    const { error: deleteError } = await serviceClient
      .from('meeting_registers')
      .delete()
      .not('id', 'is', null);

    if (deleteError) {
      console.error('会议登记删除错误:', deleteError);
      return NextResponse.json({ error: `删除失败：${deleteError.message}` }, { status: 500 });
    }

    console.log('会议登记删除完成');

    // 验证删除是否成功
    const { count: afterCount } = await serviceClient
      .from('meeting_registers')
      .select('*', { count: 'exact', head: true });
    
    console.log('会议登记删除后记录数:', afterCount);

    // 插入新数据
    console.log('会议登记准备插入数据，rows.length:', rows.length);
    if (rows.length > 0) {
      const insertData = rows.map((row: any, rowIndex: number) => ({
        project: String(row.project || ''),
        meeting_name: String(row.task_name || row.project || '新会议'),
        meeting_date: String(row.day || ''),
        meeting_time: String(row.reminder_date || ''),
        location: String(row.platform || ''),
        organizer: String(row.assigner || ''),
        participants: String(row.executor || ''),
        meeting_type: String(row.brand || ''),
        duration: String(row.frequency || ''),
        estimated_time: String(row.duration || ''),
        work_content: String(row.work_content || ''),
        notes: writeMeetingMeta(row.notes, rowIndex, row.priority, row.actual_completion_dates || row.actual_completion_date),
        status: String(row.status || '正常'),
        created_by: user.id,
      }));

      console.log('会议登记插入数据:', insertData.length, '行');
      console.log('会议登记第一条插入数据:', JSON.stringify(insertData[0], null, 2));

      const { error: insertError, data: insertResult } = await serviceClient
        .from('meeting_registers')
        .insert(insertData)
        .select();

      if (insertError) {
        console.error('会议登记 Insert error:', insertError);
        return NextResponse.json({ error: `保存失败：${insertError.message}` }, { status: 500 });
      }
      
      console.log('会议登记插入成功，插入行数:', insertResult?.length);
    } else {
      console.log('会议登记 rows 为空，不插入数据');
    }

    return NextResponse.json({ success: true, message: '保存成功' });
  } catch (error) {
    console.error('会议登记 Save error:', error);
    return NextResponse.json({ error: '保存失败' }, { status: 500 });
  }
}

// PATCH - 更新会议级别、状态与实际完成日期，供个人 AI 建议即时保存
export async function PATCH(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const body = await request.json();
    const id = String(body.id || '').trim();
    const priority = String(body.priority || '').trim();
    const status = body.status === undefined ? '' : String(body.status || '').trim();
    const datesInputProvided = body.actual_completion_dates !== undefined || body.actual_completion_date !== undefined;
    const dates = completionDates(body.actual_completion_dates, body.actual_completion_date);
    const allowedStatuses = new Set(['正常', '进行中', '已完成', '延期', '取消']);
    if (!id || (!priority && !status && !datesInputProvided)) return NextResponse.json({ error: '会议更新参数错误' }, { status: 400 });
    if (priority && !['high', 'medium', 'low'].includes(priority)) return NextResponse.json({ error: '会议级别参数错误' }, { status: 400 });
    if (status && !allowedStatuses.has(status)) return NextResponse.json({ error: '会议状态参数错误' }, { status: 400 });

    const serviceClient = getSupabaseClient();
    const { data: current, error: readError } = await serviceClient
      .from('meeting_registers').select('id,notes,status').eq('id', id).maybeSingle();
    if (readError) return NextResponse.json({ error: `读取会议失败：${readError.message}` }, { status: 500 });
    if (!current) return NextResponse.json({ error: '会议不存在或已删除' }, { status: 404 });
    const meta = readMeetingMeta(current.notes);
    const nextDates = datesInputProvided ? dates : meta.completionDates;
    const nextStatus = status || String(current.status || '正常');
    if (nextStatus === '已完成' && !nextDates.length) return NextResponse.json({ error: '请先填写实际完成日期，再标记会议已完成' }, { status: 400 });
    const { error } = await serviceClient.from('meeting_registers')
      .update({
        status: nextStatus,
        notes: writeMeetingMeta(meta.notes, meta.sortOrder ?? 0, priority || meta.priority, nextDates),
      }).eq('id', id);
    if (error) return NextResponse.json({ error: `保存会议任务失败：${error.message}` }, { status: 500 });
    return NextResponse.json({ success: true, priority: priority || meta.priority, status: nextStatus, actual_completion_dates: nextDates });
  } catch (error) {
    console.error('Update meeting priority error:', error);
    return NextResponse.json({ error: '保存会议级别失败' }, { status: 500 });
  }
}
