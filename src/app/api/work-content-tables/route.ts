import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

type WorkContentTableRow = Record<string, unknown> & {
  id?: string;
  shop_id?: string;
  year?: number;
  month?: number;
  fixed_columns?: Array<{ key?: string; label?: string }>;
  rows_data?: Array<Record<string, unknown>>;
  col_widths?: Record<string, unknown>;
  updated_at?: string;
};

function fixedConfigScore(row: WorkContentTableRow) {
  const columns = Array.isArray(row.fixed_columns) ? row.fixed_columns : [];
  const rows = Array.isArray(row.rows_data) ? row.rows_data : [];
  const filledCells = rows.reduce((total, item) => total + Object.values(item || {}).filter(value => String(value || '').trim()).length, 0);
  const meaningfulHeaders = columns.filter(column => {
    const label = String(column?.label || '').trim();
    return label && label !== '新增';
  }).length;
  return filledCells * 10 + meaningfulHeaders;
}

function bestFixedTemplate(rows: WorkContentTableRow[]) {
  return [...rows].sort((left, right) =>
    fixedConfigScore(right) - fixedConfigScore(left)
    || String(right.updated_at || '').localeCompare(String(left.updated_at || ''))
  )[0] || null;
}

function applyFixedTemplate(
  monthly: WorkContentTableRow | null,
  template: WorkContentTableRow | null,
  year?: number,
  month?: number,
) {
  if (!monthly && !template) return null;
  const fixed = template || monthly!;
  if (monthly) {
    return {
      ...monthly,
      fixed_columns: fixed.fixed_columns || monthly.fixed_columns || [],
      rows_data: fixed.rows_data || monthly.rows_data || [],
      col_widths: fixed.col_widths || monthly.col_widths || {},
    };
  }
  return {
    ...fixed,
    id: null,
    year: year ?? fixed.year,
    month: month ?? fixed.month,
    day_data: {},
    day_colors: {},
    day_status: {},
    merged_cells: [],
    created_at: null,
    updated_at: null,
  };
}

