import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(request: NextRequest) {
  try {
    const session = request.headers.get('x-session');
    if (!session) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const client = getSupabaseClient(session);
    const { data: { user }, error: userError } = await client.auth.getUser(session);
    if (userError || !user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    const productId = searchParams.get('productId');

    if (!year || !month) {
      return NextResponse.json({ error: '缺少年份或月份参数' }, { status: 400 });
    }

    const supabase = getSupabaseClient();
    let query = supabase
      .from('product_inspection_design_arrangements')
      .select('*')
      .eq('created_by', user.id)
      .eq('year', parseInt(year))
      .eq('month', parseInt(month));

    // 如果传入了 productId，则按 productId 过滤
    if (productId) {
      query = query.eq('product_id', productId);
    }

    const { data, error } = await query.order('row_index', { ascending: true });

    if (error) {
      console.error('查询设计安排失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取设计安排异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = request.headers.get('x-session');
    if (!session) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const client = getSupabaseClient(session);
    const { data: { user }, error: userError } = await client.auth.getUser(session);
    if (userError || !user) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    const body = await request.json();
    const { year, month, productId, rows, columnLabels } = body;

    if (!year || !month || !rows || !Array.isArray(rows)) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    // 删除该用户该月该产品的所有数据
    let deleteQuery = supabase
      .from('product_inspection_design_arrangements')
      .delete()
      .eq('created_by', user.id)
      .eq('year', year)
      .eq('month', month);

    if (productId) {
      deleteQuery = deleteQuery.eq('product_id', productId);
    }

    const { error: deleteError } = await deleteQuery;

    if (deleteError) {
      console.error('删除旧数据失败:', deleteError);
    }

    // 插入新数据
    const insertData = rows.map((row: any, index: number) => ({
      created_by: user.id,
      year: year,
      month: month,
      product_id: productId || null,
      row_index: index,
      platform: row.platform || '',
      shop: row.shop || '',
      extras: row.extras || [],
      column_labels: columnLabels && Array.isArray(columnLabels) ? columnLabels : [],
      day_data: row.dayData || {},
      day_colors: row.dayColors || {},
      merged_cells: row.mergedCells || [],
    }));

    if (insertData.length > 0) {
      console.log('=== design-arrangements 插入数据 ===');
      console.log('count:', insertData.length);
      console.log('columnLabels:', columnLabels);
      console.log('firstItem:', insertData[0]);
      
      const { data: insertedData, error: insertError } = await supabase
        .from('product_inspection_design_arrangements')
        .insert(insertData)
        .select();

      if (insertError) {
        console.error('插入数据失败:', insertError);
        return NextResponse.json({ error: '保存失败：' + insertError.message }, { status: 500 });
      }
      
      console.log('插入成功:', insertedData?.length, '条');
    }

    return NextResponse.json({ success: true, message: '保存成功' });
  } catch (error) {
    console.error('保存设计安排异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
