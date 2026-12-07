import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(request: NextRequest) {
  try {
    const session = request.headers.get('x-session');
    if (!session) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const supabase = getSupabaseClient(session);
    const { data: { user }, error: userError } = await supabase.auth.getUser(session);
    if (userError || !user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');

    if (!year || !month) {
      return NextResponse.json({ error: '缺少年份或月份参数' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('product_inspection_work_plans')
      .select('*')
      .eq('created_by', user.id)
      .eq('year', parseInt(year))
      .eq('month', parseInt(month))
      .order('row_index', { ascending: true });

    if (error) {
      console.error('查询工作规划失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取工作规划异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = request.headers.get('x-session');
    if (!session) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const supabase = getSupabaseClient(session);
    const { data: { user }, error: userError } = await supabase.auth.getUser(session);
    if (userError || !user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    const body = await request.json();
    const { year, month, rows, columnLabels } = body;

    console.log('=== 收到保存请求 ===');
    console.log('year:', year);
    console.log('month:', month);
    console.log('rowsCount:', rows?.length);
    console.log('columnLabels:', columnLabels);
    console.log('columnLabelsType:', typeof columnLabels);
    console.log('columnLabelsLength:', columnLabels?.length);
    console.log('firstRow:', rows?.[0]);

    if (!year || !month || !rows || !Array.isArray(rows)) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    // 删除该用户该月的所有数据
    const { error: deleteError } = await supabase
      .from('product_inspection_work_plans')
      .delete()
      .eq('created_by', user.id)
      .eq('year', year)
      .eq('month', month);

    if (deleteError) {
      console.error('删除旧数据失败:', deleteError);
    }

    // 插入新数据
    const insertData = rows.map((row: any, index: number) => ({
      created_by: user.id,
      year: year,
      month: month,
      row_index: index,
      platform: row.platform || '',
      shop: row.shop || '',
      extras: row.extras || [],
      column_labels: columnLabels && Array.isArray(columnLabels) ? columnLabels : [],
      day_data: row.dayData || {},
      merged_cells: row.mergedCells || [],
    }));

    if (insertData.length > 0) {
      console.log('=== 准备插入数据 ===');
      console.log('count:', insertData.length);
      console.log('columnLabels 变量:', columnLabels);
      console.log('columnLabels 类型:', typeof columnLabels);
      console.log('columnLabels 是否数组:', Array.isArray(columnLabels));
      console.log('firstItem.column_labels:', insertData[0]?.column_labels);
      console.log('firstItem.column_labels 类型:', typeof insertData[0]?.column_labels);
      console.log('firstItem.column_labels 是否数组:', Array.isArray(insertData[0]?.column_labels));
      
      const { data: insertedData, error: insertError } = await supabase
        .from('product_inspection_work_plans')
        .insert(insertData)
        .select();

      if (insertError) {
        console.error('插入数据失败:', insertError);
        return NextResponse.json({ error: '保存失败：' + insertError.message }, { status: 500 });
      }
      
      console.log('插入数据成功，插入的数据:', insertedData);
    } else {
      console.log('没有数据需要插入');
    }

    return NextResponse.json({ success: true, message: '保存成功' });
  } catch (error) {
    console.error('保存工作规划异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
