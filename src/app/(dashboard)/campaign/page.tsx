'use client';

import { EstimatedDurationInput } from '@/components/estimated-duration-input';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { PersonBadge } from '@/components/ui/person-badge';
import { TaxonomyBadge } from '@/components/ui/taxonomy-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Plus, Search, Calendar, Users, Edit, Trash2, Eye, Download, Upload } from 'lucide-react';

interface UserProfile {
  id: string;
  username: string;
  display_name: string;
}

interface Collaborator {
  id: string;
  name: string;
}

interface Workflow {
  id: string;
  name: string;
  description: string;
  status: string;
  project: string;
  brand: string;
  platform: string;
  department: string;
  assigner_id: string;
  executor_id: string;
  collaborators: Collaborator[];
  start_date: string;
  end_date: string;
  estimated_time: number | null;
  progress: number;
  priority: string;
  skill_id: string;
  fixed_date_weight_id: string;
  registration_date_weight_id: string;
  notes: string;
  assigner: UserProfile | null;
  executor: UserProfile | null;
  created_at: string;
  updated_at: string;
}

interface AllUsers {
  id: string;
  username: string;
  display_name: string;
}

const priorityConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  high: { label: '高', color: 'text-red-400', bgColor: 'bg-red-900/30' },
  medium: { label: '中', color: 'text-orange-400', bgColor: 'bg-orange-900/30' },
  low: { label: '低', color: 'text-blue-400', bgColor: 'bg-blue-900/30' },
};

const statusConfig: Record<string, { label: string; color: string }> = {
  draft: { label: '草稿', color: 'bg-gray-500' },
  active: { label: '进行中', color: 'bg-green-500' },
  paused: { label: '已暂停', color: 'bg-yellow-500' },
  completed: { label: '已完成', color: 'bg-blue-500' },
  archived: { label: '已归档', color: 'bg-gray-400' },
};

interface WorkDataItem {
  id: string;
  name: string;
  description: string | null;
  priority_weight?: number | null;
  weight_value?: number | null;
}

