'use client';

import { EstimatedDurationInput } from '@/components/estimated-duration-input';
import { formatTaskDuration } from '@/lib/task-duration';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { PersonBadgeList } from '@/components/ui/person-badge';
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
import { Plus, Search, Calendar, Users, Edit, Trash2, Eye, Download, CheckSquare, Square } from 'lucide-react';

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
  canvas_data?: { actualCompletionDates?: string[]; activityTask?: { fixedFlowId?: string; fixedFlowName?: string; fixedFlowStep?: string } };
  fixedFlowChildren?: Workflow[];
  name: string;
  description: string;
  status: string;
  project: string;
  brand: string;
  platform: string;
  department: string;
  assigner_id: string;
  executor_ids: string[];
  collaborator_ids: string[];
  collaborators: Collaborator[];
  start_date: string;
  end_date: string;
  estimated_time: number | null;
  progress: number;
  priority: string;
  skill_id: string;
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

const isCompletedWorkflow = (workflow: Workflow) =>
  workflow.status === 'completed' || workflow.status === 'archived' || Number(workflow.progress) >= 100;

const normalizeCompletionDates = (values: unknown[]) => [...new Set(values
  .flatMap(value => Array.isArray(value) ? value : [value])
  .map(value => String(value || '').trim())
  .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort();

const workflowCompletionDates = (workflow: Workflow) => {
  const stored = Array.isArray(workflow.canvas_data?.actualCompletionDates)
    ? workflow.canvas_data.actualCompletionDates.filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort()
    : [];
  const legacyDate = isCompletedWorkflow(workflow) ? String(workflow.updated_at || '').slice(0, 10) : '';
  return normalizeCompletionDates(stored.length ? stored : [legacyDate]);
};

const formatEstimatedMinutes = (value: number | null) => {
  return formatTaskDuration(value);
};

interface WorkDataItem {
  id: string;
  name: string;
  description: string | null;
  priority_weight?: number | null;
  weight_value?: number | null;
}

// 多选下拉组件
interface MultiSelectProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}

function MultiSelect({ value, onChange, options, placeholder = '请选择' }: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);

  const toggleOption = (optionValue: string) => {
    if (value.includes(optionValue)) {
      onChange(value.filter(v => v !== optionValue));
    } else {
      onChange([...value, optionValue]);
    }
  };

  const selectedLabels = options
    .filter(opt => value.includes(opt.value))
    .map(opt => opt.label)
    .join(', ');

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-slate-700 border border-slate-600 rounded-md text-white px-3 py-2 text-left hover:border-slate-500 focus:outline-none focus:border-blue-500 min-h-[40px] flex items-center justify-between"
      >
        <span className={selectedLabels ? 'text-white' : 'text-slate-400'}>
          {selectedLabels || placeholder}
        </span>
        <svg className="w-4 h-4 ml-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-slate-800 border border-slate-700 rounded-md shadow-lg max-h-60 overflow-auto">
          {options.map((option) => (
            <div
              key={option.value}
              onClick={() => toggleOption(option.value)}
              className="flex items-center gap-2 px-3 py-2 hover:bg-slate-700 cursor-pointer text-white"
            >
              {value.includes(option.value) ? (
                <CheckSquare className="w-4 h-4 text-blue-500 flex-shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-400 flex-shrink-0" />
              )}
              <span>{option.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function WorkflowTaskPage({ researchIdeas = false }: { researchIdeas?: boolean }) {
  const recordName = researchIdeas ? '研发思路' : '任务';
  const workspaceQuery = researchIdeas ? '?workspace=research-ideas' : '';
  const [loadError, setLoadError] = useState('');
  const { profile, session } = useAuth();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [expandedFixedFlows, setExpandedFixedFlows] = useState<Set<string>>(new Set());
  const toggleFixedFlow = (id: string) => setExpandedFixedFlows(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const [allUsers, setAllUsers] = useState<AllUsers[]>([]);
  const [brands, setBrands] = useState<WorkDataItem[]>([]);
  const [platforms, setPlatforms] = useState<WorkDataItem[]>([]);
  
  // 分页状态
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [departments, setDepartments] = useState<WorkDataItem[]>([]);
  const [projects, setProjects] = useState<WorkDataItem[]>([]);
  const [skills, setSkills] = useState<WorkDataItem[]>([]);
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
  const [selectedWorkflowIds, setSelectedWorkflowIds] = useState<string[]>([]);
  const [bulkExecutorIds, setBulkExecutorIds] = useState<string[]>([]);
  const [bulkUpdating, setBulkUpdating] = useState(false);

  // 创建表单
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    project: '',
    brand: '',
    platform: '',
    department: '',
    assigner_id: '',
    executor_ids: [] as string[],
    collaborator_ids: [] as string[],
    collaborators: [] as Collaborator[],
    start_date: new Date().toISOString().split('T')[0],
    end_date: '',
    estimated_time: null as number | null,
    progress: 0,
    status: 'draft' as 'draft' | 'active' | 'paused' | 'completed' | 'archived',
    priority: 'low',
    skill_id: '',
    registration_date_weight_id: '',
    actual_completion_dates: [] as string[],
    actual_completion_date: '',
    notes: '',
  });

  const fetchWorkflows = useCallback(async () => {
    if (researchIdeas && !session?.access_token) return;
    try {
      setLoadError('');
      const headers: HeadersInit = {};
      if (session?.access_token) {
        headers['x-session'] = session.access_token;
      }
      
      const query = workspaceQuery ? workspaceQuery + '&' : '?';
      const res = await fetch('/api/workflows' + query + 'page=1&pageSize=1000', { headers });
      const data = await res.json();
      if (researchIdeas) {
        if (!res.ok) throw new Error(data.error || '加载研发思路失败');
        setWorkflows(data.workflows ?? []);
      } else if (data.workflows && data.workflows.length > 0) {
        setWorkflows(data.workflows);
      } else {
        // 默认测试数据
        setWorkflows([
          {
            id: '1',
            name: '完成用户管理模块',
            description: '实现用户增删改查功能',
            status: 'completed',
            project: '企业工作流平台',
            brand: '',
            platform: '',
            department: '技术部',
            assigner_id: '1',
            executor_ids: ['1'],
            collaborator_ids: [],
            collaborators: [],
            start_date: '2024-01-01',
            end_date: '2024-01-15',
            estimated_time: 2400,
            progress: 100,
            priority: 'high',
            skill_id: '',
            registration_date_weight_id: '',
            notes: '',
            assigner: { id: '1', username: 'admin', display_name: '管理员' },
            executor: { id: '1', username: 'admin', display_name: '管理员' },
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-15T00:00:00Z',
          },
          {
            id: '2',
            name: '设计巡店流程',
            description: '设计巡店工作流节点和表单',
            status: 'active',
            project: '企业工作流平台',
            brand: '',
            platform: '',
            department: '技术部',
            assigner_id: '1',
            executor_ids: ['2'],
            collaborator_ids: [],
            collaborators: [],
            start_date: '2024-01-10',
            end_date: '2024-01-25',
            estimated_time: 1800,
            progress: 60,
            priority: 'medium',
            skill_id: '',
            registration_date_weight_id: '',
            notes: '',
            assigner: { id: '1', username: 'admin', display_name: '管理员' },
            executor: { id: '2', username: 'lisi', display_name: '李四' },
            created_at: '2024-01-10T00:00:00Z',
            updated_at: '2024-01-20T00:00:00Z',
          },
          {
            id: '3',
            name: '编写操作手册',
            description: '编写系统使用文档和培训资料',
            status: 'draft',
            project: '企业工作流平台',
            brand: '',
            platform: '',
            department: '技术部',
            assigner_id: '1',
            executor_ids: ['3'],
            collaborator_ids: [],
            collaborators: [],
            start_date: '2024-01-15',
            end_date: '2024-01-30',
            estimated_time: 1200,
            progress: 20,
            priority: 'low',
            skill_id: '',
            registration_date_weight_id: '',
            notes: '',
            assigner: { id: '1', username: 'admin', display_name: '管理员' },
            executor: { id: '3', username: 'wangwu', display_name: '王五' },
            created_at: '2024-01-15T00:00:00Z',
            updated_at: '2024-01-18T00:00:00Z',
          },
        ]);
      }
    } catch (error) {
      if (researchIdeas) {
        setLoadError(error instanceof Error ? error.message : '加载研发思路失败，请重试');
        return;
      }
      console.error('获取工作流失败:', error);
      // 默认测试数据
      setWorkflows([
        {
          id: '1',
          name: '完成用户管理模块',
          description: '实现用户增删改查功能',
          status: 'completed',
          project: '企业工作流平台',
          brand: '',
          platform: '',
          department: '技术部',
          assigner_id: '1',
          executor_ids: ['1'],
          collaborator_ids: [],
          collaborators: [],
          start_date: '2024-01-01',
          end_date: '2024-01-15',
          estimated_time: 2400,
          progress: 100,
          priority: 'high',
          skill_id: '',
          registration_date_weight_id: '',
          notes: '',
          assigner: { id: '1', username: 'admin', display_name: '管理员' },
          executor: { id: '1', username: 'admin', display_name: '管理员' },
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-15T00:00:00Z',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, [researchIdeas, session?.access_token, workspaceQuery]);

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
      alert('请输入' + recordName + '名称');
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
      const completionRequired = status === 'completed' || status === 'archived' || formData.progress >= 100;
      const actualCompletionDates = normalizeCompletionDates([formData.actual_completion_dates, formData.actual_completion_date]);
      if (completionRequired && !actualCompletionDates.length) {
        alert('请先填写实际完成日期，再保存已完成任务');
        return;
      }

      setCreating(true);
      const res = await fetch('/api/workflows' + workspaceQuery, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          ...formData,
          status, // 使用根据进度计算的状态
          assigner_id: formData.assigner_id || profile?.id,
          executor_ids: formData.executor_ids.length > 0 ? formData.executor_ids : (profile?.id ? [profile.id] : []),
          collaborator_ids: formData.collaborator_ids || [],
          start_date: formData.start_date ? new Date(formData.start_date).toISOString() : null,
          end_date: formData.end_date ? new Date(formData.end_date).toISOString() : null,
          skill_id: formData.skill_id || null,
          registration_date_weight_id: formData.registration_date_weight_id || null,
          canvas_data: { actualCompletionDates },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const created = data.workflow as Workflow;
        const executorIds = created.executor_ids?.length
          ? created.executor_ids
          : created.assigner_id ? [created.assigner_id] : [];
        const assigner = allUsers.find(user => user.id === created.assigner_id) || null;
        const executor = allUsers.find(user => user.id === executorIds[0]) || null;
        setWorkflows(current => [{ ...created, executor_ids: executorIds, assigner, executor }, ...current]);
        setShowCreateDialog(false);
        resetForm();
      } else {
        const error = await res.json().catch(() => null);
        alert(error?.error || `创建任务失败（HTTP ${res.status}）`);
      }
    } catch (error) {
      console.error('创建任务失败:', error);
      alert(error instanceof Error ? `创建任务失败：${error.message}` : '创建任务失败，请检查网络连接');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedWorkflow) return;
    try {
      if (!session?.access_token) {
        alert('请先登录');
        return;
      }

      const res = await fetch(selectedWorkflow.fixedFlowChildren
        ? '/api/fixed-flow-workflows?flowId=' + encodeURIComponent(selectedWorkflow.canvas_data?.activityTask?.fixedFlowId || '')
        : `/api/workflows/${selectedWorkflow.id}${workspaceQuery}`, {
        method: 'DELETE',
        headers: { 'x-session': session.access_token },
      });

      if (res.ok) {
        setShowDeleteDialog(false);
        setSelectedWorkflow(null);
        await fetchWorkflows();
        alert('任务已删除');
      } else {
        const error = await res.json().catch(() => null);
        alert(`删除失败：${error.error || '未知错误'}`);
      }
    } catch (error) {
      console.error('删除任务失败:', error);
      alert('删除任务失败，请重试');
    }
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
      executor_ids: [],
      collaborator_ids: [],
      collaborators: [],
      start_date: new Date().toISOString().split('T')[0],
      end_date: '',
      estimated_time: null,
      progress: 0,
      status: 'draft',
      priority: 'low',
      skill_id: '',
      registration_date_weight_id: '',
      actual_completion_dates: [],
      actual_completion_date: '',
      notes: '',
    });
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
      executor_ids: workflow.executor_ids || [],
      collaborator_ids: workflow.collaborator_ids || [],
      collaborators: workflow.collaborators || [],
      start_date: workflow.start_date ? workflow.start_date.split('T')[0] : new Date().toISOString().split('T')[0],
      end_date: workflow.end_date ? workflow.end_date.split('T')[0] : '',
      estimated_time: workflow.estimated_time != null && workflow.estimated_time > 0 ? workflow.estimated_time : null,
      progress: workflow.progress || 0,
      status: (workflow.status || 'draft') as 'draft' | 'active' | 'paused' | 'completed' | 'archived',
      priority: workflow.priority || 'low',
      skill_id: workflow.skill_id || '',
      registration_date_weight_id: workflow.registration_date_weight_id || '',
      actual_completion_dates: workflowCompletionDates(workflow),
      actual_completion_date: '',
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
      const completionRequired = status === 'completed' || status === 'archived' || formData.progress >= 100;
      const actualCompletionDates = normalizeCompletionDates([formData.actual_completion_dates, formData.actual_completion_date]);
      if (completionRequired && !actualCompletionDates.length) {
        alert('请先填写实际完成日期，再保存已完成任务');
        return;
      }

      const res = await fetch(`/api/workflows/${selectedWorkflow.id}${workspaceQuery}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description || null,
          project: formData.project || null,
          brand: formData.brand || null,
          platform: formData.platform || null,
          department: formData.department || null,
          status,
          assigner_id: formData.assigner_id || profile?.id || null,
          executor_ids: formData.executor_ids.length > 0 ? formData.executor_ids : (profile?.id ? [profile.id] : []),
          collaborator_ids: formData.collaborator_ids || [],
          collaborators: formData.collaborators || [],
          start_date: formData.start_date ? new Date(formData.start_date).toISOString() : null,
          end_date: formData.end_date ? new Date(formData.end_date).toISOString() : null,
          estimated_time: formData.estimated_time,
          progress: formData.progress || 0,
          priority: formData.priority || 'low',
          skill_id: formData.skill_id || null,
          registration_date_weight_id: formData.registration_date_weight_id || null,
          canvas_data: {
            ...(selectedWorkflow.canvas_data || {}),
            actualCompletionDates,
          },
          notes: formData.notes || null,
        }),
      });

      if (res.ok) {
        setShowCreateDialog(false);
        setSelectedWorkflow(null);
        resetForm();
        fetchWorkflows();
      } else {
        const error = await res.json().catch(() => null);
        alert(error?.error || `更新任务失败（HTTP ${res.status}）`);
      }
    } catch (error) {
      console.error('更新任务失败:', error);
      alert(error instanceof Error ? `更新任务失败：${error.message}` : '更新任务失败，请检查网络连接');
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

  const getUserNames = (userIds: string[], users: AllUsers[]) => {
    if (!userIds || userIds.length === 0) return '-';
    const names = userIds.map(id => {
      const user = users.find(u => u.id === id);
      return user ? (user.display_name || user.username) : '-';
    });
    return names.join(', ');
  };

  const getUserNameList = (userIds: string[], users: AllUsers[]) =>
    (userIds || []).map(id => {
      const user = users.find(item => item.id === id);
      return user ? (user.display_name || user.username) : '未知人员';
    });

  // 应用筛选条件
  const filteredWorkflows = workflows.filter(w => {
    if (projectFilter && projectFilter !== 'all' && w.project !== projectFilter) return false;
    if (executorFilter && executorFilter !== 'all' && !w.executor_ids?.includes(executorFilter)) return false;
    if (statusFilter && statusFilter !== 'all' && w.status !== statusFilter) return false;
    if (priorityFilter && priorityFilter !== 'all' && w.priority !== priorityFilter) return false;
    if (search) {
      const searchLower = search.toLowerCase();
      const matchName = w.name?.toLowerCase().includes(searchLower);
      const matchBrand = w.brand?.toLowerCase().includes(searchLower);
      const matchProject = w.project?.toLowerCase().includes(searchLower);
      if (!matchName && !matchBrand && !matchProject) return false;
    }
    return true;
  });

  // 在筛选完成后仅把已完成任务稳定地移动到末尾，其他任务的原始顺序保持不变。
  const groupedWorkflows: Workflow[] = [];
  const seenFlowIds = new Set<string>();
  for (const task of filteredWorkflows) {
    const flowId = task.canvas_data?.activityTask?.fixedFlowId;
    if (!flowId) { groupedWorkflows.push(task); continue; }
    if (seenFlowIds.has(flowId)) continue;
    seenFlowIds.add(flowId);
    const children = workflows.filter(item => item.canvas_data?.activityTask?.fixedFlowId === flowId)
      .sort((a, b) => String(a.canvas_data?.activityTask?.fixedFlowStep || '').localeCompare(String(b.canvas_data?.activityTask?.fixedFlowStep || ''), 'zh-CN', { numeric: true }));
    const complete = children.filter(isCompletedWorkflow).length;
    const progress = Math.round(children.reduce((sum, item) => sum + Number(item.progress || 0), 0) / children.length);
    const starts = children.map(item => item.start_date).filter(Boolean).sort();
    const ends = children.map(item => item.end_date).filter(Boolean).sort();
    groupedWorkflows.push({
      ...task, id: 'fixed-flow:' + flowId, fixedFlowChildren: children,
      name: task.canvas_data?.activityTask?.fixedFlowName || '固定流程',
      description: children.length + ' 条流程任务 · ' + complete + '/' + children.length + ' 已完成',
      department: [...new Set(children.map(item => item.department).filter(Boolean))].join('、'),
      executor_ids: [...new Set(children.flatMap(item => item.executor_ids || []))],
      collaborator_ids: [...new Set(children.flatMap(item => item.collaborator_ids || []))],
      estimated_time: children.some(item => item.estimated_time == null || Number(item.estimated_time) <= 0) ? null : children.reduce((sum, item) => sum + Number(item.estimated_time || 0), 0),
      start_date: children.some(item => !item.start_date) ? '' : (starts[0] || ''),
      end_date: children.some(item => !item.end_date) ? '' : (ends.at(-1) || ''), progress,
      status: complete === children.length ? 'completed' : progress > 0 ? 'active' : 'draft',
    });
  }
  const orderedWorkflows = groupedWorkflows
    .map((workflow, originalIndex) => ({ workflow, originalIndex }))
    .sort((a, b) => {
      const completionOrder = Number(isCompletedWorkflow(a.workflow)) - Number(isCompletedWorkflow(b.workflow));
      return completionOrder || a.originalIndex - b.originalIndex;
    })
    .map(({ workflow }) => workflow);

  const totalPages = Math.ceil(orderedWorkflows.length / pageSize);
  const paginatedWorkflows = orderedWorkflows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const displayedWorkflows = paginatedWorkflows.flatMap(workflow => workflow.fixedFlowChildren && expandedFixedFlows.has(workflow.id)
    ? [workflow, ...workflow.fixedFlowChildren] : [workflow]);
  const selectedWorkflowIdSet = new Set(selectedWorkflowIds);
  const currentPageIds = paginatedWorkflows.flatMap(workflow => workflow.fixedFlowChildren?.map(item => item.id) || [workflow.id]);
  const allCurrentPageSelected = currentPageIds.length > 0 && currentPageIds.every(id => selectedWorkflowIdSet.has(id));

  const toggleWorkflowSelection = (id: string) => {
    setSelectedWorkflowIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  };

  const toggleCurrentPageSelection = () => {
    setSelectedWorkflowIds(current => {
      const selected = new Set(current);
      if (currentPageIds.every(id => selected.has(id))) currentPageIds.forEach(id => selected.delete(id));
      else currentPageIds.forEach(id => selected.add(id));
      return [...selected];
    });
  };

  const handleBulkAddExecutors = async () => {
    const selectedRows = workflows.filter(workflow => selectedWorkflowIdSet.has(workflow.id));
    if (!selectedRows.length) return alert('请先勾选任务');
    if (!bulkExecutorIds.length) return alert('请选择要添加的执行人');
    const accessToken = session?.access_token;
    if (!accessToken) return alert('登录已失效，请重新登录');
    if (!confirm(`确认给已选的 ${selectedRows.length} 个任务添加 ${bulkExecutorIds.length} 位执行人？\n原有执行人会保留。`)) return;

    setBulkUpdating(true);
    const failures: string[] = [];
    try {
      for (let index = 0; index < selectedRows.length; index += 8) {
        const chunk = selectedRows.slice(index, index + 8);
        const results = await Promise.all(chunk.map(async workflow => {
          const executorIds = [...new Set([...(workflow.executor_ids || []), ...bulkExecutorIds])];
          const response = await fetch(`/api/workflows/${workflow.id}${workspaceQuery}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-session': accessToken },
            body: JSON.stringify({ executor_ids: executorIds }),
          });
          if (response.ok) return null;
          const data = await response.json().catch(() => ({}));
          return `${workflow.name || workflow.id}：${data.error || '更新失败'}`;
        }));
        failures.push(...results.filter((message): message is string => Boolean(message)));
      }
      await fetchWorkflows();
      if (failures.length) {
        alert(`部分任务未更新：\n${failures.slice(0, 6).join('\n')}${failures.length > 6 ? `\n另有 ${failures.length - 6} 项` : ''}`);
      } else {
        setSelectedWorkflowIds([]);
        setBulkExecutorIds([]);
        alert(`已为 ${selectedRows.length} 个任务添加执行人`);
      }
    } catch {
      alert('批量添加执行人失败，请重试');
    } finally {
      setBulkUpdating(false);
    }
  };

  // 检测重复任务（项目名称+品牌+部门+委派人+工作内容相同）
  const duplicateKeys = new Set<string>();
  const keyCountMap = new Map<string, number>();
  
  workflows.forEach(w => {
    const key = `${w.project || ''}|${w.brand || ''}|${w.department || ''}|${w.assigner_id || ''}|${w.description || ''}`;
    keyCountMap.set(key, (keyCountMap.get(key) || 0) + 1);
  });
  
  keyCountMap.forEach((count, key) => {
    if (count > 1) {
      duplicateKeys.add(key);
    }
  });
  
  const isDuplicate = (workflow: Workflow): boolean => {
    const key = `${workflow.project || ''}|${workflow.brand || ''}|${workflow.department || ''}|${workflow.assigner_id || ''}|${workflow.description || ''}`;
    return duplicateKeys.has(key);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1); // 重置到第一页
  };

  // 筛选条件变化时重置到第一页
  useEffect(() => {
    setCurrentPage(1);
  }, [projectFilter, executorFilter, statusFilter, priorityFilter, search]);

  const handleExport = () => {
    if (workflows.length === 0) {
      alert('没有数据可导出');
      return;
    }

    // CSV 表头
    const headers = ['任务名称', '描述', '状态', '项目', '品牌', '平台', '部门', '委派人', '执行人', '协作人', '开始日期', '结束日期', '预估时间（分钟）', '进度 (%)', '优先级', '备注', '创建时间', '更新时间'];
    
    // 状态映射
    const statusMap: Record<string, string> = {
      'todo': '待处理',
      'in_progress': '进行中',
      'completed': '已完成',
      'draft': '草稿',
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
      getUserNames(w.executor_ids || [], allUsers),
      getUserNames(w.collaborator_ids || [], allUsers),
      w.start_date || '',
      w.end_date || '',
      w.estimated_time?.toString() || '',
      w.progress?.toString() || '',
      priorityMap[w.priority] || w.priority || '',
      w.notes || '',
      w.created_at || '',
      w.updated_at || '',
    ]);

    // 合并表头和数据
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    // 添加 BOM 以支持中文
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    
    // 创建下载链接
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${researchIdeas ? '研发思路' : '工作登记'}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="daily-register-page ops-page space-y-5 min-h-screen">
      {/* 页面标题 */}
      <div className="ops-page-header">
        <div>
          {!researchIdeas && <div className="ops-kicker">日常任务工作台</div>}
          <h1 className="ops-title">{researchIdeas ? '研发思路' : '工作登记'}</h1>
          <p className="ops-subtitle">{researchIdeas ? '登记研发构想，记录负责人、计划日期和进度' : '管理任务、负责人、截止时间、优先级和实时完成进度'}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleExport} variant="outline" className="bg-slate-800 hover:bg-slate-700 text-white border-slate-700">
            <Download className="w-4 h-4 mr-2" />
            导出数据
          </Button>
          <Button onClick={() => setShowCreateDialog(true)} className="bg-blue-600 hover:bg-blue-700">
            <Plus className="w-4 h-4 mr-2" />
            新建{recordName}
          </Button>
        </div>
      </div>

      <div className="ops-metric-grid">
        <div className="ops-metric"><strong>{filteredWorkflows.length}</strong><span>当前任务</span></div>
        <div className="ops-metric" data-tone="amber"><strong>{filteredWorkflows.filter(item => (item.progress || 0) > 0 && !isCompletedWorkflow(item)).length}</strong><span>进行中</span></div>
        <div className="ops-metric" data-tone="green"><strong>{filteredWorkflows.filter(isCompletedWorkflow).length}</strong><span>已完成 · 自动置底</span></div>
        <div className="ops-metric" data-tone="red"><strong>{filteredWorkflows.filter(item => item.priority === 'high' && !isCompletedWorkflow(item)).length}</strong><span>高优先级待处理</span></div>
      </div>

      {/* 筛选栏 */}
      <div className="ops-filter-panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="ops-filter-label">01 | 筛选与检索</span>
          <span className="text-[11px] text-slate-500">快速定位项目、执行人、状态与优先级</span>
        </div>
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder={'搜索' + recordName + '名称、品牌...'}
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
      <div className="ops-section">
        <div className="ops-section-header">
          <div>
            {!researchIdeas && <div className="ops-kicker">02 | 任务明细</div>}
            <h2 className="text-sm font-medium text-white">{researchIdeas ? '研发思路列表' : '日常登记任务列表'}</h2>
            <p className="text-sm text-slate-400 mt-1">共 {filteredWorkflows.length} {researchIdeas ? '项研发思路' : '个任务'}</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-950/30 p-2">
              <span className="whitespace-nowrap text-xs font-medium text-blue-200">已选 {selectedWorkflowIds.length} 项</span>
              <div className="w-[220px]">
                <MultiSelect
                  value={bulkExecutorIds}
                  onChange={setBulkExecutorIds}
                  options={allUsers.map(user => ({ value: user.id, label: user.display_name || user.username }))}
                  placeholder="选择要添加的执行人"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleBulkAddExecutors}
                disabled={!selectedWorkflowIds.length || !bulkExecutorIds.length || bulkUpdating}
                className="whitespace-nowrap bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
              >
                {bulkUpdating ? '添加中...' : '批量添加执行人'}
              </Button>
              {selectedWorkflowIds.length > 0 && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedWorkflowIds([])} className="text-slate-300 hover:bg-slate-700 hover:text-white">
                  清空选择
                </Button>
              )}
            </div>
            {/* 每页数量选择 */}
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-400">每页显示:</span>
              <select
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="bg-slate-700 border border-slate-600 rounded px-2 py-1 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
            <input
              type="file"
              id="import-file-input"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                
                const formData = new FormData();
                formData.append('file', file);
                
                try {
                  const res = await fetch('/api/import-tasks' + workspaceQuery, {
                    method: 'POST',
                    headers: { 'x-session': session?.access_token || '' },
                    body: formData,
                  });
                  const data = await res.json();
                  if (data.success) {
                    alert(data.message);
                    fetchWorkflows();
                  } else {
                    alert(`导入失败：${data.error}`);
                  }
                } catch (error) {
                  alert('导入失败，请重试');
                }
                
                // 清空文件输入，允许重复选择同一文件
                e.target.value = '';
              }}
            />
            <Button
              onClick={() => {
                const fileInput = document.getElementById('import-file-input') as HTMLInputElement;
                fileInput?.click();
              }}
              className="bg-green-600 hover:bg-green-700 text-white text-sm"
            >
              导入数据
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          {loading ? (
            <div className="text-center py-12 text-slate-400">加载中...</div>
          ) : loadError ? (
            <div role="alert" className="py-12 text-center text-red-300">
              {loadError}
              <Button variant="ghost" onClick={fetchWorkflows}>重试</Button>
            </div>
          ) : workflows.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-400 mb-4">暂无{recordName}</p>
              <Button onClick={() => setShowCreateDialog(true)} className="bg-blue-600 hover:bg-blue-700">
                <Plus className="w-4 h-4 mr-2" />
                创建第一项{recordName}
              </Button>
            </div>
          ) : (
            <Table className="border-dashed">
              <TableHeader>
                <TableRow className="border-slate-700 border-dashed hover:bg-slate-700/50">
                  <TableHead className="w-[44px] border-r border-dashed border-slate-700 text-center">
                    <input
                      type="checkbox"
                      aria-label="选择当前页全部任务"
                      checked={allCurrentPageSelected}
                      onChange={toggleCurrentPageSelection}
                      className="h-4 w-4 cursor-pointer accent-blue-500"
                    />
                  </TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">项目名称</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">品牌</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">平台</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">部门</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">委派人</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">{recordName}名称</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">固定流程</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">工作内容</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">备注</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">执行人</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">协作人</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">登记日期</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">结束日期</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">预估时间（分钟）</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">进度</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">状态</TableHead>
                  <TableHead className="min-w-[150px] text-white text-xs py-2 border-r border-dashed border-slate-700">实际完成日期</TableHead>
                  <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">优先级</TableHead>
                  <TableHead className="w-[100px] text-white text-xs py-2">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedWorkflows.map((workflow, index) => {
                  const status = statusConfig[workflow.status] || statusConfig.draft;
                  const duplicate = isDuplicate(workflow);
                  const isEvenRow = index % 2 === 0;
                  return (
                    <TableRow 
                      key={workflow.id} 
                      className={`border-slate-700 border-dashed ${duplicate ? 'status-row-warning' : isCompletedWorkflow(workflow) ? 'status-row-completed' : (workflow.progress || 0) > 0 ? 'status-row-progress' : workflow.priority === 'high' ? 'status-row-alert' : 'status-row-pending'} ${isEvenRow ? 'bg-slate-800/50' : 'bg-slate-900/50'}`}
                    >
                      <TableCell className="border-r border-dashed border-slate-700 text-center">
                        <input
                          type="checkbox"
                          aria-label={`选择任务 ${workflow.name || workflow.id}`}
                          checked={workflow.fixedFlowChildren ? workflow.fixedFlowChildren.every(item => selectedWorkflowIdSet.has(item.id)) : selectedWorkflowIdSet.has(workflow.id)}
                          onChange={() => {
                            if (!workflow.fixedFlowChildren) return toggleWorkflowSelection(workflow.id);
                            const ids = workflow.fixedFlowChildren.map(item => item.id);
                            const remove = ids.every(id => selectedWorkflowIdSet.has(id));
                            setSelectedWorkflowIds(current => remove ? current.filter(id => !ids.includes(id)) : [...new Set([...current, ...ids])]);
                          }}
                          className="h-4 w-4 cursor-pointer accent-blue-500"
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
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 min-w-[150px] max-w-[200px]">
                        <div className="whitespace-normal break-words text-xs font-medium">
                          {workflow.name || '-'}
                        </div>
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {workflow.fixedFlowChildren ? (
                          <button type="button" onClick={() => toggleFixedFlow(workflow.id)}
                            aria-expanded={expandedFixedFlows.has(workflow.id)}
                            title="原地展开或收起流程任务"
                            className="rounded px-2 py-1 bg-blue-900/30 text-blue-400 whitespace-nowrap">
                            固定流程 {expandedFixedFlows.has(workflow.id) ? '⌃' : '⌄'}
                          </button>
                        ) : workflow.canvas_data?.activityTask?.fixedFlowId ? (
                          <span className="text-blue-400">{workflow.canvas_data.activityTask.fixedFlowStep}</span>
                        ) : '-'}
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
                      <TableCell className="border-r border-dashed border-slate-700 text-xs">
                        <PersonBadgeList names={getUserNameList(workflow.executor_ids || [], allUsers)} className="min-w-[116px]" />
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {getUserNames(workflow.collaborator_ids || [], allUsers)}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {workflow.canvas_data?.activityTask?.fixedFlowId && !workflow.start_date ? '待定' : formatDate(workflow.start_date)}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {workflow.canvas_data?.activityTask?.fixedFlowId && !workflow.end_date ? '待定' : formatDate(workflow.end_date)}
                      </TableCell>
                      <TableCell className="text-slate-300 border-r border-dashed border-slate-700 text-xs">
                        {formatEstimatedMinutes(workflow.estimated_time)}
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
                        <div className="flex min-w-[140px] flex-wrap items-center gap-1">
                          {workflowCompletionDates(workflow).map(date => (
                            <span key={date} className="rounded-full border border-emerald-500/40 bg-emerald-950/40 px-2 py-0.5 text-[10px] text-emerald-300">{date}</span>
                          ))}
                          {!workflowCompletionDates(workflow).length && <span className="text-[10px] text-slate-500">暂未填写</span>}
                          {!workflow.fixedFlowChildren && (
                            <button type="button" onClick={() => handleEdit(workflow)} className="rounded border border-blue-500/40 px-1.5 py-0.5 text-[10px] text-blue-300 hover:bg-blue-950/40">＋日期</button>
                          )}
                        </div>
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
                            onClick={() => workflow.fixedFlowChildren ? toggleFixedFlow(workflow.id) : handleEdit(workflow)}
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
        
        {/* 分页导航 */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-700 flex items-center justify-between">
            <div className="text-sm text-slate-400">
              第 {currentPage} 页，共 {totalPages} 页
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                variant="outline"
                size="sm"
                className="bg-slate-700 hover:bg-slate-600 text-white border-slate-600 disabled:opacity-50"
              >
                上一页
              </Button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let page: number;
                if (totalPages <= 5) {
                  page = i + 1;
                } else if (currentPage <= 3) {
                  page = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  page = totalPages - 4 + i;
                } else {
                  page = currentPage - 2 + i;
                }
                return (
                  <Button
                    key={page}
                    onClick={() => handlePageChange(page)}
                    variant={currentPage === page ? 'default' : 'outline'}
                    size="sm"
                    className={
                      currentPage === page
                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                        : 'bg-slate-700 hover:bg-slate-600 text-white border-slate-600'
                    }
                  >
                    {page}
                  </Button>
                );
              })}
              <Button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                variant="outline"
                size="sm"
                className="bg-slate-700 hover:bg-slate-600 text-white border-slate-600 disabled:opacity-50"
              >
                下一页
              </Button>
            </div>
          </div>
        )}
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
            <DialogTitle className="text-white">{(selectedWorkflow ? '编辑' : '新建') + recordName}</DialogTitle>
            <DialogDescription className="text-slate-400">
              {selectedWorkflow ? '修改' + recordName + '信息' : '填写' + recordName + '信息'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label className="text-slate-300">{recordName}名称 *</Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder={'输入' + recordName + '名称'}
                className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-300">工作内容</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder={researchIdeas ? '描述研发构想和需要验证的问题' : '描述任务的具体工作内容'}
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
                <Label className="text-slate-300">执行人（可多选）</Label>
                <MultiSelect
                  value={formData.executor_ids}
                  onChange={(v) => setFormData({ ...formData, executor_ids: v })}
                  options={allUsers.map(u => ({ value: u.id, label: u.display_name || u.username }))}
                  placeholder="选择执行人"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">协作人（可多选）</Label>
                <MultiSelect
                  value={formData.collaborator_ids}
                  onChange={(v) => setFormData({ ...formData, collaborator_ids: v })}
                  options={allUsers.map(u => ({ value: u.id, label: u.display_name || u.username }))}
                  placeholder="选择协作人"
                />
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
              <Label className="text-slate-300">实际完成日期（可添加多个）</Label>
              <div className="flex flex-wrap gap-1">
                {formData.actual_completion_dates.map(date => (
                  <span key={date} className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/40 px-2 py-1 text-xs text-emerald-300">
                    {date}
                    <button type="button" aria-label={`删除完成日期 ${date}`} onClick={() => setFormData(current => ({ ...current, actual_completion_dates: current.actual_completion_dates.filter(item => item !== date) }))} className="text-emerald-200 hover:text-white">×</button>
                  </span>
                ))}
                {!formData.actual_completion_dates.length && <span className="text-xs text-slate-500">暂未填写</span>}
              </div>
              <div className="flex gap-2">
                <Input
                  type="date"
                  value={formData.actual_completion_date}
                  onChange={(e) => setFormData({ ...formData, actual_completion_date: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                />
                <Button type="button" variant="outline" onClick={() => {
                  if (!formData.actual_completion_date) return;
                  setFormData(current => ({
                    ...current,
                    actual_completion_dates: normalizeCompletionDates([current.actual_completion_dates, current.actual_completion_date]),
                    actual_completion_date: '',
                  }));
                }} className="shrink-0 border-emerald-600 text-emerald-300 hover:bg-emerald-950/40">＋添加日期</Button>
              </div>
              <p className="text-xs text-slate-500">进度为100%或归档前至少填写一个日期；保存后会进入已完成报表。</p>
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
                {creating ? '创建中...' : '创建' + recordName}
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
