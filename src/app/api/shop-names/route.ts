import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

async function requireUser(request: NextRequest) {
  const token = request.headers.get('x-session');
  if (!token) return { error: '请先登录' } as const;
  const authClient = getSupabaseClient(token);
  const { data: { user }, error } = await authClient.auth.getUser();
  if (error || !user) return { error: '登录已失效，请重新登录' } as const;
  return { user } as const;
}

function databaseError(message: string) {
  return /relation .*shops.* does not exist|schema cache/i.test(message)
    ? '店铺数据表尚未初始化，请先执行初始数据库脚本'
    : message;
}

const catalogQuery = () => getSupabaseClient()
  .from('shops')
  .select('id,shop_name,created_at,updated_at')
  .is('brand', null)
  .is('platform', null)
  .is('owner', null);

export async function GET(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });

    const supabase = getSupabaseClient();
    let { data, error } = await catalogQuery().order('shop_name', { ascending: true });
    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });

    // 升级后的首次访问：将已有业务店铺名称去重复制为纯名称目录，原记录不变。
    if (!data?.length) {
      const { data: existingShops, error: existingError } = await supabase
        .from('shops')
        .select('shop_name')
        .not('brand', 'is', null);
      if (existingError) return NextResponse.json({ success: false, error: databaseError(existingError.message) }, { status: 500 });

      const names = [...new Set((existingShops || [])
        .map((shop) => String(shop.shop_name || '').trim())
        .filter(Boolean))];
      if (names.length) {
        const { error: insertError } = await supabase.from('shops').insert(
          names.map((shop_name) => ({ shop_name, brand: null, platform: null, owner: null }))
        );
        if (insertError) return NextResponse.json({ success: false, error: databaseError(insertError.message) }, { status: 500 });
        const refreshed = await catalogQuery().order('shop_name', { ascending: true });
        data = refreshed.data;
        error = refreshed.error;
        if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });
      }
    }

    return NextResponse.json({
      success: true,
      data: (data || []).map((item) => ({
        id: item.id,
        name: item.shop_name,
        created_at: item.created_at,
        updated_at: item.updated_at,
      })),
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '店铺名称列表加载失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });

    const body = await request.json();
    const name = String(body.name || '').trim();
    if (!name) return NextResponse.json({ success: false, error: '请输入店铺名称' }, { status: 400 });

    const supabase = getSupabaseClient();
    const { data: duplicate } = await supabase
      .from('shops')
      .select('id')
      .is('brand', null)
      .is('platform', null)
      .is('owner', null)
      .ilike('shop_name', name)
      .limit(1);
    if (duplicate?.length) return NextResponse.json({ success: false, error: '该店铺名称已存在' }, { status: 409 });

    const { data, error } = await supabase
      .from('shops')
      .insert({ shop_name: name, brand: null, platform: null, owner: null })
      .select('id,shop_name,created_at,updated_at')
      .single();

    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });
    return NextResponse.json({ success: true, data: { ...data, name: data.shop_name } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '保存店铺名称失败' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });

    const body = await request.json();
    const id = String(body.id || '').trim();
    const name = String(body.name || '').trim();
    if (!id || !name) return NextResponse.json({ success: false, error: '店铺编号和名称不能为空' }, { status: 400 });

    const supabase = getSupabaseClient();
    const { data: duplicate } = await supabase
      .from('shops')
      .select('id')
      .is('brand', null)
      .is('platform', null)
      .is('owner', null)
      .ilike('shop_name', name)
      .neq('id', id)
      .limit(1);
    if (duplicate?.length) return NextResponse.json({ success: false, error: '该店铺名称已存在' }, { status: 409 });

    const { data, error } = await supabase
      .from('shops')
      .update({ shop_name: name, updated_at: new Date().toISOString() })
      .eq('id', id)
      .is('brand', null)
      .is('platform', null)
      .is('owner', null)
      .select('id,shop_name,created_at,updated_at')
      .single();

    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });
    return NextResponse.json({ success: true, data: { ...data, name: data.shop_name } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '更新店铺名称失败' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });

    const id = new URL(request.url).searchParams.get('id');
    if (!id) return NextResponse.json({ success: false, error: '缺少店铺编号' }, { status: 400 });

    const { error } = await getSupabaseClient()
      .from('shops')
      .delete()
      .eq('id', id)
      .is('brand', null)
      .is('platform', null)
      .is('owner', null);
    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '删除店铺名称失败' }, { status: 500 });
  }
}
