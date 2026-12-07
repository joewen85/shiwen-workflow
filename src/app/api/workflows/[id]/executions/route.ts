import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET /api/workflows/[id]/executions - 获取执行历史
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const { id: workflowId } = await params;
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1');
  const pageSize = parseInt(searchParams.get('pageSize') || '20');

  const serviceClient = getSupabaseClient();

  const { data, error, count } = await serviceClient
    .from('workflow_executions')
    .select('id, status, trigger_type, input_data, output_data, error_message, started_at, completed_at, created_at', { count: 'exact' })
    .eq('workflow_id', workflowId)
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (error) throw new Error(`查询失败: ${error.message}`);

  return NextResponse.json({ executions: data || [], total: count || 0 });
}

// POST /api/workflows/[id]/executions - 执行工作流
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.headers.get('x-session');
  if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

  const client = getSupabaseClient(token);
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: '认证失败' }, { status: 401 });

  const { id: workflowId } = await params;
  const body = await req.json();
  const serviceClient = getSupabaseClient();

  // Check workflow exists and is active
  const { data: workflow } = await serviceClient
    .from('workflows')
    .select('id, status')
    .eq('id', workflowId)
    .maybeSingle();

  if (!workflow) return NextResponse.json({ error: '工作流不存在' }, { status: 404 });
  if (workflow.status !== 'active') {
    return NextResponse.json({ error: '工作流未激活，请先发布' }, { status: 400 });
  }

  // Create execution record
  const { data: execution, error: execError } = await serviceClient
    .from('workflow_executions')
    .insert({
      workflow_id: workflowId,
      status: 'running',
      trigger_type: body.trigger_type || 'manual',
      input_data: body.input_data || {},
      created_by: user.id,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (execError) throw new Error(`创建执行记录失败: ${execError.message}`);

  // Get all nodes and edges
  const { data: nodes } = await serviceClient
    .from('workflow_nodes')
    .select('id, node_type, title, config')
    .eq('workflow_id', workflowId);

  const { data: edges } = await serviceClient
    .from('workflow_edges')
    .select('id, source_node_id, target_node_id, label, condition')
    .eq('workflow_id', workflowId);

  // Simple execution: find start node, traverse the graph
  const startNode = (nodes || []).find(n => n.node_type === 'start');
  if (!startNode) {
    await serviceClient
      .from('workflow_executions')
      .update({ status: 'failed', error_message: '缺少开始节点', completed_at: new Date().toISOString() })
      .eq('id', execution.id);
    return NextResponse.json({ error: '工作流缺少开始节点' }, { status: 400 });
  }

  // Execute nodes sequentially
  const visited = new Set<string>();
  let currentNodeId: string | null = startNode.id;
  const nodeMap = new Map((nodes || []).map(n => [n.id, n]));
  const edgeMap = new Map<string, string[]>();

  for (const edge of edges || []) {
    if (!edgeMap.has(edge.source_node_id)) {
      edgeMap.set(edge.source_node_id, []);
    }
    edgeMap.get(edge.source_node_id)!.push(edge.target_node_id);
  }

  let executionSuccess = true;
  let executionError: string | null = null;

  while (currentNodeId && !visited.has(currentNodeId)) {
    visited.add(currentNodeId);
    const node = nodeMap.get(currentNodeId);
    if (!node) break;

    // Create node execution record
    const now = new Date().toISOString();
    const { data: nodeExec } = await serviceClient
      .from('workflow_node_executions')
      .insert({
        execution_id: execution.id,
        node_id: node.id,
        status: 'running',
        started_at: now,
      })
      .select()
      .single();

    // Simulate node execution
    try {
      // Mark as completed
      await serviceClient
        .from('workflow_node_executions')
        .update({
          status: 'completed',
          output_data: { message: `节点 "${node.title}" 执行完成` },
          completed_at: new Date().toISOString(),
        })
        .eq('id', nodeExec.id);
    } catch (err) {
      await serviceClient
        .from('workflow_node_executions')
        .update({
          status: 'failed',
          error_message: String(err),
          completed_at: new Date().toISOString(),
        })
        .eq('id', nodeExec.id);
      executionSuccess = false;
      executionError = `节点 "${node.title}" 执行失败`;
      break;
    }

    // Find next node
    const nextNodes = edgeMap.get(currentNodeId) || [];
    currentNodeId = nextNodes.length > 0 ? nextNodes[0] : null;
  }

  // Update execution status
  await serviceClient
    .from('workflow_executions')
    .update({
      status: executionSuccess ? 'completed' : 'failed',
      error_message: executionError,
      output_data: { nodes_executed: visited.size },
      completed_at: new Date().toISOString(),
    })
    .eq('id', execution.id);

  return NextResponse.json({ execution_id: execution.id, status: executionSuccess ? 'completed' : 'failed' });
}
