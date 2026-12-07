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
    const brand = searchParams.get('brand');
    const platform = searchParams.get('platform');
    const product = searchParams.get('product');
    const manager = searchParams.get('manager');

    let query = supabase
      .from('products')
      .select('*')
      .or('category.is.null,category.not.in.(shop_product_catalog,shop_product_assignment)')
      .order('created_at', { ascending: false });

    if (brand && brand !== '全部品牌') {
      query = query.eq('brand', brand);
    }
    if (platform && platform !== '全部平台') {
      query = query.eq('platform', platform);
    }
    if (product && product !== '所有店铺') {
      query = query.ilike('product_name', `%${product}%`);
    }
    if (manager && manager !== '全部负责人') {
      query = query.eq('manager', manager);
    }

    const { data, error } = await query;

    if (error) {
      console.error('查询产品失败:', error);
      return NextResponse.json({ error: '查询失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取产品异常:', error);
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
    const { brand, platform, product_name, manager } = body;

    if (!brand || !platform || !product_name) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('products')
      .insert({
        created_by: user.id,
        brand,
        platform,
        product_name,
        manager: manager || null,
      })
      .select()
      .single();

    if (error) {
      console.error('插入产品失败:', error);
      return NextResponse.json({ error: '保存失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('保存产品异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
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
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少店铺ID' }, { status: 400 });
    }

    const body = await request.json();
    const { brand, platform, product_name, manager } = body;

    if (!brand || !platform || !product_name) {
      return NextResponse.json({ error: '参数错误' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('products')
      .update({
        brand,
        platform,
        product_name,
        manager: manager || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('更新店铺失败:', error);
      return NextResponse.json({ error: '更新失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('更新店铺异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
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
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少产品ID' }, { status: 400 });
    }

    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('删除产品失败:', error);
      return NextResponse.json({ error: '删除失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除产品异常:', error);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
