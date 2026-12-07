import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { ContentSyncSnapshot, patchSelectedShopContent, validateContentSyncSnapshot } from '@/lib/selected-shop-content-sync';

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const authClient = getSupabaseClient(token);
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '登录已失效，请重新登录' }, { status: 401 });
    const body = await request.json();
    const { sourceShopId, year, month } = body;
    const snapshot = body.snapshot as ContentSyncSnapshot;
    const targetShopIds: string[] = Array.isArray(body.targetShopIds)
      ? [...new Set<string>(body.targetShopIds.filter((id: unknown) => typeof id === 'string' && id))] : [];
    if (!sourceShopId || typeof sourceShopId !== 'string' || !Number.isInteger(year) || year < 2000 || year > 2200 ||
        !Number.isInteger(month) || month < 1 || month > 12 || !targetShopIds.length || targetShopIds.length > 50 ||
        targetShopIds.includes(sourceShopId)) {
      return NextResponse.json({ error: '请选择 1–50 个其他店铺和有效月份' }, { status: 400 });
    }
    try { validateContentSyncSnapshot(snapshot); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : '选区无效' }, { status: 400 }); }
    const supabase = getSupabaseClient();
    const { data: shops, error: shopError } = await supabase.from('shops').select('id, shop_name')
      .in('id', [sourceShopId, ...targetShopIds]);
    if (shopError) throw new Error(shopError.message);
    if (!shops?.some(shop => String(shop.id) === sourceShopId) ||
        targetShopIds.some(id => !shops.some(shop => String(shop.id) === id))) {
      return NextResponse.json({ error: '有店铺已被删除，请重新选择' }, { status: 400 });
    }
    const { data: tables, error: tableError } = await supabase.from('work_content_tables').select('*')
      .in('shop_id', targetShopIds).eq('year', year).eq('month', month);
    if (tableError) throw new Error(tableError.message);
    const results: { shopId: string; shopName: string; success: boolean; error?: string }[] = [];
    for (const shopId of targetShopIds) {
      const shopName = shops.find(shop => String(shop.id) === shopId)?.shop_name || shopId;
      try {
        const matches = (tables || []).filter(table => String(table.shop_id) === shopId);
        if (matches.length !== 1) throw new Error(matches.length ? '工作表重复，请先检查' : '该店铺本月尚未保存工作表，请先初始化并保存');
        const table = matches[0];
        const rowsData = patchSelectedShopContent(snapshot, table);
        // Optimistic version guard rejects edits made after our read. Never replace daily records.
        let update = supabase.from('work_content_tables').update({ rows_data: rowsData, updated_at: new Date().toISOString() })
          .eq('id', table.id).eq('shop_id', shopId).eq('year', year).eq('month', month);
        update = table.updated_at ? update.eq('updated_at', table.updated_at) : update.is('updated_at', null);
        const { data, error } = await update.select('id');
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error('工作表刚被其他人修改，请重新同步');
        results.push({ shopId, shopName, success: true });
      } catch (error) {
        results.push({ shopId, shopName, success: false, error: error instanceof Error ? error.message : '同步失败' });
      }
    }
    return NextResponse.json({ success: results.every(result => result.success), results });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '同步失败' }, { status: 500 });
  }
}
