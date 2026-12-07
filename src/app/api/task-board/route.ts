import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { buildBoardTasks } from '@/lib/task-board-data';
import { boardToday } from '@/lib/task-board-statistics';

export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const authClient = getSupabaseClient(token);
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '登录已失效，请重新登录' }, { status: 401 });
    const service = getSupabaseClient();
    // Resolve only the caller's active profile and trusted role before choosing a data scope.
    const { data: caller, error: profileError } = await service.from('profiles').select('id, username, display_name, is_active, roles(name)').eq('id', user.id).maybeSingle();
    if (profileError || !caller || caller.is_active === false) return NextResponse.json({ error: '账号无权读取看板' }, { status: 403 });
    const roles = caller.roles as unknown as { name: string } | { name: string }[] | null;
    const roleName = Array.isArray(roles) ? roles[0]?.name : roles?.name;
    const canViewAll = roleName === 'super_admin' || roleName === 'admin';
    // Non-admin reads retain the caller's RLS client; the final response is also restricted to owned tasks.
    const reader = canViewAll ? service : authClient;
    const today = boardToday(), year = Number(request.nextUrl.searchParams.get('year') || today.slice(0, 4)), month = Number(request.nextUrl.searchParams.get('month') || today.slice(5, 7));
    if (!Number.isInteger(year) || year < 2000 || year > Number(today.slice(0, 4)) + 10 || !Number.isInteger(month) || month < 1 || month > 12) return NextResponse.json({ error: '请选择有效年份和月份（最多查看未来10年）' }, { status: 400 });
    async function readAll(table: string, columns = '*') {
      const rows: Record<string, any>[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await reader.from(table).select(columns).order('id').range(offset, offset + 999);
        if (error) throw new Error(`读取${table}失败：${error.message}`);
        rows.push(...(data || [])); if (!data || data.length < 1000) return rows;
      }
    }
    async function readShopCatalog() {
      const rows: Record<string, any>[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await service.from('shops').select('id, shop_name, brand, platform, owner').order('id').range(offset, offset + 999);
        if (error) throw new Error(`读取店铺资料失败：${error.message}`);
        rows.push(...(data || [])); if (!data || data.length < 1000) return rows;
      }
    }
    const [workflows, fixedWorks, meetings, patrolTables, profiles, shops] = await Promise.all([
      readAll('workflows'), readAll('fixed_works'), readAll('meeting_registers'), readAll('work_content_tables'),
      canViewAll ? readAll('profiles', 'id, username, display_name') : Promise.resolve([caller]),
      readShopCatalog(),
    ]);
    const cutoff = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10), result = buildBoardTasks({ workflows, fixedWorks, meetings, patrolTables, profiles, shops }, cutoff);
    const tasks = canViewAll ? result.tasks : result.tasks.filter(task => task.ownerIds.includes(user.id)).map(task => ({ ...task, ownerIds: [user.id], ownerNames: [caller.display_name || caller.username || '本人'] }));
    const currentYear = Number(today.slice(0, 4));
    const years = [...new Set([currentYear, currentYear + 1, currentYear + 2, year, ...tasks.flatMap(task => [task.dueDate, task.createdDate, ...task.completionDates]).map(date => Number(date?.slice(0, 4))).filter(value => value >= 2000 && value <= currentYear + 10)])].sort((a, b) => b - a);
    return NextResponse.json({ tasks, warnings: canViewAll ? result.warnings : [], today, cutoff, years, scope: canViewAll ? 'all' : 'self' });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '看板数据读取失败' }, { status: 500 });
  }
}
