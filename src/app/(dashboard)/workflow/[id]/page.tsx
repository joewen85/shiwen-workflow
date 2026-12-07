'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeft,
  Save,
  Calendar,
  Users,
  User,
  FileText,
  Sparkles,
} from 'lucide-react';

interface UserProfile {
  id: string;
  username: string;
  display_name: string;
}

interface Collaborator {
  id: string;
  name: string;
}

interface WorkflowDetail {
  id: string;
  name: string;
  description: string;
  status: string;
  project: string;
  brand: string;
  platform: string;
  assigner_id: string;
  executor_id: string;
  collaborators: Collaborator[];
  start_date: string;
  end_date: string;
  progress: number;
  priority: string;
  priority_reason: string;
  notes: string;
  assigner: UserProfile | null;
  executor: UserProfile | null;
  created_at: string;
  updated_at: string;
}

const priorityConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  must_today: { label: '今天必须做', color: 'text-red-700', bgColor: 'bg-red-100' },
  suggest_today: { label: '今天建议', color: 'text-orange-700', bgColor: 'bg-orange-100' },
  this_month: { label: '本月内建议', color: 'text-blue-700', bgColor: 'bg-blue-100' },
  can_delay: { label: '可延后/排期', color: 'text-gray-600', bgColor: 'bg-gray-100' },
};

const statusConfig: Record<string, { label: string; color: string }> = {
  draft: { label: '草稿', color: 'bg-gray-500' },
  active: { label: '进行中', color: 'bg-green-500' },
  paused: { label: '已暂停', color: 'bg-yellow-500' },
  completed: { label: '已完成', color: 'bg-blue-500' },
  archived: { label: '已归档', color: 'bg-gray-400' },
};

