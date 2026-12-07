import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// POST /api/workflows/[id]/nodes - 创建节点
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const { id: workflowId } = await params;
  const body = await req.json();
  const serviceClient = getSupabaseClient();

  const { data: node, error: insertError } = await serviceClient
    .from('workflow_nodes')
    .insert({
      workflow_id: workflowId,
      node_type: body.node_type,
      title: body.title || '新节点',
      config: body.config || {},
      position_x: body.position_x || 0,
      position_y: body.position_y || 0,
    })
    .select()
    .single();

  if (insertError) throw new Error(`创建节点失败: ${insertError.message}`);
  return NextResponse.json({ node });
}

// PUT /api/workflows/[id]/nodes - 批量更新节点
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const { id: workflowId } = await params;
  const body = await req.json();
  const serviceClient = getSupabaseClient();

  // body.nodes: array of { id, title?, config?, position_x?, position_y? }
  if (body.nodes && Array.isArray(body.nodes)) {
    for (const n of body.nodes) {
      const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (n.title !== undefined) updateData.title = n.title;
      if (n.config !== undefined) updateData.config = n.config;
      if (n.position_x !== undefined) updateData.position_x = n.position_x;
      if (n.position_y !== undefined) updateData.position_y = n.position_y;

      const { error } = await serviceClient
        .from('workflow_nodes')
        .update(updateData)
        .eq('id', n.id)
        .eq('workflow_id', workflowId);

      if (error) throw new Error(`更新节点失败: ${error.message}`);
    }
  }

  // body.edges: array of { id?, source_node_id, target_node_id, label?, condition? }
  if (body.edges) {
    // Delete all existing edges for this workflow and re-insert
    await serviceClient
      .from('workflow_edges')
      .delete()
      .eq('workflow_id', workflowId);

    if (body.edges.length > 0) {
      const edgesToInsert = body.edges.map((e: { source_node_id: string; target_node_id: string; label?: string; condition?: unknown }) => ({
        workflow_id: workflowId,
        source_node_id: e.source_node_id,
        target_node_id: e.target_node_id,
        label: e.label || null,
        condition: e.condition || null,
      }));

      const { error } = await serviceClient
        .from('workflow_edges')
        .insert(edgesToInsert);

      if (error) throw new Error(`保存连线失败: ${error.message}`);
    }
  }

  // Delete nodes if specified
  if (body.delete_node_ids && Array.isArray(body.delete_node_ids) && body.delete_node_ids.length > 0) {
    const { error } = await serviceClient
      .from('workflow_nodes')
      .delete()
      .in('id', body.delete_node_ids)
      .eq('workflow_id', workflowId);

    if (error) throw new Error(`删除节点失败: ${error.message}`);
  }

  return NextResponse.json({ message: '保存成功' });
}
