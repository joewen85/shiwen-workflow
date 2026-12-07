import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 默认工作流数据
const defaultWorkflows = [
  {
    name: '完成用户管理模块',
    description: '实现用户增删改查功能',
    status: 'completed',
    project: '企业工作流平台',
    brand: '',
    platform: '',
    department: '技术部',
    assigner_id: null,
    executor_id: null,
    collaborators: [],
    start_date: '2024-01-01',
    end_date: '2024-01-15',
    estimated_time: 2400,
    progress: 100,
    priority: 'high',
    skill_id: null,
    fixed_date_weight_id: null,
    registration_date_weight_id: null,
    notes: '',
  },
  {
    name: '设计巡店流程',
    description: '设计巡店工作流节点和表单',
    status: 'active',
    project: '企业工作流平台',
    brand: '',
    platform: '',
    department: '技术部',
    assigner_id: null,
    executor_id: null,
    collaborators: [],
    start_date: '2024-01-10',
    end_date: '2024-01-25',
    estimated_time: 1800,
    progress: 60,
    priority: 'medium',
    skill_id: null,
    fixed_date_weight_id: null,
    registration_date_weight_id: null,
    notes: '',
  },
  {
    name: '编写操作手册',
    description: '编写系统使用文档和培训资料',
    status: 'draft',
    project: '企业工作流平台',
    brand: '',
    platform: '',
    department: '技术部',
    assigner_id: null,
    executor_id: null,
    collaborators: [],
    start_date: '2024-01-15',
    end_date: '2024-01-30',
    estimated_time: 1200,
    progress: 20,
    priority: 'low',
    skill_id: null,
    fixed_date_weight_id: null,
    registration_date_weight_id: null,
    notes: '',
  },
];

// 默认固定工作数据
const defaultFixedWorks = [
  { project: '企业工作流平台', brand: 'TechBrand', platform: '天猫', task_name: '产品上架', work_content: '检查产品信息并上架', frequency: '每周', day: '星期一', reminder_date: '2024-01-15', status: '正常', assigner: '管理员', executor: '张三', notes: '' },
  { project: '电商运营', brand: 'AudioTech', platform: '京东', task_name: '库存盘点', work_content: '核对库存数量', frequency: '每周', day: '星期一', reminder_date: '2024-01-15', status: '正常', assigner: '管理员', executor: '李四', notes: '' },
  { project: '客户服务', brand: 'FitGear', platform: '拼多多', task_name: '客户回访', work_content: '回访近期购买客户', frequency: '每周', day: '星期二', reminder_date: '2024-01-16', status: '正常', assigner: '管理员', executor: '王五', notes: '' },
  { project: '产品设计', brand: 'TechBrand', platform: '天猫', task_name: '主图设计', work_content: '设计产品主图和详情页', frequency: '每周', day: '星期二', reminder_date: '2024-01-16', status: '进行中', assigner: '管理员', executor: '赵六', notes: '' },
  { project: '电商运营', brand: 'AudioTech', platform: '京东', task_name: '竞品分析', work_content: '分析竞争对手产品和价格', frequency: '每周', day: '星期三', reminder_date: '2024-01-17', status: '正常', assigner: '管理员', executor: '孙七', notes: '' },
  { project: '市场营销', brand: 'FitGear', platform: '拼多多', task_name: '活动策划', work_content: '策划促销活动方案', frequency: '每周', day: '星期三', reminder_date: '2024-01-17', status: '正常', assigner: '管理员', executor: '周八', notes: '' },
  { project: '客户服务', brand: 'TechBrand', platform: '天猫', task_name: '投诉处理', work_content: '处理客户投诉和售后问题', frequency: '每周', day: '星期四', reminder_date: '2024-01-18', status: '正常', assigner: '管理员', executor: '吴九', notes: '' },
  { project: '产品设计', brand: 'AudioTech', platform: '京东', task_name: '包装更新', work_content: '更新产品包装设计', frequency: '每周', day: '星期四', reminder_date: '2024-01-18', status: '进行中', assigner: '管理员', executor: '郑十', notes: '' },
  { project: '电商运营', brand: 'FitGear', platform: '拼多多', task_name: '数据报表', work_content: '整理销售数据和运营报表', frequency: '每周', day: '星期五', reminder_date: '2024-01-19', status: '正常', assigner: '管理员', executor: '张三', notes: '' },
  { project: '市场营销', brand: 'TechBrand', platform: '天猫', task_name: '推广投放', work_content: '管理广告投放和推广计划', frequency: '每周', day: '星期五', reminder_date: '2024-01-19', status: '正常', assigner: '管理员', executor: '李四', notes: '' },
  { project: '客户服务', brand: 'AudioTech', platform: '京东', task_name: '满意度调查', work_content: '进行客户满意度问卷调查', frequency: '每月', day: '星期一', reminder_date: '2024-01-22', status: '正常', assigner: '管理员', executor: '王五', notes: '' },
  { project: '产品设计', brand: 'FitGear', platform: '拼多多', task_name: '新品开发', work_content: '开发新产品线和样品制作', frequency: '每月', day: '星期三', reminder_date: '2024-01-24', status: '进行中', assigner: '管理员', executor: '赵六', notes: '' },
];