export default function CampaignPage() {
  const router = useRouter();
  const { profile, session } = useAuth();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [allUsers, setAllUsers] = useState<AllUsers[]>([]);
  const [brands, setBrands] = useState<WorkDataItem[]>([]);
  const [platforms, setPlatforms] = useState<WorkDataItem[]>([]);
  const [departments, setDepartments] = useState<WorkDataItem[]>([]);
  const [projects, setProjects] = useState<WorkDataItem[]>([]);
  const [skills, setSkills] = useState<WorkDataItem[]>([]);
  const [fixedDateWeights, setFixedDateWeights] = useState<WorkDataItem[]>([]);
  const [registrationDateWeights, setRegistrationDateWeights] = useState<WorkDataItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [executorFilter, setExecutorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchExecutorId, setBatchExecutorId] = useState('');
  const [batchBusy, setBatchBusy] = useState(false);

  // 创建表单
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    project: '',
    brand: '',
    platform: '',
    department: '',
    assigner_id: '',
    executor_id: '',
    collaborators: [] as Collaborator[],
    start_date: new Date().toISOString().split('T')[0],
    end_date: '',
    estimated_time: null as number | null,
    progress: 0,
    status: 'draft' as 'draft' | 'active' | 'paused' | 'completed' | 'archived',
    priority: 'low',
    skill_id: '',
    fixed_date_weight_id: '',
    registration_date_weight_id: '',
    notes: '',
  });

  const fetchWorkflows = useCallback(async () => {
    try {
      if (!session?.access_token) return;

      const params = new URLSearchParams();
      params.set('pageSize', '500');
      if (search) params.set('search', search);
      if (projectFilter && projectFilter !== 'all') params.set('project', projectFilter);
      if (executorFilter && executorFilter !== 'all') params.set('executor_id', executorFilter);
      if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter);
      if (priorityFilter && priorityFilter !== 'all') params.set('priority', priorityFilter);

      const res = await fetch(`/api/workflows?${params.toString()}`, {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const data = await res.json();
        const fetchedWorkflows = data.workflows || [];
        setWorkflows(fetchedWorkflows);
        setSelectedIds((current) => current.filter((id) => fetchedWorkflows.some((workflow: Workflow) => workflow.id === id)));
        
      }
    } catch (error) {
      console.error('获取任务列表失败:', error);
    } finally {
      setLoading(false);
    }
  }, [search, projectFilter, executorFilter, statusFilter, priorityFilter, session]);

  const fetchUsers = useCallback(async () => {
    try {
      if (!session?.access_token) return;

      const res = await fetch('/api/users?pageSize=100', {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const data = await res.json();
        setAllUsers(data.users || []);
      }
    } catch (error) {
      console.error('获取用户列表失败:', error);
    }
  }, [session]);

  const fetchWorkData = useCallback(async () => {
    try {
      if (!session?.access_token) return;

      const res = await fetch('/api/work-data', {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const data = await res.json();
        setBrands(data.brands || []);
        setPlatforms(data.platforms || []);
        setDepartments(data.departments || []);
        setProjects(data.projects || []);
        setSkills(data.skills || []);
        setFixedDateWeights(data.fixedDateWeights || []);
        setRegistrationDateWeights(data.registrationDateWeights || []);
      }
    } catch (error) {
      console.error('获取工作基础资料失败:', error);
    }
  }, [session]);

  useEffect(() => {
    fetchWorkflows();
    fetchUsers();
    fetchWorkData();
  }, [fetchWorkflows, fetchUsers, fetchWorkData]);

  const handleCreate = async () => {
    if (creating) return;
    if (!formData.name.trim()) {
      alert('请输入任务名称');
      return;
    }
    if (formData.estimated_time != null && (!Number.isFinite(formData.estimated_time) || formData.estimated_time <= 0)) {
      alert('请输入大于 0 的分钟数，或选择时长不确定');
      return;
    }
    try {
      if (!session?.access_token) {
        alert('请先登录');
        return;
      }

      // 根据进度自动设置状态
      let status = formData.status;
      if (formData.progress === 0) {
        status = 'draft'; // 未进行
      } else if (formData.progress === 100) {
        status = 'completed'; // 已完成
      }

      setCreating(true);
      const res = await fetch('/api/workflows', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          ...formData,
          status, // 使用根据进度计算的状态
          assigner_id: formData.assigner_id || profile?.id,
          executor_id: formData.executor_id || profile?.id,
          start_date: formData.start_date ? new Date(formData.start_date).toISOString() : null,
          end_date: formData.end_date ? new Date(formData.end_date).toISOString() : null,
          skill_id: formData.skill_id || null,
          fixed_date_weight_id: formData.fixed_date_weight_id || null,
          registration_date_weight_id: formData.registration_date_weight_id || null,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const created = data.workflow as Workflow;
        const assigner = allUsers.find(user => user.id === created.assigner_id) || null;
        const executor = allUsers.find(user => user.id === created.executor_id) || null;
        setWorkflows(current => [{ ...created, assigner, executor }, ...current]);
        setShowCreateDialog(false);
        resetForm();
      } else {
        const error = await res.json();
        alert('创建失败: ' + (error.error || '未知错误'));
      }
    } catch (error) {
      console.error('创建任务失败:', error);
      alert('创建任务失败');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedWorkflow) return;
    try {
      if (!session?.access_token) return;

      const res = await fetch(`/api/workflows/${selectedWorkflow.id}`, {
        method: 'DELETE',
        headers: { 'x-session': session.access_token },
      });

      if (res.ok) {
        setShowDeleteDialog(false);
        setSelectedWorkflow(null);
        fetchWorkflows();
      }
    } catch (error) {
      console.error('删除任务失败:', error);
    }
  };

  const runBatch = async (
    items: Workflow[],
    worker: (workflow: Workflow) => Promise<Response>,
  ) => {
    let success = 0;
    const failed: string[] = [];
    for (let index = 0; index < items.length; index += 10) {
      const group = items.slice(index, index + 10);
      const results = await Promise.all(group.map(async (workflow) => {
        try {
          const response = await worker(workflow);
          return { workflow, ok: response.ok };
        } catch {
          return { workflow, ok: false };
        }
      }));
      results.forEach(({ workflow, ok }) => {
        if (ok) success += 1;
        else failed.push(workflow.name || workflow.id);
      });
    }
    return { success, failed };
  };

  const selectedWorkflows = workflows.filter((workflow) => selectedIds.includes(workflow.id));
  const allVisibleSelected = workflows.length > 0 && workflows.every((workflow) => selectedIds.includes(workflow.id));

  const toggleSelectAll = () => {
    setSelectedIds(allVisibleSelected ? [] : workflows.map((workflow) => workflow.id));
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id]);
  };

  const handleBatchExecutor = async () => {
    const token = session?.access_token;
    if (!token || !batchExecutorId || selectedWorkflows.length === 0) {
      alert('请先选择任务和执行人');
      return;
    }
    const user = allUsers.find((item) => item.id === batchExecutorId);
    if (!confirm(`确定将选中的 ${selectedWorkflows.length} 条任务执行人修改为“${user?.display_name || user?.username || '所选人员'}”吗？`)) return;
    setBatchBusy(true);
    const result = await runBatch(selectedWorkflows, (workflow) => fetch(`/api/workflows/${workflow.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-session': token },
      body: JSON.stringify({ executor_id: batchExecutorId, executor_ids: [batchExecutorId] }),
    }));
    setBatchBusy(false);
    setSelectedIds([]);
    await fetchWorkflows();
    alert(`执行人修改完成：成功 ${result.success} 条${result.failed.length ? `，失败 ${result.failed.length} 条` : ''}`);
  };

  const handleBatchComplete = async () => {
    const token = session?.access_token;
    if (!token || selectedWorkflows.length === 0) {
      alert('请先选择任务');
      return;
    }
    if (!confirm(`确定将选中的 ${selectedWorkflows.length} 条任务全部标记为已完成吗？`)) return;
    setBatchBusy(true);
    const result = await runBatch(selectedWorkflows, (workflow) => fetch(`/api/workflows/${workflow.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-session': token },
      body: JSON.stringify({ status: 'completed', progress: 100 }),
    }));
    setBatchBusy(false);
    setSelectedIds([]);
    await fetchWorkflows();
    alert(`批量完成：成功 ${result.success} 条${result.failed.length ? `，失败 ${result.failed.length} 条` : ''}`);
  };

  const handleBatchDelete = async () => {
    const token = session?.access_token;
    if (!token || selectedWorkflows.length === 0) {
      alert('请先选择任务');
      return;
    }
    if (!confirm(`确定删除选中的 ${selectedWorkflows.length} 条任务吗？此操作不可撤销。`)) return;
    setBatchBusy(true);
    const result = await runBatch(selectedWorkflows, (workflow) => fetch(`/api/workflows/${workflow.id}`, {
      method: 'DELETE',
      headers: { 'x-session': token },
    }));
    setBatchBusy(false);
    setSelectedIds([]);
    await fetchWorkflows();
    alert(`批量删除：成功 ${result.success} 条${result.failed.length ? `，失败 ${result.failed.length} 条` : ''}`);
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      project: '',
      brand: '',
      platform: '',
      department: '',
      assigner_id: '',
      executor_id: '',
      collaborators: [],
      start_date: new Date().toISOString().split('T')[0],
      end_date: '',
      estimated_time: null,
      progress: 0,
      status: 'draft',
      priority: 'low',
      skill_id: '',
      fixed_date_weight_id: '',
      registration_date_weight_id: '',
      notes: '',
    });
  };

  const handleExport = () => {
    if (workflows.length === 0) {
      alert('没有数据可导出');
      return;
    }

    // CSV 表头
    const headers = ['任务名称', '描述', '状态', '项目', '品牌', '平台', '部门', '委派人', '执行人', '协作人', '开始日期', '结束日期', '预估时间（分钟）', '进度', '优先级', '备注'];
    
    // 状态映射
    const statusMap: Record<string, string> = {
      'draft': '草稿',
      'active': '进行中',
      'paused': '已暂停',
      'completed': '已完成',
      'archived': '已归档',
    };
    
    // 优先级映射
    const priorityMap: Record<string, string> = {
      'low': '低',
      'medium': '中',
      'high': '高',
    };

    // 数据行
    const rows = workflows.map(w => [
      w.name || '',
      w.description || '',
      statusMap[w.status] || w.status || '',
      w.project || '',
      w.brand || '',
      w.platform || '',
      w.department || '',
      getUserName(w.assigner),
      getUserName(w.executor),
      w.collaborators?.map(c => c.name).join(', ') || '',
      w.start_date || '',
      w.end_date || '',
      w.estimated_time?.toString() || '',
      w.progress?.toString() || '',
      priorityMap[w.priority] || w.priority || '',
      w.notes || '',
    ]);

    // 合并表头和数据
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    // 添加 BOM 以支持中文
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `活动信息登记_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      // 移除 BOM
      const cleanText = text.replace(/^\uFEFF/, '');
      const lines = cleanText.split('\n').filter(line => line.trim());
      
      if (lines.length < 2) {
        alert('文件为空或格式不正确');
        return;
      }

      // 解析 CSV（简单实现，假设没有复杂的引号嵌套）
      const parseCSVLine = (line: string) => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
              current += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
          } else {
            current += char;
          }
        }
        result.push(current.trim());
        return result;
      };

      const dataLines = lines.slice(1); // 跳过表头
      const importedCount = dataLines.length;

      if (!confirm(`确定要导入 ${importedCount} 条记录吗？`)) {
        e.target.value = '';
        return;
      }

      // 批量导入
      let successCount = 0;
      for (const line of dataLines) {
        const cols = parseCSVLine(line);
        if (cols.length < 16) continue;

        const [name, description, , project, brand, platform, department, , , , start_date, end_date, estimated_time, progress, priority, notes] = cols;

        const res = await fetch('/api/workflows', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-session': session?.access_token || '',
          },
          body: JSON.stringify({
            name: name || '未命名任务',
            description: description || null,
            project: project || null,
            brand: brand || null,
            platform: platform || null,
            department: department || null,
            start_date: start_date || null,
            end_date: end_date || null,
            estimated_time: estimated_time ? parseFloat(estimated_time) : null,
            progress: progress ? parseInt(progress) : 0,
            priority: priority === '高' ? 'high' : priority === '中' ? 'medium' : 'low',
            notes: notes || null,
            status: 'draft',
          }),
        });

        if (res.ok) successCount++;
      }

      alert(`导入完成！成功导入 ${successCount} 条记录`);
      fetchWorkflows();
    } catch (error) {
      console.error('导入失败:', error);
      alert('导入失败，请检查文件格式');
    } finally {
      e.target.value = '';
    }
  };

  const handleEdit = (workflow: Workflow) => {
    setSelectedWorkflow(workflow);
    setFormData({
      name: workflow.name,
      description: workflow.description || '',
      project: workflow.project || '',
      brand: workflow.brand || '',
      platform: workflow.platform || '',
      department: workflow.department || '',
      assigner_id: workflow.assigner_id || '',
      executor_id: workflow.executor_id || '',
      collaborators: workflow.collaborators || [],
      start_date: workflow.start_date ? workflow.start_date.split('T')[0] : new Date().toISOString().split('T')[0],
      end_date: workflow.end_date ? workflow.end_date.split('T')[0] : '',
      estimated_time: workflow.estimated_time != null && workflow.estimated_time > 0 ? workflow.estimated_time : null,
      progress: workflow.progress || 0,
      status: (workflow.status || 'draft') as 'draft' | 'active' | 'paused' | 'completed' | 'archived',
      priority: workflow.priority || 'low',
      skill_id: workflow.skill_id || '',
      fixed_date_weight_id: workflow.fixed_date_weight_id || '',
      registration_date_weight_id: workflow.registration_date_weight_id || '',
      notes: workflow.notes || '',
    });
    setShowCreateDialog(true);
  };

  const handleUpdate = async () => {
    if (!selectedWorkflow) return;
    if (formData.estimated_time != null && (!Number.isFinite(formData.estimated_time) || formData.estimated_time <= 0)) {
      alert('请输入大于 0 的分钟数，或选择时长不确定');
      return;
    }
    try {
      if (!session?.access_token) {
        alert('请先登录');
        return;
      }

      // 根据进度自动设置状态
      let status = formData.status;
      if (formData.progress === 0) {
        status = 'draft'; // 未进行
      } else if (formData.progress === 100) {
        status = 'completed'; // 已完成
      }

      const res = await fetch(`/api/workflows/${selectedWorkflow.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          ...formData,
          status, // 使用根据进度计算的状态
          assigner_id: formData.assigner_id || profile?.id,
          executor_id: formData.executor_id || profile?.id,
          start_date: formData.start_date ? new Date(formData.start_date).toISOString() : null,
          end_date: formData.end_date ? new Date(formData.end_date).toISOString() : null,
          skill_id: formData.skill_id || null,
          fixed_date_weight_id: formData.fixed_date_weight_id || null,
          registration_date_weight_id: formData.registration_date_weight_id || null,
        }),
      });

      if (res.ok) {
        setShowCreateDialog(false);
        setSelectedWorkflow(null);
        resetForm();
        fetchWorkflows();
      } else {
        const error = await res.json();
        alert('更新失败: ' + (error.error || '未知错误'));
      }
    } catch (error) {
      console.error('更新任务失败:', error);
      alert('更新任务失败');
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return `${date.getMonth() + 1}/${date.getDate()}`;
  };

  const getUserName = (user: UserProfile | null) => {
    if (!user) return '-';
    return user.display_name || user.username || '-';
  };

  return (
    <div className="space-y-6 bg-slate-900 min-h-screen p-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-white">活动工作</h1>
          <p className="text-slate-400 mt-1">管理和跟踪营销活动相关工作任务</p>
        </div>
        <Button onClick={() => setShowCreateDialog(true)} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" />
          新建任务
        </Button>
      </div>

      {/* 筛选栏 */}
      <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="搜索任务名称、品牌..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
              />
            </div>
          </div>
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="w-[150px] bg-slate-700 border-slate-600 text-white">
              <SelectValue placeholder="项目" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              <SelectItem value="all" className="text-white hover:bg-slate-700">全部项目</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.name} className="text-white hover:bg-slate-700">
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={executorFilter} onValueChange={setExecutorFilter}>
            <SelectTrigger className="w-[150px] bg-slate-700 border-slate-600 text-white">
              <SelectValue placeholder="执行人" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              <SelectItem value="all" className="text-white hover:bg-slate-700">全部执行人</SelectItem>
              {allUsers.map((u) => (
                <SelectItem key={u.id} value={u.id} className="text-white hover:bg-slate-700">
                  {u.display_name || u.username}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[150px] bg-slate-700 border-slate-600 text-white">
              <SelectValue placeholder="状态" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              <SelectItem value="all" className="text-white hover:bg-slate-700">全部状态</SelectItem>
              <SelectItem value="draft" className="text-white hover:bg-slate-700">草稿</SelectItem>
              <SelectItem value="active" className="text-white hover:bg-slate-700">进行中</SelectItem>
              <SelectItem value="paused" className="text-white hover:bg-slate-700">已暂停</SelectItem>
              <SelectItem value="completed" className="text-white hover:bg-slate-700">已完成</SelectItem>
              <SelectItem value="archived" className="text-white hover:bg-slate-700">已归档</SelectItem>
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-[150px] bg-slate-700 border-slate-600 text-white">
              <SelectValue placeholder="优先级" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              <SelectItem value="all" className="text-white hover:bg-slate-700">全部优先级</SelectItem>
              <SelectItem value="high" className="text-white hover:bg-slate-700">高</SelectItem>
              <SelectItem value="medium" className="text-white hover:bg-slate-700">中</SelectItem>
              <SelectItem value="low" className="text-white hover:bg-slate-700">低</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 任务列表 */}
      <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
        <div className="p-4 border-b border-slate-700 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-white">任务列表</h2>
            <p className="text-sm text-slate-400 mt-1">共 {workflows.length} 个任务</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              className="border-slate-600 text-white hover:bg-slate-700"
            >
              <Download className="w-4 h-4 mr-2" />
              导出
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => document.getElementById('import-file-input')?.click()}
              className="border-slate-600 text-white hover:bg-slate-700"
            >
              <Upload className="w-4 h-4 mr-2" />
              导入
            </Button>
            <input
              id="import-file-input"
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleImport}
            />
          </div>
        </div>
        <div className="px-4 py-3 border-b border-slate-700 bg-slate-900/40 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAll}
              className="h-4 w-4 rounded border-slate-500 bg-slate-800 accent-blue-500"
              aria-label="全选当前任务"
            />
            全选当前列表
          </label>
          <span className="text-xs text-blue-300 min-w-[76px]">已选择 {selectedIds.length} 条</span>
          <Select value={batchExecutorId || undefined} onValueChange={setBatchExecutorId}>
            <SelectTrigger className="w-[150px] h-8 bg-slate-800 border-slate-600 text-white text-xs">
              <SelectValue placeholder="选择执行人" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              {allUsers.map((user) => (
                <SelectItem key={user.id} value={user.id} className="text-white hover:bg-slate-700">
                  {user.display_name || user.username}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            onClick={handleBatchExecutor}
            disabled={batchBusy || selectedIds.length === 0 || !batchExecutorId}
            className="h-8 bg-blue-600 hover:bg-blue-700 disabled:opacity-40"
          >
            批量修改执行人
          </Button>
          <Button
            size="sm"
            onClick={handleBatchComplete}
            disabled={batchBusy || selectedIds.length === 0}
            className="h-8 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40"
          >
            批量完成
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleBatchDelete}
            disabled={batchBusy || selectedIds.length === 0}
            className="h-8 border-red-500/60 text-red-300 hover:bg-red-950/50 disabled:opacity-40"
          >
            批量删除
          </Button>
          {batchBusy && <span className="text-xs text-amber-300">正在处理，请稍候…</span>}
        </div>
        <div className="overflow-x-auto">
          {loading ? (
            <div className="text-center py-12 text-slate-400">加载中...</div>
          ) : workflows.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-400 mb-4">暂无任务</p>
              <Button onClick={() => setShowCreateDialog(true)} className="bg-blue-600 hover:bg-blue-700">
                <Plus className="w-4 h-4 mr-2" />
                创建第一个任务
              </Button>
            </div>
          ) : (
            <Table className="border-dashed">
              <TableHeader>
                <TableRow className="border-slate-700 border-dashed hover:bg-slate-700/50">
                  <TableHead className="w-[42px] text-center border-r border-dashed border-slate-700">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-500 bg-slate-800 accent-blue-500"
                      aria-label="全选当前任务"
                    />
                  </TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">项目名称</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">品牌</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">平台</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">部门</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">委派人</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">工作内容</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">备注</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">执行人</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">协作人</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">登记日期</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">结束日期</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">固定日期</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">进度</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">状态</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">优先级</TableHead>
                  <TableHead className="w-[100px] text-white text-xs py-2">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workflows.map((workflow) => {
                  const status = statusConfig[workflow.status] || statusConfig.draft;
                  return (
                    <TableRow key={workflow.id} className={`border-slate-700 border-dashed hover:bg-slate-700/30 ${selectedIds.includes(workflow.id) ? 'bg-blue-950/35' : ''}`}>
                      <TableCell className="w-[42px] text-center border-r border-dashed border-slate-700">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(workflow.id)}
                          onChange={() => toggleSelected(workflow.id)}
                          className="h-4 w-4 rounded border-slate-500 bg-slate-800 accent-blue-500"
                          aria-label={`选择任务 ${workflow.name}`}
                        />
                      </TableCell>
                      <TableCell className="font-medium text-white border-r border-dashed border-slate-700">
                        <TaxonomyBadge type="project" value={workflow.project} />
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700">{workflow.brand || '-'}</TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700"><TaxonomyBadge type="platform" value={workflow.platform} /></TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700">{workflow.department || '-'}</TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {getUserName(workflow.assigner)}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 min-w-[200px] max-w-[250px]">
                        <div className="whitespace-normal break-words text-xs">
                          {workflow.description || '-'}
                        </div>
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 min-w-[60px] max-w-[80px]">
                        <div className="whitespace-normal break-words text-xs">
                          {workflow.notes || '-'}
                        </div>
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {workflow.executor ? <PersonBadge name={getUserName(workflow.executor)} /> : <span className="text-slate-500">-</span>}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {workflow.collaborators && workflow.collaborators.length > 0 ? (
                          <div className="flex -space-x-1">
                            {workflow.collaborators.slice(0, 3).map((c, i) => (
                              <div
                                key={i}
                                className="w-5 h-5 rounded-full bg-slate-600 border-2 border-slate-700 flex items-center justify-center text-xs text-white"
                                title={c.name}
                              >
                                {c.name.charAt(0)}
                              </div>
                            ))}
                            {workflow.collaborators.length > 3 && (
                              <div className="w-5 h-5 rounded-full bg-slate-500 border-2 border-slate-700 flex items-center justify-center text-xs text-white">
                                +{workflow.collaborators.length - 3}
                              </div>
                            )}
                          </div>
                        ) : (
                          '-'
                        )}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {formatDate(workflow.start_date)}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {formatDate(workflow.end_date)}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {(() => {
                          if (!workflow.fixed_date_weight_id) return '-';
                          const fixedDate = fixedDateWeights.find(f => f.id === workflow.fixed_date_weight_id);
                          return fixedDate ? fixedDate.name : '-';
                        })()}
                      </TableCell>
                      <TableCell className="border-r border-dashed border-slate-700">
                        <div className="flex items-center gap-1 min-w-[60px]">
                          <Progress value={workflow.progress || 0} className="h-1.5 flex-1" />
                          <span className="text-xs text-slate-400">{workflow.progress || 0}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="border-r border-dashed border-slate-700">
                        {(() => {
                          // 根据进度自动设置状态
                          let displayStatus = workflow.status;
                          if (workflow.progress === 0) {
                            displayStatus = 'draft'; // 未进行
                          } else if (workflow.progress === 100) {
                            displayStatus = 'completed'; // 已完成
                          }
                          const status = statusConfig[displayStatus] || statusConfig.draft;
                          return (
                            <span className={`px-2 py-1 rounded text-xs text-white ${status.color}`}>
                              {status.label}
                            </span>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="border-r border-dashed border-slate-700">
                        {workflow.priority && priorityConfig[workflow.priority] ? (
                          <span className={`px-2 py-1 rounded text-xs ${priorityConfig[workflow.priority].bgColor} ${priorityConfig[workflow.priority].color}`}>
                            {priorityConfig[workflow.priority].label}
                          </span>
                        ) : (
                          <span className="px-2 py-1 rounded text-xs bg-blue-900/30 text-blue-400">低</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(workflow)}
                            title="编辑"
                            className="text-slate-300 hover:text-white hover:bg-slate-700"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedWorkflow(workflow);
                              setShowDeleteDialog(true);
                            }}
                            title="删除"
                            className="text-red-400 hover:text-red-300 hover:bg-slate-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* 创建/编辑任务弹窗 */}
      <Dialog open={showCreateDialog} onOpenChange={(open) => {
        setShowCreateDialog(open);
        if (!open) {
          setSelectedWorkflow(null);
          resetForm();
        }
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-800 border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-white">{selectedWorkflow ? '编辑任务' : '新建任务'}</DialogTitle>
            <DialogDescription className="text-slate-400">
              {selectedWorkflow ? '修改任务信息' : '创建一个新的项目任务'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label className="text-slate-300">任务名称 *</Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="输入任务名称"
                className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300">工作内容</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="描述任务的具体工作内容"
                rows={3}
                className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">项目</Label>
                <Select
                  value={formData.project || undefined}
                  onValueChange={(v) => setFormData({ ...formData, project: v })}
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="选择项目" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.name} className="text-white hover:bg-slate-700">
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">品牌</Label>
                <Select
                  value={formData.brand || undefined}
                  onValueChange={(v) => setFormData({ ...formData, brand: v })}
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="选择品牌" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {brands.map((b) => (
                      <SelectItem key={b.id} value={b.name} className="text-white hover:bg-slate-700">
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">平台</Label>
                <Select
                  value={formData.platform || undefined}
                  onValueChange={(v) => setFormData({ ...formData, platform: v })}
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="选择平台" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {platforms.map((p) => (
                      <SelectItem key={p.id} value={p.name} className="text-white hover:bg-slate-700">
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">部门</Label>
                <Select
                  value={formData.department || undefined}
                  onValueChange={(v) => setFormData({ ...formData, department: v })}
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="选择部门" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.name} className="text-white hover:bg-slate-700">
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">委派人</Label>
                <Select
                  value={formData.assigner_id || undefined}
                  onValueChange={(v) => setFormData({ ...formData, assigner_id: v })}
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="选择委派人" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {allUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-white hover:bg-slate-700">
                        {u.display_name || u.username}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">执行人</Label>
                <Select
                  value={formData.executor_id || undefined}
                  onValueChange={(v) => setFormData({ ...formData, executor_id: v })}
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="选择执行人" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    {allUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-white hover:bg-slate-700">
                        {u.display_name || u.username}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">登记日期</Label>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">结束日期</Label>
                <Input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300">预估时间（分钟）<span className="text-red-400">*</span></Label>
              <EstimatedDurationInput
                value={formData.estimated_time}
                onChange={(value) => setFormData({ ...formData, estimated_time: value })}
                className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300">固定日期</Label>
              <Select
                value={formData.fixed_date_weight_id || undefined}
                onValueChange={(v) => setFormData({ ...formData, fixed_date_weight_id: v })}
              >
                <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                  <SelectValue placeholder="选择固定日期" />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  {fixedDateWeights.map((item) => (
                    <SelectItem key={item.id} value={item.id} className="text-white hover:bg-slate-700">
                      {item.name} {item.weight_value !== null && item.weight_value !== undefined ? `(权重${item.weight_value})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300">优先级</Label>
                <Select
                  value={formData.priority || 'low'}
                  onValueChange={(v) => setFormData({ ...formData, priority: v })}
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue placeholder="选择优先级" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    <SelectItem value="high" className="text-white hover:bg-slate-700">高</SelectItem>
                    <SelectItem value="medium" className="text-white hover:bg-slate-700">中</SelectItem>
                    <SelectItem value="low" className="text-white hover:bg-slate-700">低</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">进度 ({formData.progress}%)</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={formData.progress}
                    onChange={(e) => setFormData({ ...formData, progress: parseInt(e.target.value) })}
                    className="flex-1"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300">备注</Label>
              <Textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="添加备注信息"
                rows={2}
                className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowCreateDialog(false);
              setSelectedWorkflow(null);
              resetForm();
            }} className="border-slate-600 text-slate-300 hover:bg-slate-700">
              取消
            </Button>
            {selectedWorkflow ? (
              <Button onClick={handleUpdate} className="bg-blue-600 hover:bg-blue-700">保存修改</Button>
            ) : (
              <Button disabled={creating} onClick={handleCreate} className="bg-blue-600 hover:bg-blue-700">
                {creating ? '创建中...' : '创建任务'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认弹窗 */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="bg-slate-800 border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-white">确认删除</DialogTitle>
            <DialogDescription className="text-slate-400">
              确定要删除任务 "{selectedWorkflow?.name}" 吗？此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)} className="border-slate-600 text-slate-300 hover:bg-slate-700">
              取消
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
