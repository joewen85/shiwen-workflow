import { NextRequest, NextResponse } from 'next/server';
import { getAccountPermissions } from '@/storage/database/account-access';
import { isResearchIdeasRequest, researchIdeasCategory } from '@/lib/product-development';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import * as XLSX from 'xlsx';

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
    const researchIdeas = isResearchIdeasRequest(request.nextUrl.searchParams);
    if (researchIdeas && !(await getAccountPermissions(serviceClient, user.id)).has('workflow:access')) {
      return NextResponse.json({ error: '当前账号无权访问研发思路' }, { status: 403 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return NextResponse.json({ error: '请选择文件' }, { status: 400 });
    }

    // 读取文件
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const jsonData = XLSX.utils.sheet_to_json(firstSheet);

    // 解析并导入数据
    let importedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < jsonData.length; i++) {
      const row = jsonData[i] as any;
      
      try {
        // 映射 Excel 列到数据库字段
        const taskData = {
          ...(researchIdeas ? { category: researchIdeasCategory } : {}),
          name: row['任务名称'] || row['name'] || row['工作内容'] || `导入任务${i + 1}`,
          description: row['描述'] || row['description'] || row['备注'] || null,
          project: row['项目'] || row['project'] || row['项目名称'] || '其他',
          brand: row['品牌'] || row['brand'] || '',
          platform: row['平台'] || row['platform'] || '',
          department: row['部门'] || row['department'] || '',
          status: mapStatus(row['状态'] || row['status'] || '草稿'),
          priority: mapPriority(row['优先级'] || row['priority'] || '中'),
          progress: parseInt(row['进度'] || row['progress'] || '0') || 0,
          start_date: row['开始日期'] || row['start_date'] || row['登记日期'] || null,
          end_date: row['结束日期'] || row['end_date'] || null,
          estimated_time: row['预估时间'] || row['estimated_time'] || null,
          assigner_id: user.id,
          executor_ids: [user.id],
        };

        const { executor_ids, ...baseTask } = taskData;
        let { error } = await serviceClient.from('workflows').insert({ ...baseTask, executor_ids });
        if (researchIdeas && error && /executor_ids/i.test(error.message) && /column|schema cache|不存在|字段/i.test(error.message)) {
          ({ error } = await serviceClient.from('workflows').insert({ ...baseTask, executor_id: user.id }));
        }

        if (error) {
          errors.push(`第${i + 1}行：${error.message}`);
        } else {
          importedCount++;
        }
      } catch (err) {
        errors.push(`第${i + 1}行：${err instanceof Error ? err.message : '未知错误'}`);
      }
    }

    const message = `成功导入${importedCount}条任务${errors.length > 0 ? `，${errors.length}条失败` : ''}`;
    
    return NextResponse.json({ 
      success: true, 
      message,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('导入任务失败:', error);
    return NextResponse.json({ 
      error: error instanceof Error ? error.message : '导入失败' 
    }, { status: 500 });
  }
}

// 映射状态
function mapStatus(status: string): string {
  const statusMap: Record<string, string> = {
    '草稿': 'draft',
    '进行中': 'active',
    '已暂停': 'paused',
    '已完成': 'completed',
    '已归档': 'archived',
    'draft': 'draft',
    'active': 'active',
    'paused': 'paused',
    'completed': 'completed',
    'archived': 'archived',
  };
  return statusMap[status] || 'draft';
}

// 映射优先级
function mapPriority(priority: string): string {
  const priorityMap: Record<string, string> = {
    '高': 'high',
    '中': 'medium',
    '低': 'low',
    'high': 'high',
    'medium': 'medium',
    'low': 'low',
  };
  return priorityMap[priority] || 'medium';
}
