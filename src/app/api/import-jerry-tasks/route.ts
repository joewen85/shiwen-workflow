import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 梁志伟 (Jerry) 的任务数据
const jerryTasks = [
  { name: '视觉设计费用款式', description: '视觉设计费用款式', project: 'USPCC', brand: '', platform: '', department: '', status: 'active', priority: 'high', progress: 80, start_date: '2026-08-18', end_date: '2026-08-19', estimated_time: null },
  { name: '周会', description: '周会', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'high', progress: 0, start_date: '2026-08-18', end_date: '2026-08-18', estimated_time: null },
  { name: '赠品入驻潮玩', description: '赠品入驻潮玩', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'medium', progress: 0, start_date: '2026-08-12', end_date: '2026-08-22', estimated_time: null },
  { name: '天猫国际大贸上架', description: '天猫国际大贸上架', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'high', progress: 0, start_date: '2026-08-18', end_date: null, estimated_time: null },
  { name: '推广', description: '推广', project: '定期', brand: '', platform: '', department: '', status: 'draft', priority: 'medium', progress: 0, start_date: '2026-05-06', end_date: '2026-05-08', estimated_time: null },
  { name: '新品资料', description: '新品资料', project: '汇奇', brand: '', platform: '', department: '', status: 'draft', priority: 'high', progress: 0, start_date: '2026-08-12', end_date: '2026-08-17', estimated_time: null },
  { name: '多多跨境 edc 汇奇花切店铺', description: '多多跨境 edc 汇奇花切店铺', project: '潮玩', brand: '', platform: '', department: '', status: 'draft', priority: 'high', progress: 0, start_date: '2026-07-23', end_date: null, estimated_time: null },
  { name: '汇奇 ERP 资料', description: '汇奇 ERP 资料', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'medium', progress: 0, start_date: '2026-06-16', end_date: null, estimated_time: null },
  { name: '汇奇花切开旗舰店', description: '汇奇花切开旗舰店', project: '汇奇', brand: '', platform: '', department: '', status: 'active', priority: 'high', progress: 15, start_date: '2026-07-07', end_date: null, estimated_time: null },
  { name: '汇奇催款', description: '汇奇催款', project: '汇奇', brand: '', platform: '', department: '', status: 'active', priority: 'medium', progress: 50, start_date: '2026-05-23', end_date: '2026-05-24', estimated_time: null },
  { name: '经销商 - 老账单', description: '经销商老账单', project: '其他', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-07-23', end_date: null, estimated_time: null },
  { name: '扭蛋', description: '扭蛋', project: '汇奇', brand: '', platform: '', department: '', status: 'active', priority: 'medium', progress: 30, start_date: '2026-07-07', end_date: null, estimated_time: null },
  { name: '经销', description: '经销', project: '潮玩', brand: '', platform: '', department: '', status: 'active', priority: 'medium', progress: 80, start_date: '2026-04-30', end_date: '2026-05-08', estimated_time: null },
  { name: '开店', description: '开店', project: '潮玩', brand: '', platform: '', department: '', status: 'active', priority: 'medium', progress: 0, start_date: '2026-05-11', end_date: null, estimated_time: null },
  { name: '推广', description: '推广', project: '定期', brand: '', platform: '', department: '', status: 'draft', priority: 'medium', progress: 0, start_date: '2026-05-06', end_date: '2026-05-06', estimated_time: null },
  { name: '视觉', description: '视觉', project: '潮玩', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-07-07', end_date: null, estimated_time: null },
  { name: '入驻 - 塔罗牌', description: '入驻塔罗牌', project: '潮玩', brand: '', platform: '', department: '', status: 'draft', priority: 'medium', progress: 0, start_date: '2026-07-07', end_date: null, estimated_time: null },
  { name: '详情', description: '详情', project: '汇奇', brand: '', platform: '', department: '', status: 'draft', priority: 'medium', progress: 0, start_date: '2026-05-11', end_date: null, estimated_time: null },
  { name: '国外开催事', description: '国外开催事', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-07-11', end_date: null, estimated_time: null },
  { name: '跨境道具费用', description: '跨境道具费用', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-07-11', end_date: null, estimated_time: null },
  { name: '开店', description: '开店', project: '潮玩', brand: '', platform: '', department: '', status: 'active', priority: 'low', progress: 70, start_date: '2026-03-29', end_date: '2026-03-23', estimated_time: null },
  { name: '数据', description: '数据', project: '汇奇', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-07-09', end_date: null, estimated_time: null },
  { name: 'EEC-视觉', description: 'EEC 视觉', project: '潮玩', brand: '', platform: '', department: '', status: 'draft', priority: 'medium', progress: 0, start_date: '2026-07-08', end_date: null, estimated_time: null },
  { name: '视频', description: '视频', project: '汇奇', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-04-06', end_date: null, estimated_time: null },
  { name: '拼多多', description: '拼多多', project: '潮玩', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-06-16', end_date: null, estimated_time: null },
  { name: '财务', description: '财务', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-05-14', end_date: '2026-05-15', estimated_time: null },
  { name: '扭蛋', description: '扭蛋', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'high', progress: 0, start_date: '2026-05-12', end_date: null, estimated_time: null },
  { name: 'H 面', description: 'H 面', project: 'USPCC', brand: '', platform: '', department: '', status: 'draft', priority: 'low', progress: 0, start_date: '2026-05-25', end_date: null, estimated_time: null },
  { name: '裂变', description: '裂变', project: 'Bicycle 资源', brand: '', platform: '', department: '', status: 'active', priority: 'medium', progress: 50, start_date: '2026-04-05', end_date: '2026-04-14', estimated_time: null },
];

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: '认证失败' }, { status: 401 });
    }

    const serviceClient = getSupabaseClient();

    // 查找梁志伟的用户 ID
    const { data: profile } = await serviceClient
      .from('profiles')
      .select('id')
      .eq('username', 'liangzhiwei')
      .or('display_name.eq.梁志伟')
      .single();

    const executorId = profile?.id || user.id;

    // 批量插入任务
    const tasksToInsert = jerryTasks.map(task => ({
      ...task,
      assigner_id: user.id,
      executor_id: executorId,
      collaborators: [],
      skill_id: null,
      fixed_date_weight_id: null,
      registration_date_weight_id: null,
      notes: '',
      created_by: user.id,
    }));

    const { data, error } = await serviceClient
      .from('workflows')
      .insert(tasksToInsert)
      .select();

    if (error) {
      console.error('批量导入任务失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `成功导入 ${data.length} 个任务`,
      data: data,
    });
  } catch (error: any) {
    console.error('导入任务异常:', error);
    return NextResponse.json({ error: error.message || '导入失败' }, { status: 500 });
  }
}
