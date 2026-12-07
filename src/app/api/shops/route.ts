import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const PRODUCT_ASSIGNMENT_CATEGORY = 'shop_product_assignment';

function normalizeProductTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map(item => String(item || '').trim()).filter(Boolean)));
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const brand = searchParams.get('brand');
    const platform = searchParams.get('platform');
    const owner = searchParams.get('owner');
    const shopName = searchParams.get('shopName');

    const supabase = getSupabaseClient();
    // brand/platform 为空的记录只用于“基础资料 → 店铺名称”目录，不进入业务店铺列表。
    let query = supabase
      .from('shops')
      .select('*')
      .not('brand', 'is', null)
      .not('platform', 'is', null)
      .order('brand', { ascending: true });

    if (brand && brand !== '全部') {
      query = query.eq('brand', brand);
    }
    if (platform && platform !== '全部') {
      query = query.eq('platform', platform);
    }
    if (owner && owner !== '全部') {
      query = query.ilike('owner', `%${owner}%`);
    }
    if (shopName && shopName !== '全部') {
      query = query.eq('shop_name', shopName);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const shops = data || [];
    const shopIds = shops.map(shop => String(shop.id)).filter(Boolean);
    const tagsByShop = new Map<string, string[]>();

    if (shopIds.length > 0) {
      const { data: tagRows, error: tagError } = await supabase
        .from('products')
        .select('platform,product_name,name')
        .eq('category', PRODUCT_ASSIGNMENT_CATEGORY)
        .in('platform', shopIds);
      if (tagError) {
        return NextResponse.json({ success: false, error: tagError.message }, { status: 500 });
      }
      for (const row of tagRows || []) {
        const shopId = String(row.platform || '');
        const tag = String(row.product_name || row.name || '').trim();
        if (!shopId || !tag) continue;
        const existing = tagsByShop.get(shopId) || [];
        if (!existing.includes(tag)) existing.push(tag);
        tagsByShop.set(shopId, existing);
      }
    }

    return NextResponse.json({
      success: true,
      data: shops.map(shop => ({ ...shop, product_tags: tagsByShop.get(String(shop.id)) || [] })),
    });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : '店铺列表加载失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ success: false, error: '请先登录' }, { status: 401 });
    const authClient = getSupabaseClient(token);
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ success: false, error: '登录已失效，请重新登录' }, { status: 401 });

    const body = await request.json();
    // 兼容旧版店铺管理页的 products 字段，避免前后端版本短暂不一致时无法新增。
    const shops = body.shops ?? body.products;

    if (!shops || !Array.isArray(shops)) {
      return NextResponse.json({ success: false, error: 'Invalid data' }, { status: 400 });
    }

    const normalized = shops.map((shop: Record<string, unknown>) => ({
      id: String(shop.id || crypto.randomUUID()),
      brand: String(shop.brand || '').trim(),
      platform: String(shop.platform || '').trim(),
      shop_name: String(shop.shop_name || shop.product_name || '').trim(),
      owner: String(shop.owner || shop.manager || '').trim(),
      product_tags: Array.isArray(shop.product_tags) ? normalizeProductTags(shop.product_tags) : undefined,
      updated_at: new Date().toISOString(),
    }));

    if (normalized.some(shop => !shop.brand || !shop.platform || !shop.shop_name || !shop.owner)) {
      return NextResponse.json({ success: false, error: '品牌、平台、店铺名称和负责人均为必填项' }, { status: 400 });
    }

    const supabase = getSupabaseClient();
    const shopRows = normalized.map(({ product_tags: _productTags, ...shop }) => shop);
    const { data, error } = await supabase
      .from('shops')
      .upsert(shopRows, { onConflict: 'id' })
      .select();

    if (error) {
      const message = /relation .*shops.* does not exist|schema cache/i.test(error.message)
        ? '店铺数据表尚未初始化，请先在 Supabase 执行 supabase/migrations/202609040001_initial_schema.sql'
        : error.message;
      return NextResponse.json({ success: false, error: message }, { status: 500 });
    }

    const savedShops = data || [];
    for (const savedShop of savedShops) {
      const source = normalized.find(shop => shop.id === savedShop.id);
      if (!source || source.product_tags === undefined) continue;

      const { error: clearError } = await supabase
        .from('products')
        .delete()
        .eq('category', PRODUCT_ASSIGNMENT_CATEGORY)
        .eq('platform', savedShop.id);
      if (clearError) {
        return NextResponse.json({ success: false, error: `产品标签更新失败：${clearError.message}` }, { status: 500 });
      }

      if (source.product_tags.length > 0) {
        const { error: insertError } = await supabase.from('products').insert(
          source.product_tags.map(tag => ({
            created_by: user.id,
            brand: savedShop.brand,
            platform: savedShop.id,
            product_name: tag,
            name: tag,
            category: PRODUCT_ASSIGNMENT_CATEGORY,
          }))
        );
        if (insertError) {
          return NextResponse.json({ success: false, error: `产品标签更新失败：${insertError.message}` }, { status: 500 });
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: savedShops.map(shop => {
        const source = normalized.find(item => item.id === shop.id);
        return { ...shop, product_tags: source?.product_tags || [] };
      }),
    });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : '保存店铺失败' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    // 优先从 query 参数读取 ids（网关可能剥离 DELETE 的 body），兼容 body 方式
    let ids: string[] | null = null;
    const { searchParams } = new URL(request.url);
    const qIds = searchParams.get('ids');
    if (qIds) {
      ids = qIds.split(',').map((s) => s.trim()).filter(Boolean);
    } else {
      const body = await request.json().catch(() => null);
      ids = body?.ids;
    }

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ success: false, error: 'Invalid data' }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    const { error: productTagError } = await supabase
      .from('products')
      .delete()
      .eq('category', PRODUCT_ASSIGNMENT_CATEGORY)
      .in('platform', ids);

    if (productTagError) {
      return NextResponse.json({ success: false, error: '删除产品标签关联失败：' + productTagError.message }, { status: 500 });
    }

    // 先删除关联的工作内容表格数据（外键约束）
    const { error: tableError } = await supabase
      .from('work_content_tables')
      .delete()
      .in('shop_id', ids);

    if (tableError) {
      return NextResponse.json({ success: false, error: '删除关联表格失败：' + tableError.message }, { status: 500 });
    }

    const { error } = await supabase.from('shops').delete().in('id', ids);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : '删除店铺失败' }, { status: 500 });
  }
}