// 默认会议登记数据
const defaultMeetingRegisters = [
  { project: '企业工作流平台', brand: 'TechBrand', platform: '天猫', task_name: '周会', work_content: '团队周会讨论项目进度', frequency: '每周', day: '星期一', reminder_date: '2024-01-15', status: '正常', assigner: '管理员', executor: '全员', notes: '' },
  { project: '电商运营', brand: 'AudioTech', platform: '京东', task_name: '产品评审会', work_content: '评审新产品上架方案', frequency: '每月', day: '星期三', reminder_date: '2024-01-17', status: '正常', assigner: '管理员', executor: '产品团队', notes: '' },
];

// 默认产品数据
const defaultProducts = [
  { name: '智能手表 Pro', brand: 'TechBrand', platform: '电商平台', category: '电子产品', price: 1299, status: 'active' },
  { name: '无线耳机 X1', brand: 'AudioTech', platform: '电商平台', category: '电子产品', price: 599, status: 'active' },
  { name: '运动手环 Lite', brand: 'FitGear', platform: '电商平台', category: '穿戴设备', price: 299, status: 'active' },
];

export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: '认证失败' }, { status: 401 });
    }

    const serviceClient = getSupabaseClient();

    // 检查并初始化工作流数据
    const { count: workflowCount } = await serviceClient
      .from('workflows')
      .select('*', { count: 'exact', head: true });

    if (workflowCount === 0 || workflowCount === null) {
      await serviceClient.from('workflows').insert(defaultWorkflows);
    }

    // 检查并初始化固定工作数据
    const { count: fixedWorkCount } = await serviceClient
      .from('fixed_works')
      .select('*', { count: 'exact', head: true });

    if (fixedWorkCount === 0 || fixedWorkCount === null) {
      await serviceClient.from('fixed_works').insert(defaultFixedWorks);
    }

    // 检查并初始化会议登记数据
    const { count: meetingCount } = await serviceClient
      .from('meeting_registers')
      .select('*', { count: 'exact', head: true });

    if (meetingCount === 0 || meetingCount === null) {
      await serviceClient.from('meeting_registers').insert(defaultMeetingRegisters);
    }

    // 检查并初始化产品数据
    const { count: productCount } = await serviceClient
      .from('products')
      .select('*', { count: 'exact', head: true });

    if (productCount === 0 || productCount === null) {
      await serviceClient.from('products').insert(defaultProducts);
    }

    return NextResponse.json({
      success: true,
      message: '默认数据初始化完成',
      data: {
        workflows: workflowCount || defaultWorkflows.length,
        fixedWorks: fixedWorkCount || defaultFixedWorks.length,
        meetings: meetingCount || defaultMeetingRegisters.length,
        products: productCount || defaultProducts.length,
      },
    });
  } catch (error) {
    console.error('初始化默认数据失败:', error);
    return NextResponse.json({ error: '初始化失败' }, { status: 500 });
  }
}
