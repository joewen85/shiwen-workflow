import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const CATALOG_CATEGORY = 'shop_product_catalog';
const ASSIGNMENT_CATEGORY = 'shop_product_assignment';

async function requireUser(request: NextRequest) {
  const token = request.headers.get('x-session');
  if (!token) return { error: '请先登录' } as const;
  const authClient = getSupabaseClient(token);
  const { data: { user }, error } = await authClient.auth.getUser();
  if (error || !user) return { error: '登录已失效，请重新登录' } as const;
  return { user } as const;
}

function productName(value: unknown) {
  return String(value || '').trim();
}

function databaseError(message: string) {
  return /relation .*products.* does not exist|schema cache/i.test(message)
    ? '产品数据表尚未初始化，请先执行初始数据库脚本'
    : message;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });

    const { data, error } = await getSupabaseClient()
      .from('products')
      .select('id,product_name,name,created_at,updated_at')
      .eq('category', CATALOG_CATEGORY)
      .order('created_at', { ascending: true });
    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });

    return NextResponse.json({
      success: true,
      data: (data || []).map(item => ({
        id: item.id,
        name: productName(item.product_name || item.name),
        created_at: item.created_at,
        updated_at: item.updated_at,
      })).filter(item => item.name),
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '产品标签加载失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });
    const body = await request.json();
    const name = productName(body.name);
    if (!name) return NextResponse.json({ success: false, error: '请输入产品名称' }, { status: 400 });

    const supabase = getSupabaseClient();
    const { data: duplicate } = await supabase
      .from('products')
      .select('id')
      .eq('category', CATALOG_CATEGORY)
      .ilike('product_name', name)
      .limit(1);
    if (duplicate?.length) return NextResponse.json({ success: false, error: '该产品标签已存在' }, { status: 409 });

    const { data, error } = await supabase
      .from('products')
      .insert({
        product_name: name,
        name,
        category: CATALOG_CATEGORY,
        created_by: auth.user.id,
      })
      .select('id,product_name,name,created_at,updated_at')
      .single();
    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });
    return NextResponse.json({ success: true, data: { ...data, name } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '产品标签保存失败' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });
    const body = await request.json();
    const id = String(body.id || '').trim();
    const name = productName(body.name);
    if (!id || !name) return NextResponse.json({ success: false, error: '产品编号和名称不能为空' }, { status: 400 });

    const supabase = getSupabaseClient();
    const { data: current, error: currentError } = await supabase
      .from('products')
      .select('product_name,name')
      .eq('id', id)
      .eq('category', CATALOG_CATEGORY)
      .single();
    if (currentError) return NextResponse.json({ success: false, error: databaseError(currentError.message) }, { status: 500 });
    const oldName = productName(current.product_name || current.name);

    const { data: duplicate } = await supabase
      .from('products')
      .select('id')
      .eq('category', CATALOG_CATEGORY)
      .ilike('product_name', name)
      .neq('id', id)
      .limit(1);
    if (duplicate?.length) return NextResponse.json({ success: false, error: '该产品标签已存在' }, { status: 409 });

    const updatedAt = new Date().toISOString();
    const { data, error } = await supabase
      .from('products')
      .update({ product_name: name, name, updated_at: updatedAt })
      .eq('id', id)
      .eq('category', CATALOG_CATEGORY)
      .select('id,product_name,name,created_at,updated_at')
      .single();
    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });
    if (oldName && oldName !== name) {
      const { error: assignmentError } = await supabase
        .from('products')
        .update({ product_name: name, name, updated_at: updatedAt })
        .eq('category', ASSIGNMENT_CATEGORY)
        .eq('product_name', oldName);
      if (assignmentError) return NextResponse.json({ success: false, error: databaseError(assignmentError.message) }, { status: 500 });
    }
    return NextResponse.json({ success: true, data: { ...data, name } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '产品标签更新失败' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireUser(request);
    if ('error' in auth) return NextResponse.json({ success: false, error: auth.error }, { status: 401 });
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return NextResponse.json({ success: false, error: '缺少产品编号' }, { status: 400 });

    const supabase = getSupabaseClient();
    const { data: current, error: currentError } = await supabase
      .from('products')
      .select('product_name,name')
      .eq('id', id)
      .eq('category', CATALOG_CATEGORY)
      .single();
    if (currentError) return NextResponse.json({ success: false, error: databaseError(currentError.message) }, { status: 500 });
    const name = productName(current.product_name || current.name);
    if (name) {
      const { error: assignmentError } = await supabase
        .from('products')
        .delete()
        .eq('category', ASSIGNMENT_CATEGORY)
        .eq('product_name', name);
      if (assignmentError) return NextResponse.json({ success: false, error: databaseError(assignmentError.message) }, { status: 500 });
    }
    const { error } = await supabase.from('products').delete().eq('id', id).eq('category', CATALOG_CATEGORY);
    if (error) return NextResponse.json({ success: false, error: databaseError(error.message) }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '产品标签删除失败' }, { status: 500 });
  }
}

