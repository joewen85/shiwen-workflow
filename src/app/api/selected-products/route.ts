import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function POST(request: NextRequest) {
  try {
    const session = request.headers.get('x-session');
    if (!session) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const supabase = getSupabaseClient(session);
    const { data: { user }, error: userError } = await supabase.auth.getUser(session);
    if (userError || !user) {
      console.error('获取用户失败:', userError);
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    console.log('当前用户:', user.id);

    const body = await request.json();
    const { product_ids } = body;

    if (!product_ids || !Array.isArray(product_ids)) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    console.log('保存选中店铺:', { user_id: user.id, product_ids });

    // 使用 service_role_key 绕过 RLS
    const adminClient = getSupabaseClient();

    // 先删除该用户之前的选中记录
    const { error: deleteError } = await adminClient
      .from('selected_products')
      .delete()
      .eq('user_id', user.id);

    if (deleteError) {
      console.error('删除旧记录失败:', deleteError);
    }

    // 插入新的选中记录
    const records = product_ids.map(product_id => ({
      user_id: user.id,
      product_id,
    }));

    const { data, error } = await adminClient
      .from('selected_products')
      .insert(records)
      .select();

    if (error) {
      console.error('保存选中店铺失败:', error);
      console.error('插入数据:', records);
      return NextResponse.json({ error: `保存失败：${error.message}` }, { status: 500 });
    }

    console.log('保存成功:', data);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('保存选中产品异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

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

    // 使用 service_role_key 绕过 RLS
    const adminClient = getSupabaseClient();

    const { data, error } = await adminClient
      .from('selected_products')
      .select('product_id')
      .eq('user_id', user.id);

    if (error) {
      console.error('获取选中店铺失败:', error);
      return NextResponse.json({ error: '获取失败' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      data: data.map(d => d.product_id)
    });
  } catch (error) {
    console.error('获取选中店铺异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