export default function WorkflowDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const id = params.id as string;

  const [workflow, setWorkflow] = useState<WorkflowDetail | null>(null);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingAI, setGeneratingAI] = useState(false);

  // 编辑表单
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    project: '',
    brand: '',
    platform: '',
    assigner_id: '',
    executor_id: '',
    collaborators: [] as Collaborator[],
    start_date: '',
    end_date: '',
    progress: 0,
    priority: 'this_month',
    priority_reason: '',
    notes: '',
    status: 'active',
  });

  const fetchWorkflow = useCallback(async () => {
    try {
      const session = (window as unknown as { __supabaseSession?: { access_token: string } }).__supabaseSession;
      if (!session?.access_token) return;

      const res = await fetch(`/api/workflows/${id}`, {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const data = await res.json();
        setWorkflow(data.workflow);
        setFormData({
          name: data.workflow.name || '',
          description: data.workflow.description || '',
          project: data.workflow.project || '',
          brand: data.workflow.brand || '',
          platform: data.workflow.platform || '',
          assigner_id: data.workflow.assigner_id || '',
          executor_id: data.workflow.executor_id || '',
          collaborators: data.workflow.collaborators || [],
          start_date: data.workflow.start_date ? new Date(data.workflow.start_date).toISOString().split('T')[0] : '',
          end_date: data.workflow.end_date ? new Date(data.workflow.end_date).toISOString().split('T')[0] : '',
          progress: data.workflow.progress || 0,
          priority: data.workflow.priority || 'this_month',
          priority_reason: data.workflow.priority_reason || '',
          notes: data.workflow.notes || '',
          status: data.workflow.status || 'active',
        });
      }
    } catch (error) {
      console.error('获取任务详情失败:', error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchUsers = useCallback(async () => {
    try {
      const session = (window as unknown as { __supabaseSession?: { access_token: string } }).__supabaseSession;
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
  }, []);

  useEffect(() => {
    fetchWorkflow();
    fetchUsers();
  }, [fetchWorkflow, fetchUsers]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const session = (window as unknown as { __supabaseSession?: { access_token: string } }).__supabaseSession;
      if (!session?.access_token) return;

      const res = await fetch(`/api/workflows/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          ...formData,
          start_date: formData.start_date ? new Date(formData.start_date).toISOString() : null,
          end_date: formData.end_date ? new Date(formData.end_date).toISOString() : null,
        }),
      });

      if (res.ok) {
        fetchWorkflow();
      }
    } catch (error) {
      console.error('保存失败:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAIPriority = async () => {
    setGeneratingAI(true);
    try {
      // 模拟 AI 生成优先级建议
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const priorities = ['must_today', 'suggest_today', 'this_month', 'can_delay'];
      const reasons = [
        '根据任务截止日期紧迫程度，建议今天完成',
        '任务复杂度中等，建议今天开始处理',
        '任务在合理时间范围内，本月内完成即可',
        '任务优先级较低，可根据排期灵活安排',
        '基于历史类似任务的处理周期，建议优先处理',
        '考虑到依赖关系和上下游影响，建议优先安排',
      ];
      
      const randomPriority = priorities[Math.floor(Math.random() * 2)]; // 倾向于高优先级
      const randomReason = reasons[Math.floor(Math.random() * reasons.length)];
      
      setFormData({
        ...formData,
        priority: randomPriority,
        priority_reason: randomReason,
      });
    } catch (error) {
      console.error('AI 生成失败:', error);
    } finally {
      setGeneratingAI(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('zh-CN');
  };

  const getUserName = (user: UserProfile | null) => {
    if (!user) return '-';
    return user.display_name || user.username || '-';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">加载中...</p>
      </div>
    );
  }

  if (!workflow) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">任务不存在</p>
      </div>
    );
  }

  const priority = priorityConfig[formData.priority] || priorityConfig.this_month;
  const status = statusConfig[formData.status] || statusConfig.draft;

  return (
    <div className="space-y-6">
      {/* 顶部导航 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => router.push('/workflow')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            返回列表
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{formData.name || '未命名任务'}</h1>
            <p className="text-slate-500 text-sm mt-1">
              创建于 {formatDate(workflow.created_at)}
            </p>
          </div>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          <Save className="w-4 h-4 mr-2" />
          {saving ? '保存中...' : '保存'}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 左侧：基本信息 */}
        <div className="lg:col-span-2 space-y-6">
          {/* 基本信息 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                基本信息
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>任务名称</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="输入任务名称"
                  />
                </div>
                <div className="space-y-2">
                  <Label>状态</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(v) => setFormData({ ...formData, status: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">草稿</SelectItem>
                      <SelectItem value="active">进行中</SelectItem>
                      <SelectItem value="paused">已暂停</SelectItem>
                      <SelectItem value="completed">已完成</SelectItem>
                      <SelectItem value="archived">已归档</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>工作内容</Label>
                <Textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="描述任务的具体工作内容"
                  rows={4}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>项目</Label>
                  <Input
                    value={formData.project}
                    onChange={(e) => setFormData({ ...formData, project: e.target.value })}
                    placeholder="所属项目"
                  />
                </div>
                <div className="space-y-2">
                  <Label>品牌</Label>
                  <Input
                    value={formData.brand}
                    onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    placeholder="品牌名称"
                  />
                </div>
                <div className="space-y-2">
                  <Label>平台</Label>
                  <Input
                    value={formData.platform}
                    onChange={(e) => setFormData({ ...formData, platform: e.target.value })}
                    placeholder="执行平台"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 人员信息 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                人员信息
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>委派人</Label>
                  <Select
                    value={formData.assigner_id}
                    onValueChange={(v) => setFormData({ ...formData, assigner_id: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择委派人" />
                    </SelectTrigger>
                    <SelectContent>
                      {allUsers.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.display_name || u.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>执行人</Label>
                  <Select
                    value={formData.executor_id}
                    onValueChange={(v) => setFormData({ ...formData, executor_id: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择执行人" />
                    </SelectTrigger>
                    <SelectContent>
                      {allUsers.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.display_name || u.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>协同人</Label>
                <div className="flex flex-wrap gap-2 p-3 border rounded-md min-h-[60px]">
                  {formData.collaborators.length > 0 ? (
                    formData.collaborators.map((c, i) => (
                      <Badge key={i} variant="secondary" className="flex items-center gap-1">
                        <User className="w-3 h-3" />
                        {c.name}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-slate-400 text-sm">暂无协同人</span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 备注 */}
          <Card>
            <CardHeader>
              <CardTitle>备注</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="添加备注信息..."
                rows={3}
              />
            </CardContent>
          </Card>
        </div>

        {/* 右侧：进度与优先级 */}
        <div className="space-y-6">
          {/* 进度 */}
          <Card>
            <CardHeader>
              <CardTitle>任务进度</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold">{formData.progress}%</span>
                <Badge className={status.color}>
                  {status.label}
                </Badge>
              </div>
              <Progress value={formData.progress} className="h-3" />
              <Input
                type="range"
                min="0"
                max="100"
                value={formData.progress}
                onChange={(e) => setFormData({ ...formData, progress: parseInt(e.target.value) })}
                className="w-full"
              />
            </CardContent>
          </Card>

          {/* 优先级 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>建议优先级</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateAIPriority}
                  disabled={generatingAI}
                >
                  <Sparkles className={`w-4 h-4 mr-1 ${generatingAI ? 'animate-pulse' : ''}`} />
                  {generatingAI ? '生成中...' : 'AI 建议'}
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select
                value={formData.priority}
                onValueChange={(v) => setFormData({ ...formData, priority: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="must_today">今天必须做</SelectItem>
                  <SelectItem value="suggest_today">今天建议</SelectItem>
                  <SelectItem value="this_month">本月内建议</SelectItem>
                  <SelectItem value="can_delay">可延后/排期</SelectItem>
                </SelectContent>
              </Select>

              <div className={`p-3 rounded-md ${priority.bgColor}`}>
                <p className={`text-sm font-medium ${priority.color}`}>
                  {priority.label}
                </p>
              </div>

              {formData.priority_reason && (
                <div className="space-y-2">
                  <Label className="flex items-center gap-1">
                    <Sparkles className="w-4 h-4 text-purple-500" />
                    AI 建议理由
                  </Label>
                  <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-md">
                    {formData.priority_reason}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 时间信息 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                时间信息
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>登记日期</Label>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>结束日期</Label>
                <Input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                />
              </div>
              <div className="pt-2 border-t">
                <p className="text-sm text-slate-500">
                  创建于: {formatDate(workflow.created_at)}
                </p>
                <p className="text-sm text-slate-500">
                  更新于: {formatDate(workflow.updated_at)}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
