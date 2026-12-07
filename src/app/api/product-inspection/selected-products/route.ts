import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET - 获取用户勾选的产品列表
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

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('product_inspection_selected_products')
      .select('product_id')
      .eq('created_by', user.id);

    if (error) {
      console.error('查询勾选产品失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    const productIds = data?.map(item => item.product_id) || [];
    return NextResponse.json({ success: true, data: productIds });
  } catch (error) {
    console.error('获取勾选产品异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

// POST - 保存用户勾选的产品列表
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
    const { productIds } = body;

    if (!Array.isArray(productIds)) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    // 删除该用户的所有勾选记录
    const { error: deleteError } = await supabase
      .from('product_inspection_selected_products')
      .delete()
      .eq('created_by', user.id);

    if (deleteError) {
      console.error('删除旧勾选记录失败:', deleteError);
    }

    // 插入新的勾选记录
    if (productIds.length > 0) {
      const insertData = productIds.map(productId => ({
        created_by: user.id,
        product_id: productId,
      }));

      const { error: insertError } = await supabase
        .from('product_inspection_selected_products')
        .insert(insertData);

      if (insertError) {
        console.error('插入勾选记录失败:', insertError);
        return NextResponse.json({ error: '保存失败' }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, message: '保存成功' });
  } catch (error) {
    console.error('保存勾选产品异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
