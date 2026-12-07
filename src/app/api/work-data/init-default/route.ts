import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// POST - 初始化默认权重数据
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const serviceClient = getSupabaseClient();

    // 先清空现有数据
    const clearTable = async (table: string) => {
      await serviceClient.from(table).delete().neq('id', '');
    };

    await clearTable('priority_weights');
    await clearTable('fixed_date_weights');
    await clearTable('completion_date_weights');
    await clearTable('task_cycle_weights');
    await clearTable('delay_weights');
    await clearTable('retention_date_weights');
    await clearTable('dependency_urgency_weights');
    await clearTable('estimated_time_weights');

    // 优先级权重配置
    const priorityWeights = [
      { name: '高优先级', description: '重要且紧急的任务', weight_value: 99 },
      { name: '中优先级', description: '重要但不紧急的任务', weight_value: 66 },
      { name: '低优先级', description: '一般任务', weight_value: 33 },
    ];

    // 固定日期权重配置（星期一到星期日）
    const fixedDateWeights = [
      { name: '星期一', description: '每周一固定工作', weight_value: 99 },
      { name: '星期二', description: '每周二固定工作', weight_value: 99 },
      { name: '星期三', description: '每周三固定工作', weight_value: 99 },
      { name: '星期四', description: '每周四固定工作', weight_value: 99 },
      { name: '星期五', description: '每周五固定工作', weight_value: 99 },
      { name: '星期六', description: '每周六固定工作', weight_value: 99 },
      { name: '星期日', description: '每周日固定工作', weight_value: 99 },
    ];

    // 完成日期权重配置（当前日期 vs 结束日期）
    const completionDateWeights = [
      { name: '已逾期', description: '任务已逾期', weight_value: 99, days_from: -999, days_to: -1 },
      { name: '剩余0-1天', description: '今天或明天到期', weight_value: 90, days_from: 0, days_to: 1 },
      { name: '剩余2-3天', description: '即将到期', weight_value: 70, days_from: 2, days_to: 3 },
      { name: '剩余4-7天', description: '本周内到期', weight_value: 50, days_from: 4, days_to: 7 },
      { name: '剩余8-14天', description: '下周到期', weight_value: 30, days_from: 8, days_to: 14 },
      { name: '剩余>14天', description: '时间充裕', weight_value: 10, days_from: 15, days_to: 999 },
    ];

    // 任务周期权重配置（结束日期 vs 登记日期）
    const taskCycleWeights = [
      { name: '周期>30天', description: '长周期任务，需提前完成', weight_value: 99, days_from: 31, days_to: 999 },
      { name: '周期15-30天', description: '中等周期', weight_value: 70, days_from: 15, days_to: 30 },
      { name: '周期7-14天', description: '较短周期', weight_value: 50, days_from: 7, days_to: 14 },
      { name: '周期3-6天', description: '短周期', weight_value: 30, days_from: 3, days_to: 6 },
      { name: '周期0-2天', description: '极短周期', weight_value: 10, days_from: 0, days_to: 2 },
    ];

    // 延误权重配置（延误日期）
    const delayWeights = [
      { name: '延误>7天', description: '严重延误', weight_value: 99, days_from: 8, days_to: 999 },
      { name: '延误4-7天', description: '较严重延误', weight_value: 80, days_from: 4, days_to: 7 },
      { name: '延误1-3天', description: '轻微延误', weight_value: 60, days_from: 1, days_to: 3 },
      { name: '延误0天', description: '今天到期', weight_value: 40, days_from: 0, days_to: 0 },
    ];

    // 滞留日期权重配置（当前日期 vs 登记日期）
    const retentionDateWeights = [
      { name: '滞留>30天', description: '长期滞留，可能被遗忘', weight_value: 99, days_from: 31, days_to: 999 },
      { name: '滞留15-30天', description: '较长时间未处理', weight_value: 70, days_from: 15, days_to: 30 },
      { name: '滞留7-14天', description: '一周以上未处理', weight_value: 50, days_from: 7, days_to: 14 },
      { name: '滞留3-6天', description: '几天未处理', weight_value: 30, days_from: 3, days_to: 6 },
      { name: '滞留0-2天', description: '刚登记', weight_value: 10, days_from: 0, days_to: 2 },
    ];

    // 依赖紧急度权重配置（被依赖任务的剩余天数）
    const dependencyUrgencyWeights = [
      { name: '被依赖任务已逾期', description: '影响下游任务', weight_value: 99, days_from: -999, days_to: -1 },
      { name: '被依赖任务剩余0-1天', description: '即将影响下游', weight_value: 90, days_from: 0, days_to: 1 },
      { name: '被依赖任务剩余2-3天', description: '需要尽快完成', weight_value: 70, days_from: 2, days_to: 3 },
      { name: '被依赖任务剩余4-7天', description: '有一定时间', weight_value: 50, days_from: 4, days_to: 7 },
      { name: '被依赖任务剩余>7天', description: '时间充裕', weight_value: 30, days_from: 8, days_to: 999 },
    ];

    // 预估时间权重配置（分钟；hours_* 为数据库兼容字段名）
    const estimatedTimeWeights = [
      { name: '快速完成', description: '60分钟内，优先处理', weight_value: 99, hours_from: 0, hours_to: 60 },
      { name: '短期任务', description: '60-120分钟，尽快完成', weight_value: 70, hours_from: 60, hours_to: 120 },
      { name: '中等工作量', description: '120-240分钟，正常安排', weight_value: 50, hours_from: 120, hours_to: 240 },
      { name: '半天工作量', description: '240-480分钟，需要安排', weight_value: 30, hours_from: 240, hours_to: 480 },
      { name: '长期任务', description: '超过480分钟，可以后处理', weight_value: 10, hours_from: 480, hours_to: 59940 },
    ];

    // 插入数据
    const insertData = async (table: string, data: any[]) => {
      const { error } = await serviceClient
        .from(table)
        .insert(data.map(d => ({ ...d, created_by: user.id })));
      if (error) throw error;
    };

    await insertData('priority_weights', priorityWeights);
    await insertData('fixed_date_weights', fixedDateWeights);
    await insertData('completion_date_weights', completionDateWeights);
    await insertData('task_cycle_weights', taskCycleWeights);
    await insertData('delay_weights', delayWeights);
    await insertData('retention_date_weights', retentionDateWeights);
    await insertData('dependency_urgency_weights', dependencyUrgencyWeights);
    await insertData('estimated_time_weights', estimatedTimeWeights);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('初始化默认权重数据失败:', error);
    return NextResponse.json({ error: '初始化失败' }, { status: 500 });
  }
}
