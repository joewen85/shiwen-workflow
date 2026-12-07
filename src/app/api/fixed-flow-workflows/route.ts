import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 仅允许删除已保存固定流程的实例；不接受任意任务 ID，不操作普通工作登记。
export async function DELETE(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });
    const { data: { user }, error: authError } = await getSupabaseClient(token).auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '登录已失效' }, { status: 401 });
    const flowId = String(request.nextUrl.searchParams.get('flowId') || '').trim();
    if (!flowId || flowId.length > 200) return NextResponse.json({ error: '固定流程编号无效' }, { status: 400 });
    const client = getSupabaseClient();
    const { data: workspace, error: workspaceError } = await client.from('workflows')
      .select('id, canvas_data').eq('category', 'daily_workspace').order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (workspaceError) throw new Error(workspaceError.message);
    const config = workspace?.canvas_data?.activityWorkspace;
    const flows = Array.isArray(config?.fixedFlows) ? config.fixedFlows : [];
    if (!workspace) return NextResponse.json({ error: '日常配置不存在，请刷新' }, { status: 404 });
    const metadata = { activityTask: { fixedFlowId: flowId } };
    const { data: rows, error: readError } = await client.from('workflows').select('id')
      .in('category', ['fixed_flow_task', 'daily_activity']).contains('canvas_data', metadata);
    if (readError) throw new Error(readError.message);
    const ids = (rows || []).map(row => row.id);
    if (!ids.length && !flows.some((flow: { id?: string }) => flow.id === flowId)) return NextResponse.json({ error: '固定流程不存在，请刷新' }, { status: 404 });
    if (ids.length) {
      const { error: referenceError } = await client.from('ai_selected_tasks').delete().in('task_id', ids);
      if (referenceError && !/does not exist|schema cache|could not find|不存在/i.test(referenceError.message)) throw new Error(referenceError.message);
      const { error } = await client.from('workflows').delete().in('id', ids)
        .in('category', ['fixed_flow_task', 'daily_activity']).contains('canvas_data', metadata);
      if (error) throw new Error(error.message);
    }
    const { error } = await client.from('workflows').update({
      canvas_data: { ...workspace.canvas_data, activityWorkspace: {
        ...config, fixedFlows: flows.filter((flow: { id?: string }) => flow.id !== flowId),
      } }, updated_at: new Date().toISOString(),
    }).eq('id', workspace.id).eq('category', 'daily_workspace');
    if (error) throw new Error('流程任务已删除，但更新流程列表失败：' + error.message);
    return NextResponse.json({ success: true, deletedCount: ids.length });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '删除固定流程失败' }, { status: 500 });
  }
}