// 获取/保存工作内容表格数据
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId');
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    const listMode = searchParams.get('list') === '1';
    if (!shopId && !listMode) return NextResponse.json({ data: null });

    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const authClient = getSupabaseClient(token);
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '登录已失效，请重新登录' }, { status: 401 });

    const supabase = getSupabaseClient();

    // 个人 AI 建议按月份读取全部巡店表，再在前端按所选执行人匹配负责人。
    if (listMode) {
      let listQuery = supabase
        .from('work_content_tables')
        .select('*')
        .order('table_name', { ascending: true });

      if (year) listQuery = listQuery.eq('year', parseInt(year));
      if (month) listQuery = listQuery.eq('month', parseInt(month));

      const { data, error } = await listQuery;
      if (error) {
        console.error('加载巡店工作表列表失败:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const monthRows = (data || []) as WorkContentTableRow[];
      const shopIds = [...new Set(monthRows.map(row => String(row.shop_id || '')).filter(Boolean))];
      if (!shopIds.length) return NextResponse.json({ data: monthRows });

      const { data: templateRows, error: templateError } = await supabase
        .from('work_content_tables')
        .select('shop_id, fixed_columns, rows_data, col_widths, updated_at')
        .in('shop_id', shopIds);
      if (templateError) {
        console.error('加载巡店固定资料失败:', templateError);
        return NextResponse.json({ error: templateError.message }, { status: 500 });
      }
      const templates = new Map<string, WorkContentTableRow>();
      for (const shopIdValue of shopIds) {
        const candidates = (templateRows || []).filter(row => String(row.shop_id || '') === shopIdValue) as WorkContentTableRow[];
        const template = bestFixedTemplate(candidates);
        if (template) templates.set(shopIdValue, template);
      }
      return NextResponse.json({
        data: monthRows.map(row => applyFixedTemplate(row, templates.get(String(row.shop_id || '')) || null)),
      });
    }

    const { data: allRows, error } = await supabase
      .from('work_content_tables')
      .select('*')
      .eq('shop_id', shopId)
      .order('year', { ascending: false })
      .order('month', { ascending: false });
    if (error) {
      console.error('加载工作表格失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    const rows = (allRows || []) as WorkContentTableRow[];
    const requestedYear = year ? parseInt(year) : undefined;
    const requestedMonth = month ? parseInt(month) : undefined;
    const monthly = requestedYear && requestedMonth
      ? rows.find(row => Number(row.year) === requestedYear && Number(row.month) === requestedMonth) || null
      : rows[0] || null;
    const template = bestFixedTemplate(rows);
    return NextResponse.json({ data: applyFixedTemplate(monthly, template, requestedYear, requestedMonth) });
  } catch (e: unknown) {
    console.error('加载工作表格异常:', e);
    return NextResponse.json({ error: e instanceof Error ? e.message : '加载工作表失败' }, { status: 500 });
  }
}

// 保存工作内容表格
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      shopId,
      year,
      month,
      fixedColumns,
      rowsData,
      dayData,
      dayColors,
      dayStatus,
      mergedCells,
      colWidths,
    } = body;
    
    if (!shopId) return NextResponse.json({ error: '请先选择店铺' }, { status: 400 });

    // 读取时用前端 token 验证身份
    const token = request.headers.get('x-session') || '';
    if (token) {
      const authClient = getSupabaseClient(token);
      const { data: { user }, error: authError } = await authClient.auth.getUser();
      if (authError || !user) {
        return NextResponse.json({ error: '认证失败' }, { status: 401 });
      }
    }
    // 数据读写使用 service_role key 绕过 RLS
    const supabase = getSupabaseClient();

    // 表名和执行人必须以店铺资料为准，避免前端旧值导致串表。
    const { data: shop, error: shopError } = await supabase
      .from('shops')
      .select('id, shop_name, owner')
      .eq('id', shopId)
      .maybeSingle();
    if (shopError) return NextResponse.json({ error: `读取店铺失败：${shopError.message}` }, { status: 500 });
    if (!shop) return NextResponse.json({ error: '所选店铺不存在，请刷新店铺列表' }, { status: 404 });

    // 检查是否已存在（按 shop_id 或 table_name + year + month）
    let existingQuery = supabase
      .from('work_content_tables')
      .select('id')
      .eq('year', year)
      .eq('month', month);

    existingQuery = existingQuery.eq('shop_id', shopId).limit(1);

    const { data: existing } = await existingQuery.maybeSingle();

    const normalizedDayStatus = Object.fromEntries(
      Object.entries((dayStatus && typeof dayStatus === 'object' ? dayStatus : {}) as Record<string, unknown>)
        .filter(([, status]) => status === 'done' || status === '√')
        .map(([key]) => [key, 'done'])
    );

    const payload: Record<string, unknown> = {
      table_name: shop.shop_name,
      year,
      month,
      fixed_columns: fixedColumns || [],
      rows_data: rowsData || [],
      day_data: dayData || {},
      day_colors: dayColors || {},
      day_status: normalizedDayStatus,
      merged_cells: mergedCells || [],
      col_widths: colWidths || {},
      table_owner: shop.owner || '',
      updated_at: new Date().toISOString(),
    };

    payload.shop_id = shopId;

    let result;
    if (existing) {
      const { data, error } = await supabase
        .from('work_content_tables')
        .update(payload)
        .eq('id', existing.id)
        .select()
        .single();
      if (error) {
        console.error('更新工作表格失败:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      result = data;
    } else {
      const { data, error } = await supabase
        .from('work_content_tables')
        .insert({ ...payload, created_at: new Date().toISOString() })
        .select()
        .single();
      if (error) {
        console.error('新建工作表格失败:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      result = data;
    }

    // 固定列和行资料属于店铺模板，不随月份变化；保存任意月份后同步到该店铺的其他月份。
    const { error: fixedSyncError } = await supabase
      .from('work_content_tables')
      .update({
        fixed_columns: fixedColumns || [],
        rows_data: rowsData || [],
        col_widths: colWidths || {},
      })
      .eq('shop_id', shopId)
      .neq('id', result.id);
    if (fixedSyncError) {
      console.error('同步巡店固定资料失败:', fixedSyncError);
      return NextResponse.json({ error: `本月已保存，但固定资料同步失败：${fixedSyncError.message}` }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: result });
  } catch (e: unknown) {
    console.error('保存工作表格异常:', e);
    return NextResponse.json({ error: e instanceof Error ? e.message : '保存工作表失败' }, { status: 500 });
  }
}
