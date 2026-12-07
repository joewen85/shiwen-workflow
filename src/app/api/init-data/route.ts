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

// 默认产品数据
const defaultProducts = [
  {
    name: '智能手表 Pro',
    brand: 'TechBrand',
    platform: '电商平台',
    category: '电子产品',
    price: 1299,
    status: 'active',
  },
  {
    name: '无线耳机 X1',
    brand: 'AudioTech',
    platform: '电商平台',
    category: '电子产品',
    price: 599,
    status: 'active',
  },
  {
    name: '运动手环 Lite',
    brand: 'FitGear',
    platform: '电商平台',
    category: '穿戴设备',
    price: 299,
    status: 'active',
  },
];

// 默认售前工单
const defaultPreSalesTickets = [
  {
    title: '产品咨询 - 智能手表功能',
    customer_name: '张先生',
    customer_contact: '138****1234',
    status: 'pending',
    priority: 'medium',
    description: '咨询智能手表的防水功能和续航时间',
  },
  {
    title: '批量采购询价',
    customer_name: '李女士',
    customer_contact: '139****5678',
    status: 'in_progress',
    priority: 'high',
    description: '公司采购 50 台智能手表，需要报价',
  },
  {
    title: '产品定制需求',
    customer_name: '王总',
    customer_contact: '137****9012',
    status: 'pending',
    priority: 'low',
    description: '希望定制企业 Logo 的智能手表',
  },
];

// 默认售后工单
const defaultAfterSalesTickets = [
  {
    title: '产品故障 - 无法开机',
    customer_name: '赵先生',
    customer_contact: '136****3456',
    status: 'pending',
    priority: 'high',
    description: '购买的智能手表无法开机，需要维修',
  },
  {
    title: '退换货申请',
    customer_name: '孙女士',
    customer_contact: '135****7890',
    status: 'in_progress',
    priority: 'medium',
    description: '产品颜色与描述不符，申请退货',
  },
  {
    title: '使用问题咨询',
    customer_name: '周先生',
    customer_contact: '134****2345',
    status: 'resolved',
    priority: 'low',
    description: '咨询如何连接手机 APP',
  },
  {
    title: '配件更换',
    customer_name: '吴女士',
    customer_contact: '133****6789',
    status: 'pending',
    priority: 'medium',
    description: '表带损坏，需要更换配件',
  },
];

export async function GET(request: NextRequest) {
  try {
    const supabase = getSupabaseClient();

    // 检查是否已有数据
    const { count: workflowCount } = await supabase
      .from('workflows')
      .select('*', { count: 'exact', head: true });

    const { count: productCount } = await supabase
      .from('products')
      .select('*', { count: 'exact', head: true });

    // 如果没有数据，插入默认数据
    if (workflowCount === 0 || workflowCount === null) {
      await supabase.from('workflows').insert(defaultWorkflows);
    }

    if (productCount === 0 || productCount === null) {
      await supabase.from('products').insert(defaultProducts);
    }

    return NextResponse.json({
      success: true,
      message: '数据初始化完成',
      data: {
        workflows: workflowCount,
        products: productCount,
      },
    });
  } catch (error) {
    console.error('数据初始化失败:', error);
    return NextResponse.json(
      { success: false, error: '数据初始化失败' },
      { status: 500 }
    );
  }
}
