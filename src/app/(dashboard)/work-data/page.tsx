'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Plus, Edit, Trash2, Tag, Globe, Building2, Store, Users, Package } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ShopBasicDataTab from './ShopBasicDataTab';
import ProductTagBasicDataTab from './ProductTagBasicDataTab';

interface WorkDataItem {
  id: string;
  name: string;
  description: string | null;
  fixed_date?: string | null; // 仅项目有固定日期
  priority_weight?: number | null; // 优先级权重 0-99，99最高
  fixed_date_weight?: number | null; // 固定日期权重 0-99
  sequence_weight?: number | null; // 先后顺序权重 0-99
  weight_value?: number | null; // 权重配置表的权重值
  condition?: string | null; // 条件描述（用于日期权重配置）
  days_from?: number | null; // 起始天数（用于日期权重配置）
  days_to?: number | null; // 结束天数（用于日期权重配置）
  hours_from?: number | null; // 起始分钟（数据库兼容字段名）
  hours_to?: number | null; // 结束分钟（数据库兼容字段名）
  created_at: string;
}

interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  is_active: boolean;
  priority_weight?: number | null;
}

export default function WorkDataPage() {
  const { session } = useAuth();
  const [brands, setBrands] = useState<WorkDataItem[]>([]);
  const [platforms, setPlatforms] = useState<WorkDataItem[]>([]);
  const [departments, setDepartments] = useState<WorkDataItem[]>([]);
  const [projects, setProjects] = useState<WorkDataItem[]>([]);
  const [priorityWeights, setPriorityWeights] = useState<WorkDataItem[]>([]);
  const [fixedDateWeights, setFixedDateWeights] = useState<WorkDataItem[]>([]);
  const [completionDateWeights, setCompletionDateWeights] = useState<WorkDataItem[]>([]);
  const [taskCycleWeights, setTaskCycleWeights] = useState<WorkDataItem[]>([]);
  const [delayWeights, setDelayWeights] = useState<WorkDataItem[]>([]);
  const [retentionDateWeights, setRetentionDateWeights] = useState<WorkDataItem[]>([]);
  const [dependencyUrgencyWeights, setDependencyUrgencyWeights] = useState<WorkDataItem[]>([]);
  const [estimatedTimeWeights, setEstimatedTimeWeights] = useState<WorkDataItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showDialog, setShowDialog] = useState(false);
  const [editItem, setEditItem] = useState<WorkDataItem | null>(null);
  const [currentType, setCurrentType] = useState<'brand' | 'platform' | 'department' | 'project' | 'user' | 'priority_weight' | 'fixed_date_weight' | 'completion_date_weight' | 'task_cycle_weight' | 'delay_weight' | 'retention_date_weight' | 'dependency_urgency_weight' | 'estimated_time_weight'>('brand');
  const [formData, setFormData] = useState({ name: '', description: '', fixed_date: '', priority_weight: '', fixed_date_weight: '', sequence_weight: '', condition: '', days_from: '', days_to: '', hours_from: '', hours_to: '' });

  const fetchData = useCallback(async () => {
    try {
      const accessToken = session?.access_token;
      if (!accessToken) {
        setLoadError('登录状态已失效，请重新登录后打开基础资料');
        return;
      }
      setLoading(true);
      setLoadError('');

      const res = await fetch('/api/work-data', {
        headers: { 'x-session': accessToken },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '基础资料加载失败');
      setBrands(data.brands || []);
      setPlatforms(data.platforms || []);
      setDepartments(data.departments || []);
      setProjects(data.projects || []);
      setPriorityWeights(data.priorityWeights || []);
      setFixedDateWeights(data.fixedDateWeights || []);
      setCompletionDateWeights(data.completionDateWeights || []);
      setTaskCycleWeights(data.taskCycleWeights || []);
      setDelayWeights(data.delayWeights || []);
      setRetentionDateWeights(data.retentionDateWeights || []);
      setDependencyUrgencyWeights(data.dependencyUrgencyWeights || []);
      setEstimatedTimeWeights(data.estimatedTimeWeights || []);
      setUsers(data.users || []);
    } catch (error) {
      console.error('获取工作基础资料失败:', error);
      setLoadError(error instanceof Error ? error.message : '基础资料加载失败');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async () => {
    if (!formData.name.trim()) {
      alert('请输入名称');
      return;
    }
    try {
      if (!session?.access_token) {
        alert('请先登录');
        return;
      }

      // 用户类型使用PUT更新权重
      if (currentType === 'user' && editItem) {
        const res = await fetch('/api/users/weight', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-session': session.access_token,
          },
          body: JSON.stringify({
            user_id: editItem.id,
            priority_weight: formData.priority_weight !== '' ? parseInt(formData.priority_weight) : null,
          }),
        });

        if (res.ok) {
          setShowDialog(false);
          setFormData({ name: '', description: '', fixed_date: '', priority_weight: '', fixed_date_weight: '', sequence_weight: '', condition: '', days_from: '', days_to: '', hours_from: '', hours_to: '' });
          setEditItem(null);
          fetchData();
        } else {
          const error = await res.json();
          alert(error.error || '操作失败');
        }
        return;
      }

      const res = await fetch('/api/work-data', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          type: currentType,
          name: formData.name,
          description: formData.description || null,
          fixed_date: currentType === 'project' && formData.fixed_date ? new Date(formData.fixed_date).toISOString() : null,
          priority_weight: formData.priority_weight !== '' ? parseInt(formData.priority_weight) : null,
          fixed_date_weight: formData.fixed_date_weight !== '' ? parseInt(formData.fixed_date_weight) : null,
          sequence_weight: formData.sequence_weight !== '' ? parseInt(formData.sequence_weight) : null,
          days_from: formData.days_from !== '' ? parseInt(formData.days_from) : null,
          days_to: formData.days_to !== '' ? parseInt(formData.days_to) : null,
          hours_from: formData.hours_from !== '' ? parseFloat(formData.hours_from) : null,
          hours_to: formData.hours_to !== '' ? parseFloat(formData.hours_to) : null,
        }),
      });

      if (res.ok) {
        setShowDialog(false);
        setFormData({ name: '', description: '', fixed_date: '', priority_weight: '', fixed_date_weight: '', sequence_weight: '', condition: '', days_from: '', days_to: '', hours_from: '', hours_to: '' });
        setEditItem(null);
        fetchData();
      } else {
        const error = await res.json();
        alert(error.error || '操作失败');
      }
    } catch (error) {
      console.error('创建失败:', error);
      alert('创建失败');
    }
  };

  const handleEdit = (item: WorkDataItem, type: 'brand' | 'platform' | 'department' | 'project' | 'priority_weight' | 'fixed_date_weight' | 'completion_date_weight' | 'task_cycle_weight' | 'delay_weight' | 'retention_date_weight' | 'dependency_urgency_weight' | 'estimated_time_weight') => {
    setCurrentType(type);
    setEditItem(item);
    setFormData({ 
      name: item.name, 
      description: item.description || '',
      fixed_date: item.fixed_date ? item.fixed_date.split('T')[0] : '',
      priority_weight: item.priority_weight !== null && item.priority_weight !== undefined ? String(item.priority_weight) : (item.weight_value !== null && item.weight_value !== undefined ? String(item.weight_value) : ''),
      fixed_date_weight: item.fixed_date_weight !== null && item.fixed_date_weight !== undefined ? String(item.fixed_date_weight) : (item.weight_value !== null && item.weight_value !== undefined ? String(item.weight_value) : ''),
      sequence_weight: item.sequence_weight !== null && item.sequence_weight !== undefined ? String(item.sequence_weight) : (item.weight_value !== null && item.weight_value !== undefined ? String(item.weight_value) : ''),
      condition: item.condition || '',
      days_from: item.days_from !== null && item.days_from !== undefined ? String(item.days_from) : '',
      days_to: item.days_to !== null && item.days_to !== undefined ? String(item.days_to) : '',
      hours_from: item.hours_from !== null && item.hours_from !== undefined ? String(item.hours_from) : '',
      hours_to: item.hours_to !== null && item.hours_to !== undefined ? String(item.hours_to) : ''
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string, type: 'brand' | 'platform' | 'department' | 'project' | 'priority_weight' | 'fixed_date_weight' | 'completion_date_weight' | 'task_cycle_weight' | 'delay_weight' | 'retention_date_weight' | 'dependency_urgency_weight' | 'estimated_time_weight') => {
    if (!confirm('确定要删除吗？')) return;
    try {
      if (!session?.access_token) return;

      const res = await fetch(`/api/work-data?type=${type}&id=${id}`, {
        method: 'DELETE',
        headers: { 'x-session': session.access_token },
      });

      if (res.ok) {
        fetchData();
      } else {
        const error = await res.json();
        alert(error.error || '删除失败');
      }
    } catch (error) {
      console.error('删除失败:', error);
    }
  };

  const openCreateDialog = (type: 'brand' | 'platform' | 'department' | 'project' | 'priority_weight' | 'fixed_date_weight' | 'completion_date_weight' | 'task_cycle_weight' | 'delay_weight' | 'retention_date_weight' | 'dependency_urgency_weight' | 'estimated_time_weight') => {
    setCurrentType(type);
    setEditItem(null);
    setFormData({ name: '', description: '', fixed_date: '', priority_weight: '', fixed_date_weight: '', sequence_weight: '', condition: '', days_from: '', days_to: '', hours_from: '', hours_to: '' });
    setShowDialog(true);
  };

  const handleEditUser = (user: UserProfile) => {
    setCurrentType('user');
    setEditItem({ id: user.id, name: user.display_name || user.username, description: null, priority_weight: user.priority_weight, created_at: '' });
    setFormData({ name: user.display_name || user.username, description: '', fixed_date: '', priority_weight: user.priority_weight !== null && user.priority_weight !== undefined ? String(user.priority_weight) : '', fixed_date_weight: '', sequence_weight: '', condition: '', days_from: '', days_to: '', hours_from: '', hours_to: '' });
    setShowDialog(true);
  };

  const renderTable = (items: WorkDataItem[], type: 'brand' | 'platform' | 'department' | 'project' | 'priority_weight' | 'fixed_date_weight' | 'completion_date_weight' | 'task_cycle_weight' | 'delay_weight' | 'retention_date_weight' | 'dependency_urgency_weight' | 'estimated_time_weight') => (
    <Table className="border-dashed">
      <TableHeader>
        <TableRow className="border-slate-700 border-dashed">
          <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">名称</TableHead>
          <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">描述</TableHead>
          {type === 'project' && <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">固定日期</TableHead>}
          {(type === 'completion_date_weight' || type === 'task_cycle_weight' || type === 'delay_weight' || type === 'retention_date_weight' || type === 'dependency_urgency_weight') && (
            <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">天数范围</TableHead>
          )}
          {type === 'estimated_time_weight' && (
            <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">分钟范围</TableHead>
          )}
          {(type === 'priority_weight' || type === 'fixed_date_weight' || type === 'completion_date_weight' || type === 'task_cycle_weight' || type === 'delay_weight' || type === 'retention_date_weight' || type === 'dependency_urgency_weight' || type === 'estimated_time_weight') && (
            <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">权重值</TableHead>
          )}
          <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">创建时间</TableHead>
          <TableHead className="text-right text-white text-xs py-2">操作</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.length === 0 ? (
          <TableRow>
            <TableCell colSpan={(() => { const hasDaysRange = type === 'completion_date_weight' || type === 'task_cycle_weight' || type === 'delay_weight' || type === 'retention_date_weight' || type === 'dependency_urgency_weight'; const hasHoursRange = type === 'estimated_time_weight'; const hasWeight = type === 'priority_weight' || type === 'fixed_date_weight' || type === 'completion_date_weight' || type === 'task_cycle_weight' || type === 'delay_weight' || type === 'retention_date_weight' || type === 'dependency_urgency_weight' || type === 'estimated_time_weight'; const baseCols = type === 'project' ? 4 : 3; return baseCols + (hasDaysRange ? 1 : 0) + (hasHoursRange ? 1 : 0) + (hasWeight ? 1 : 0) + 2; })()} className="text-center text-slate-500 py-6 text-xs">
              暂无数据，点击右上角添加
            </TableCell>
          </TableRow>
        ) : (
          items.map((item) => (
            <TableRow key={item.id} className="border-slate-700 border-dashed">
              <TableCell className="font-medium text-sm py-2 border-r border-dashed border-slate-700">{item.name}</TableCell>
              <TableCell className="text-slate-400 text-xs py-2 border-r border-dashed border-slate-700">{item.description || '-'}</TableCell>
              {type === 'project' && (
                <TableCell className="text-slate-400 text-xs py-2 border-r border-dashed border-slate-700">
                  {item.fixed_date ? new Date(item.fixed_date).toLocaleDateString('zh-CN') : '-'}
                </TableCell>
              )}
              {(type === 'completion_date_weight' || type === 'task_cycle_weight' || type === 'delay_weight' || type === 'retention_date_weight' || type === 'dependency_urgency_weight') && (
                <TableCell className="text-slate-400 text-xs py-2 border-r border-dashed border-slate-700">
                  {item.days_from !== null && item.days_to !== null ? `${item.days_from}-${item.days_to}天` : '-'}
                </TableCell>
              )}
              {type === 'estimated_time_weight' && (
                <TableCell className="text-slate-400 text-xs py-2 border-r border-dashed border-slate-700">
                  {item.hours_from != null && item.hours_to != null ? `${item.hours_from}-${item.hours_to >= 59940 ? '∞' : item.hours_to}分钟` : '-'}
                </TableCell>
              )}
              {(type === 'priority_weight' || type === 'fixed_date_weight' || type === 'completion_date_weight' || type === 'task_cycle_weight' || type === 'delay_weight' || type === 'retention_date_weight' || type === 'dependency_urgency_weight' || type === 'estimated_time_weight') && (
                <TableCell className="text-slate-400 text-xs py-2 border-r border-dashed border-slate-700">
                  {(() => {
                    const weightValue = type === 'priority_weight' || type === 'fixed_date_weight' || type === 'completion_date_weight' || type === 'task_cycle_weight' || type === 'delay_weight' || type === 'retention_date_weight' || type === 'dependency_urgency_weight' || type === 'estimated_time_weight'
                      ? item.weight_value 
                      : null;
                    return weightValue !== null && weightValue !== undefined ? (
                      <span className={`px-2 py-1 rounded text-xs ${weightValue >= 80 ? 'bg-red-900/30 text-red-400' : weightValue >= 50 ? 'bg-orange-900/30 text-orange-400' : 'bg-blue-900/30 text-blue-400'}`}>
                        {weightValue}
                      </span>
                    ) : '-';
                  })()}
                </TableCell>
              )}
              <TableCell className="text-slate-400 text-xs py-2 border-r border-dashed border-slate-700">
                {new Date(item.created_at).toLocaleDateString('zh-CN')}
              </TableCell>
              <TableCell className="text-right py-2">
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleEdit(item, type)}
                    className="h-7 w-7 p-0"
                  >
                    <Edit className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(item.id, type)}
                    className="h-7 w-7 p-0"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-400" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">加载中...</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="ops-page">
        <Card className="mx-auto max-w-xl border-red-500/30 bg-slate-800/80">
          <CardHeader>
            <CardTitle className="text-base text-white">基础资料暂时无法加载</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-red-300">{loadError}</p>
            <Button onClick={fetchData} className="bg-blue-600 hover:bg-blue-500">重新加载</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="ops-page space-y-4">
      <div className="ops-page-header">
        <div>
          <div className="ops-kicker">系统资料中心</div>
          <h1 className="ops-title">基础资料</h1>
          <p className="ops-subtitle">统一管理项目、品牌、平台、店铺、产品、部门、人员与任务权重</p>
        </div>
        <Button
          onClick={async () => {
            if (!confirm('确定要初始化默认权重数据吗？这将添加所有权重配置的默认值。')) return;
            try {
              const res = await fetch('/api/work-data/init-default', {
                method: 'POST',
                headers: { 'x-session': session?.access_token || '' },
              });
              if (res.ok) {
                alert('初始化成功');
                fetchData();
              } else {
                const error = await res.json();
                alert(error.error || '初始化失败');
              }
            } catch (error) {
              console.error('初始化失败:', error);
              alert('初始化失败');
            }
          }}
          className="bg-green-600 hover:bg-green-700 text-xs"
        >
          初始化默认权重
        </Button>
      </div>

      <Tabs defaultValue="brand" className="space-y-3">
        <TabsList className="h-10 overflow-x-auto">
          <TabsTrigger value="project" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Building2 className="h-3.5 w-3.5 mr-1.5" />
            项目
          </TabsTrigger>
          <TabsTrigger value="brand" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            品牌
          </TabsTrigger>
          <TabsTrigger value="platform" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Globe className="h-3.5 w-3.5 mr-1.5" />
            平台
          </TabsTrigger>
          <TabsTrigger value="shop" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Store className="h-3.5 w-3.5 mr-1.5" />
            店铺
          </TabsTrigger>
          <TabsTrigger value="product" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Package className="h-3.5 w-3.5 mr-1.5" />
            产品
          </TabsTrigger>
          <TabsTrigger value="department" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Building2 className="h-3.5 w-3.5 mr-1.5" />
            部门
          </TabsTrigger>
          <TabsTrigger value="users" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Users className="h-3.5 w-3.5 mr-1.5" />
            人员
          </TabsTrigger>
          <TabsTrigger value="priority_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            优先级
          </TabsTrigger>
          <TabsTrigger value="fixed_date_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            固定日期
          </TabsTrigger>
          <TabsTrigger value="completion_date_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            完成日期
          </TabsTrigger>
          <TabsTrigger value="task_cycle_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            任务周期
          </TabsTrigger>
          <TabsTrigger value="delay_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            延误权重
          </TabsTrigger>
          <TabsTrigger value="retention_date_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            滞留日期
          </TabsTrigger>
          <TabsTrigger value="dependency_urgency_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            依赖紧急度
          </TabsTrigger>
          <TabsTrigger value="estimated_time_weight" className="data-[state=active]:bg-slate-700 text-xs h-7">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            预估时间
          </TabsTrigger>
        </TabsList>

        <TabsContent value="project">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">项目列表</CardTitle>
              <Button onClick={() => openCreateDialog('project')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加项目
              </Button>
            </CardHeader>
            <CardContent className="px-4 pb-4">{renderTable(projects, 'project')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="brand">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">品牌列表</CardTitle>
              <Button onClick={() => openCreateDialog('brand')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加品牌
              </Button>
            </CardHeader>
            <CardContent className="px-4 pb-4">{renderTable(brands, 'brand')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="platform">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">平台列表</CardTitle>
              <Button onClick={() => openCreateDialog('platform')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加平台
              </Button>
            </CardHeader>
            <CardContent className="px-4 pb-4">{renderTable(platforms, 'platform')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="shop">
          <ShopBasicDataTab
            sessionToken={session?.access_token || ''}
          />
        </TabsContent>

        <TabsContent value="product">
          <ProductTagBasicDataTab sessionToken={session?.access_token || ''} />
        </TabsContent>

        <TabsContent value="department">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">部门列表</CardTitle>
              <Button onClick={() => openCreateDialog('department')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加部门
              </Button>
            </CardHeader>
            <CardContent className="px-4 pb-4">{renderTable(departments, 'department')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">系统用户（委派人/执行人）</CardTitle>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                委派人设置的优先级权重，用于AI评分时考虑委派人的重要性。
                <span className="text-slate-500">AI评分比例：10%</span>
              </p>
            </div>
            <CardContent>
              <Table className="border-dashed">
                <TableHeader>
                  <TableRow className="border-slate-700 border-dashed">
                    <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">用户名</TableHead>
                    <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">显示名称</TableHead>
                    <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">状态</TableHead>
                    <TableHead className="text-white text-xs py-2 border-r border-dashed border-slate-700">权重</TableHead>
                    <TableHead className="text-right text-white text-xs py-2">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.id} className="border-slate-700 border-dashed">
                      <TableCell className="font-medium text-sm py-2 border-r border-dashed border-slate-700">{user.username || '-'}</TableCell>
                      <TableCell className="text-slate-300 text-xs py-2 border-r border-dashed border-slate-700">{user.display_name || '-'}</TableCell>
                      <TableCell className="text-xs py-2 border-r border-dashed border-slate-700">
                        <span className={`px-2 py-1 rounded text-xs ${user.is_active ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'}`}>
                          {user.is_active ? '活跃' : '禁用'}
                        </span>
                      </TableCell>
                      <TableCell className="text-slate-400 text-xs py-2 border-r border-dashed border-slate-700">
                        {user.priority_weight !== null && user.priority_weight !== undefined ? (
                          <span className={`px-2 py-1 rounded text-xs ${user.priority_weight >= 80 ? 'bg-red-900/30 text-red-400' : user.priority_weight >= 50 ? 'bg-orange-900/30 text-orange-400' : 'bg-blue-900/30 text-blue-400'}`}>
                            {user.priority_weight}
                          </span>
                        ) : '-'}
                      </TableCell>
                      <TableCell className="text-right py-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditUser(user)}
                          className="h-7 w-7 p-0"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="priority_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">优先级权重配置</CardTitle>
              <Button onClick={() => openCreateDialog('priority_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加优先级
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                用户主观设置的优先级权重。高优先级=99分，中优先级=66分，低优先级=33分。
                <span className="text-slate-500">AI评分比例：4%</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(priorityWeights, 'priority_weight')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fixed_date_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">固定日期权重配置</CardTitle>
              <Button onClick={() => openCreateDialog('fixed_date_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加固定日期权重
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                固定日期的工作权重。星期一到星期日=99分，用于固定日期自动提醒的工作。
                <span className="text-slate-500">AI评分比例：0%（仅用于提醒，不参与评分）</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(fixedDateWeights, 'fixed_date_weight')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="completion_date_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">完成日期权重配置（当前日期 vs 结束日期）</CardTitle>
              <Button onClick={() => openCreateDialog('completion_date_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加完成日期权重
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                根据任务剩余天数计算权重。已逾期=99分，剩余0-1天=90分，剩余2-3天=70分，剩余4-7天=50分，剩余8-14天=30分，剩余&gt;14天=10分。
                <span className="text-slate-500">AI评分比例：24%</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(completionDateWeights, 'completion_date_weight')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="task_cycle_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">任务周期权重配置（结束日期 vs 登记日期）</CardTitle>
              <Button onClick={() => openCreateDialog('task_cycle_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加任务周期权重
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                根据任务周期天数计算权重。周期越长越需要提前完成。周期&gt;30天=99分，15-30天=70分，7-14天=50分，3-6天=30分，0-2天=10分。
                <span className="text-slate-500">AI评分比例：9%</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(taskCycleWeights, 'task_cycle_weight')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="delay_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">延误权重配置（延误日期）</CardTitle>
              <Button onClick={() => openCreateDialog('delay_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加延误权重
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                根据任务延误天数计算权重。延误越严重权重越高。延误&gt;7天=99分，4-7天=80分，1-3天=60分，延误0天（今天到期）=40分。
                <span className="text-slate-500">AI评分比例：19%</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(delayWeights, 'delay_weight')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="retention_date_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">滞留日期权重配置（当前日期 vs 登记日期）</CardTitle>
              <Button onClick={() => openCreateDialog('retention_date_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加滞留日期权重
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                根据任务滞留天数计算权重。滞留越久越需要关注，避免遗忘。滞留&gt;30天=99分，15-30天=70分，7-14天=50分，3-6天=30分，0-2天=10分。
                <span className="text-slate-500">AI评分比例：14%</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(retentionDateWeights, 'retention_date_weight')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dependency_urgency_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">被依赖任务紧急程度权重配置</CardTitle>
              <Button onClick={() => openCreateDialog('dependency_urgency_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加依赖紧急度权重
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                根据被依赖任务的剩余天数计算权重。被依赖任务越紧急，当前任务越需要优先完成。被依赖任务已逾期=99分，剩余0-1天=90分，剩余2-3天=70分，剩余4-7天=50分，剩余&gt;7天=30分。
                <span className="text-slate-500">AI评分比例：14%</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(dependencyUrgencyWeights, 'dependency_urgency_weight')}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="estimated_time_weight">
          <Card className="bg-slate-800 border-slate-700">
            <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
              <CardTitle className="text-sm font-medium text-white">预估时间权重配置</CardTitle>
              <Button onClick={() => openCreateDialog('estimated_time_weight')} className="bg-blue-600 hover:bg-blue-700 h-8 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                添加预估时间权重
              </Button>
            </CardHeader>
            <div className="px-4 pb-2">
              <p className="text-xs text-slate-400">
                <span className="text-blue-400 font-medium">计算逻辑：</span>
                预估时间越短，权重越高，越优先处理。0-60分钟=99分，60-120分钟=70分，120-240分钟=50分，240-480分钟=30分，&gt;480分钟=10分。
                <span className="text-slate-500">AI评分比例：5%</span>
              </p>
            </div>
            <CardContent className="px-4 pb-4">{renderTable(estimatedTimeWeights, 'estimated_time_weight')}</CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* 创建/编辑对话框 */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="bg-slate-800 border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-white">
              {currentType === 'user' ? '编辑用户权重' : (editItem ? '编辑' : '添加')}{currentType === 'brand' ? '品牌' : currentType === 'platform' ? '平台' : currentType === 'department' ? '部门' : currentType === 'priority_weight' ? '优先级' : currentType === 'fixed_date_weight' ? '固定日期权重' : currentType === 'completion_date_weight' ? '完成日期权重' : currentType === 'task_cycle_weight' ? '任务周期权重' : currentType === 'delay_weight' ? '延误权重' : currentType === 'retention_date_weight' ? '滞留日期权重' : currentType === 'dependency_urgency_weight' ? '依赖紧急度权重' : currentType === 'estimated_time_weight' ? '预估时间权重' : currentType === 'user' ? '' : '项目'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {currentType !== 'user' && (
              <>
                <div className="space-y-2">
                  <Label className="text-white">名称 *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="请输入名称"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-white">描述</Label>
                  <Textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="请输入描述（可选）"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
                {currentType === 'project' && (
                  <div className="space-y-2">
                    <Label className="text-white">固定日期</Label>
                    <Input
                      type="date"
                      value={formData.fixed_date}
                      onChange={(e) => setFormData({ ...formData, fixed_date: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                    />
                    <p className="text-xs text-slate-400">设置项目的固定日期，可在工作登记中选择</p>
                  </div>
                )}
              </>
            )}
            {/* 权重配置表专用字段 */}
            {(currentType === 'priority_weight' || currentType === 'fixed_date_weight' || currentType === 'completion_date_weight' || currentType === 'task_cycle_weight' || currentType === 'delay_weight' || currentType === 'retention_date_weight' || currentType === 'dependency_urgency_weight' || currentType === 'estimated_time_weight') && (
              <div className="space-y-2">
                <Label className="text-white">权重值（0-99）*</Label>
                <Input
                  type="number"
                  value={formData.priority_weight}
                  onChange={(e) => {
                    setFormData({ ...formData, priority_weight: e.target.value });
                  }}
                  placeholder="0-99，99最高"
                  min="0"
                  max="99"
                  className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                />
                <p className="text-xs text-slate-400">设置该配置的权重值，用于AI评分计算</p>
              </div>
            )}
            {/* 分钟范围字段（字段名为兼容旧数据库仍保留 hours_*） */}
            {currentType === 'estimated_time_weight' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label className="text-white">起始分钟</Label>
                  <Input
                    type="number"
                    value={formData.hours_from}
                    onChange={(e) => setFormData({ ...formData, hours_from: e.target.value })}
                    placeholder="如：0"
                    step="1"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-white">结束分钟</Label>
                  <Input
                    type="number"
                    value={formData.hours_to}
                    onChange={(e) => setFormData({ ...formData, hours_to: e.target.value })}
                    placeholder="如：60，59940表示无上限"
                    step="1"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}
            {/* 天数范围字段 */}
            {(currentType === 'completion_date_weight' || currentType === 'task_cycle_weight' || currentType === 'delay_weight' || currentType === 'retention_date_weight' || currentType === 'dependency_urgency_weight') && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label className="text-white">起始天数</Label>
                  <Input
                    type="number"
                    value={formData.days_from}
                    onChange={(e) => setFormData({ ...formData, days_from: e.target.value })}
                    placeholder="如：0"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-white">结束天数</Label>
                  <Input
                    type="number"
                    value={formData.days_to}
                    onChange={(e) => setFormData({ ...formData, days_to: e.target.value })}
                    placeholder="如：7"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
                <p className="text-xs text-slate-400 col-span-2">设置天数范围，如：剩余3-7天对应66分</p>
              </div>
            )}
            {/* 其他类型的权重设置区域 */}
            {currentType !== 'user' && currentType !== 'priority_weight' && currentType !== 'fixed_date_weight' && currentType !== 'completion_date_weight' && currentType !== 'task_cycle_weight' && currentType !== 'delay_weight' && currentType !== 'retention_date_weight' && currentType !== 'dependency_urgency_weight' && (
            <div className="space-y-3 border-t border-slate-700 pt-4">
              <h4 className="text-sm font-medium text-white">AI评分权重设置</h4>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label className="text-white text-xs">优先级权重（0-99）</Label>
                  <Input
                    type="number"
                    value={formData.priority_weight}
                    onChange={(e) => setFormData({ ...formData, priority_weight: e.target.value })}
                    placeholder="0-99，99最高"
                    min="0"
                    max="99"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-white text-xs">固定日期权重（0-99）</Label>
                  <Input
                    type="number"
                    value={formData.fixed_date_weight}
                    onChange={(e) => setFormData({ ...formData, fixed_date_weight: e.target.value })}
                    placeholder="0-99，99最高"
                    min="0"
                    max="99"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-white text-xs">先后顺序权重（0-99）</Label>
                  <Input
                    type="number"
                    value={formData.sequence_weight}
                    onChange={(e) => setFormData({ ...formData, sequence_weight: e.target.value })}
                    placeholder="0-99，99最高"
                    min="0"
                    max="99"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-400">权重越高，AI建议时该维度得分越高。留空表示不参与评分。</p>
            </div>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowDialog(false)} className="border-slate-600 text-slate-300 hover:bg-slate-700">
              取消
            </Button>
            <Button onClick={handleCreate} className="bg-blue-600 hover:bg-blue-700">
              {editItem ? '保存' : '创建'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
