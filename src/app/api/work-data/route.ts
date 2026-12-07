import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// GET - 获取所有工作基础资料
export async function GET(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const serviceClient = getSupabaseClient();

    // 获取品牌列表
    const { data: brands } = await serviceClient
      .from('brands')
      .select('*')
      .order('created_at', { ascending: true });

    // 获取平台列表
    const { data: platforms } = await serviceClient
      .from('platforms')
      .select('*')
      .order('created_at', { ascending: true });

    // 获取部门列表
    const { data: departments } = await serviceClient
      .from('departments')
      .select('*')
      .order('created_at', { ascending: true });

    // 获取项目列表
    const { data: projects } = await serviceClient
      .from('projects')
      .select('*')
      .order('created_at', { ascending: true });

    // 获取技能列表
    const { data: skills } = await serviceClient
      .from('skills')
      .select('*')
      .order('created_at', { ascending: true });

    // 获取优先级权重配置列表
    const { data: priorityWeights } = await serviceClient
      .from('priority_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取固定日期权重配置列表
    const { data: fixedDateWeights } = await serviceClient
      .from('fixed_date_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取先后关联权重配置列表
    const { data: sequenceWeights } = await serviceClient
      .from('sequence_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取登记日期权重配置列表
    const { data: registrationDateWeights } = await serviceClient
      .from('registration_date_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取完成日期权重配置列表
    const { data: completionDateWeights } = await serviceClient
      .from('completion_date_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取任务周期权重配置列表
    const { data: taskCycleWeights } = await serviceClient
      .from('task_cycle_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取延误权重配置列表
    const { data: delayWeights } = await serviceClient
      .from('delay_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取滞留日期权重配置列表
    const { data: retentionDateWeights } = await serviceClient
      .from('retention_date_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取被依赖任务紧急程度权重配置列表
    const { data: dependencyUrgencyWeights } = await serviceClient
      .from('dependency_urgency_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取预估时间权重配置列表
    const { data: estimatedTimeWeights } = await serviceClient
      .from('estimated_time_weights')
      .select('*')
      .order('weight_value', { ascending: false });

    // 获取用户列表（用于委派人/执行人）
    const { data: profiles } = await serviceClient
      .from('profiles')
      .select('id, username, display_name, is_active')
      .eq('is_active', true)
      .order('username');

    return NextResponse.json({
      brands: brands || [],
      platforms: platforms || [],
      departments: departments || [],
      projects: projects || [],
      skills: skills || [],
      priorityWeights: priorityWeights || [],
      fixedDateWeights: fixedDateWeights || [],
      sequenceWeights: sequenceWeights || [],
      registrationDateWeights: registrationDateWeights || [],
      completionDateWeights: completionDateWeights || [],
      taskCycleWeights: taskCycleWeights || [],
      delayWeights: delayWeights || [],
      retentionDateWeights: retentionDateWeights || [],
      dependencyUrgencyWeights: dependencyUrgencyWeights || [],
      estimatedTimeWeights: estimatedTimeWeights || [],
      users: profiles || [],
    });
  } catch (error) {
    console.error('获取工作基础资料失败:', error);
    return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
  }
}

// POST - 创建工作基础资料
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const body = await request.json();
    const { type, name, description, fixed_date, priority_weight, fixed_date_weight, sequence_weight } = body;

    if (!type || !name) {
      return NextResponse.json({ error: '类型和名称不能为空' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();
    let result;

    switch (type) {
      case 'brand':
        const { data: brandData, error: brandError } = await serviceClient
          .from('brands')
          .insert({ name, description: description || null, priority_weight: priority_weight ?? null, created_by: user.id })
          .select()
          .single();
        if (brandError) throw brandError;
        result = brandData;
        break;
      case 'platform':
        const { data: platformData, error: platformError } = await serviceClient
          .from('platforms')
          .insert({ name, description: description || null, priority_weight: priority_weight ?? null, created_by: user.id })
          .select()
          .single();
        if (platformError) throw platformError;
        result = platformData;
        break;
      case 'department':
        const { data: deptData, error: deptError } = await serviceClient
          .from('departments')
          .insert({ name, description: description || null, priority_weight: priority_weight ?? null, created_by: user.id })
          .select()
          .single();
        if (deptError) throw deptError;
        result = deptData;
        break;
      case 'project':
        const { data: projectData, error: projectError } = await serviceClient
          .from('projects')
          .insert({ name, description: description || null, fixed_date: fixed_date || null, priority_weight: priority_weight ?? null, created_by: user.id })
          .select()
          .single();
        if (projectError) throw projectError;
        result = projectData;
        break;
      case 'skill':
        const { data: skillData, error: skillError } = await serviceClient
          .from('skills')
          .insert({ name, description: description || null, priority_weight: priority_weight ?? null, created_by: user.id })
          .select()
          .single();
        if (skillError) throw skillError;
        result = skillData;
        break;
      case 'priority_weight':
        const { data: priorityWeightData, error: priorityWeightError } = await serviceClient
          .from('priority_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, created_by: user.id })
          .select()
          .single();
        if (priorityWeightError) throw priorityWeightError;
        result = priorityWeightData;
        break;
      case 'fixed_date_weight':
        const { data: fixedDateWeightData, error: fixedDateWeightError } = await serviceClient
          .from('fixed_date_weights')
          .insert({ name, description: description || null, weight_value: fixed_date_weight ?? 0, created_by: user.id })
          .select()
          .single();
        if (fixedDateWeightError) throw fixedDateWeightError;
        result = fixedDateWeightData;
        break;
      case 'sequence_weight':
        const { data: sequenceWeightData, error: sequenceWeightError } = await serviceClient
          .from('sequence_weights')
          .insert({ name, description: description || null, weight_value: sequence_weight ?? 0, created_by: user.id })
          .select()
          .single();
        if (sequenceWeightError) throw sequenceWeightError;
        result = sequenceWeightData;
        break;
      case 'registration_date_weight':
        const { data: registrationDateWeightData, error: registrationDateWeightError } = await serviceClient
          .from('registration_date_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, created_by: user.id })
          .select()
          .single();
        if (registrationDateWeightError) throw registrationDateWeightError;
        result = registrationDateWeightData;
        break;
      case 'completion_date_weight':
        const { data: completionDateWeightData, error: completionDateWeightError } = await serviceClient
          .from('completion_date_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, created_by: user.id })
          .select()
          .single();
        if (completionDateWeightError) throw completionDateWeightError;
        result = completionDateWeightData;
        break;
      case 'task_cycle_weight':
        const { data: taskCycleWeightData, error: taskCycleWeightError } = await serviceClient
          .from('task_cycle_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, created_by: user.id })
          .select()
          .single();
        if (taskCycleWeightError) throw taskCycleWeightError;
        result = taskCycleWeightData;
        break;
      case 'delay_weight':
        const { data: delayWeightData, error: delayWeightError } = await serviceClient
          .from('delay_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, created_by: user.id })
          .select()
          .single();
        if (delayWeightError) throw delayWeightError;
        result = delayWeightData;
        break;
      case 'retention_date_weight':
        const { data: retentionDateWeightData, error: retentionDateWeightError } = await serviceClient
          .from('retention_date_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, created_by: user.id })
          .select()
          .single();
        if (retentionDateWeightError) throw retentionDateWeightError;
        result = retentionDateWeightData;
        break;
      case 'dependency_urgency_weight':
        const { data: dependencyUrgencyWeightData, error: dependencyUrgencyWeightError } = await serviceClient
          .from('dependency_urgency_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, days_from: body.days_from || null, days_to: body.days_to || null, created_by: user.id })
          .select()
          .single();
        if (dependencyUrgencyWeightError) throw dependencyUrgencyWeightError;
        result = dependencyUrgencyWeightData;
        break;
      case 'estimated_time_weight':
        const { data: estimatedTimeWeightData, error: estimatedTimeWeightError } = await serviceClient
          .from('estimated_time_weights')
          .insert({ name, description: description || null, weight_value: priority_weight ?? 0, hours_from: body.hours_from ?? null, hours_to: body.hours_to ?? null, created_by: user.id })
          .select()
          .single();
        if (estimatedTimeWeightError) throw estimatedTimeWeightError;
        result = estimatedTimeWeightData;
        break;
      default:
        return NextResponse.json({ error: '无效的类型' }, { status: 400 });
    }

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error('创建工作基础资料失败:', error);
    return NextResponse.json({ error: '创建失败' }, { status: 500 });
  }
}

// PUT - 更新工作基础资料
export async function PUT(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const body = await request.json();
    const { type, id, name, description, fixed_date, priority_weight, fixed_date_weight, sequence_weight } = body;

    if (!type || !id || !name) {
      return NextResponse.json({ error: '类型、ID 和名称不能为空' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();
    let result;

    switch (type) {
      case 'brand':
        const { data: brandData, error: brandError } = await serviceClient
          .from('brands')
          .update({ name, description: description || null, priority_weight: priority_weight ?? null, fixed_date_weight: fixed_date_weight ?? null, sequence_weight: sequence_weight ?? null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (brandError) throw brandError;
        result = brandData;
        break;
      case 'platform':
        const { data: platformData, error: platformError } = await serviceClient
          .from('platforms')
          .update({ name, description: description || null, priority_weight: priority_weight ?? null, fixed_date_weight: fixed_date_weight ?? null, sequence_weight: sequence_weight ?? null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (platformError) throw platformError;
        result = platformData;
        break;
      case 'department':
        const { data: deptData, error: deptError } = await serviceClient
          .from('departments')
          .update({ name, description: description || null, priority_weight: priority_weight ?? null, fixed_date_weight: fixed_date_weight ?? null, sequence_weight: sequence_weight ?? null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (deptError) throw deptError;
        result = deptData;
        break;
      case 'project':
        const { data: projectData, error: projectError } = await serviceClient
          .from('projects')
          .update({ name, description: description || null, fixed_date: fixed_date || null, priority_weight: priority_weight ?? null, fixed_date_weight: fixed_date_weight ?? null, sequence_weight: sequence_weight ?? null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (projectError) throw projectError;
        result = projectData;
        break;
      case 'skill':
        const { data: skillData, error: skillError } = await serviceClient
          .from('skills')
          .update({ name, description: description || null, priority_weight: priority_weight ?? null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (skillError) throw skillError;
        result = skillData;
        break;
      case 'priority_weight':
        const { data: priorityWeightData, error: priorityWeightError } = await serviceClient
          .from('priority_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (priorityWeightError) throw priorityWeightError;
        result = priorityWeightData;
        break;
      case 'fixed_date_weight':
        const { data: fixedDateWeightData, error: fixedDateWeightError } = await serviceClient
          .from('fixed_date_weights')
          .update({ name, description: description || null, weight_value: fixed_date_weight ?? 0, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (fixedDateWeightError) throw fixedDateWeightError;
        result = fixedDateWeightData;
        break;
      case 'sequence_weight':
        const { data: sequenceWeightData, error: sequenceWeightError } = await serviceClient
          .from('sequence_weights')
          .update({ name, description: description || null, weight_value: sequence_weight ?? 0, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (sequenceWeightError) throw sequenceWeightError;
        result = sequenceWeightData;
        break;
      case 'registration_date_weight':
        const { data: registrationDateWeightData, error: registrationDateWeightError } = await serviceClient
          .from('registration_date_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (registrationDateWeightError) throw registrationDateWeightError;
        result = registrationDateWeightData;
        break;
      case 'completion_date_weight':
        const { data: completionDateWeightData, error: completionDateWeightError } = await serviceClient
          .from('completion_date_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (completionDateWeightError) throw completionDateWeightError;
        result = completionDateWeightData;
        break;
      case 'task_cycle_weight':
        const { data: taskCycleWeightData, error: taskCycleWeightError } = await serviceClient
          .from('task_cycle_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (taskCycleWeightError) throw taskCycleWeightError;
        result = taskCycleWeightData;
        break;
      case 'delay_weight':
        const { data: delayWeightData, error: delayWeightError } = await serviceClient
          .from('delay_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (delayWeightError) throw delayWeightError;
        result = delayWeightData;
        break;
      case 'retention_date_weight':
        const { data: retentionDateWeightData, error: retentionDateWeightError } = await serviceClient
          .from('retention_date_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, condition: body.condition || null, days_from: body.days_from || null, days_to: body.days_to || null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (retentionDateWeightError) throw retentionDateWeightError;
        result = retentionDateWeightData;
        break;
      case 'dependency_urgency_weight':
        const { data: dependencyUrgencyWeightData, error: dependencyUrgencyWeightError } = await serviceClient
          .from('dependency_urgency_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, days_from: body.days_from || null, days_to: body.days_to || null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (dependencyUrgencyWeightError) throw dependencyUrgencyWeightError;
        result = dependencyUrgencyWeightData;
        break;
      case 'estimated_time_weight':
        const { data: estimatedTimeWeightData, error: estimatedTimeWeightError } = await serviceClient
          .from('estimated_time_weights')
          .update({ name, description: description || null, weight_value: priority_weight ?? 0, hours_from: body.hours_from ?? null, hours_to: body.hours_to ?? null, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select()
          .single();
        if (estimatedTimeWeightError) throw estimatedTimeWeightError;
        result = estimatedTimeWeightData;
        break;
      default:
        return NextResponse.json({ error: '无效的类型' }, { status: 400 });
    }

    if (!result) {
      return NextResponse.json({ error: '未找到记录' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error('更新工作基础资料失败:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}

// DELETE - 删除工作基础资料
export async function DELETE(request: NextRequest) {
  try {
    const token = request.headers.get('x-session');
    if (!token) return NextResponse.json({ error: '请先登录' }, { status: 401 });

    const client = getSupabaseClient(token);
    const { data: { user }, error: authError } = await client.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const id = searchParams.get('id');

    if (!type || !id) {
      return NextResponse.json({ error: '类型和 ID 不能为空' }, { status: 400 });
    }

    const serviceClient = getSupabaseClient();

    switch (type) {
      case 'brand':
        const { error: brandError } = await serviceClient.from('brands').delete().eq('id', id);
        if (brandError) throw brandError;
        break;
      case 'platform':
        const { error: platformError } = await serviceClient.from('platforms').delete().eq('id', id);
        if (platformError) throw platformError;
        break;
      case 'department':
        const { error: deptError } = await serviceClient.from('departments').delete().eq('id', id);
        if (deptError) throw deptError;
        break;
      case 'project':
        const { error: projectError } = await serviceClient.from('projects').delete().eq('id', id);
        if (projectError) throw projectError;
        break;
      case 'skill':
        const { error: skillError } = await serviceClient.from('skills').delete().eq('id', id);
        if (skillError) throw skillError;
        break;
      case 'priority_weight':
        const { error: priorityWeightError } = await serviceClient.from('priority_weights').delete().eq('id', id);
        if (priorityWeightError) throw priorityWeightError;
        break;
      case 'fixed_date_weight':
        const { error: fixedDateWeightError } = await serviceClient.from('fixed_date_weights').delete().eq('id', id);
        if (fixedDateWeightError) throw fixedDateWeightError;
        break;
      case 'sequence_weight':
        const { error: sequenceWeightError } = await serviceClient.from('sequence_weights').delete().eq('id', id);
        if (sequenceWeightError) throw sequenceWeightError;
        break;
      case 'registration_date_weight':
        const { error: registrationDateWeightError } = await serviceClient.from('registration_date_weights').delete().eq('id', id);
        if (registrationDateWeightError) throw registrationDateWeightError;
        break;
      case 'dependency_urgency_weight':
        const { error: dependencyUrgencyWeightError } = await serviceClient.from('dependency_urgency_weights').delete().eq('id', id);
        if (dependencyUrgencyWeightError) throw dependencyUrgencyWeightError;
        break;
      case 'estimated_time_weight':
        const { error: estimatedTimeWeightError } = await serviceClient.from('estimated_time_weights').delete().eq('id', id);
        if (estimatedTimeWeightError) throw estimatedTimeWeightError;
        break;
      default:
        return NextResponse.json({ error: '无效的类型' }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除工作基础资料失败:', error);
    return NextResponse.json({ error: '删除失败' }, { status: 500 });
  }
}
