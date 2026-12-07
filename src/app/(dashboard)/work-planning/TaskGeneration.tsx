'use client';

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Plus, RefreshCw, Edit2, Trash2, CheckCircle, Clock, AlertCircle, Circle } from 'lucide-react';

interface Task {
  id?: string;
  date: string;
  person: string;
  project: string;
  work: string;
  progress: number;
  status: '未开始' | '进行中' | '已完成' | '已延期';
  actualDate?: string;
  remark?: string;
  source?: 'auto' | 'manual'; // 任务来源：自动生成/手动添加
  assignees?: string[]; // 执行人列表（多选）
}

interface TaskGenerationProps {
  year: number;
  month: number;
  refreshKey?: number; // 刷新触发器，变化时重新加载数据
  autoGenerateKey?: number; // 自动生成触发器，变化时自动生成任务
}

export default function TaskGeneration({ year, month, refreshKey, autoGenerateKey }: TaskGenerationProps) {
  const { session } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [users, setUsers] = useState<any[]>([]); // 用户列表，用于执行人多选
  const [filterKeyword, setFilterKeyword] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterPerson, setFilterPerson] = useState('');
  const [filterProject, setFilterProject] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [newTask, setNewTask] = useState<Partial<Task>>({
    date: '',
    person: '',
    project: '',
    work: '',
    progress: 0,
    status: '未开始',
    assignees: [],
  });

  useEffect(() => {
    loadTasks();
    loadUsers();
  }, [year, month, refreshKey]);

  // 加载用户列表
  const loadUsers = async () => {
    try {
      const response = await fetch('/api/users', {
        headers: {
          'x-session': session?.access_token || '',
        },
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
    } catch (error) {
      console.error('加载用户列表失败:', error);
    }
  };

  const getAssigneeDisplayName = (value: string) => {
    const normalized = String(value || '').trim().toLowerCase();
    const user = users.find((item) =>
      [item.id, item.username, item.display_name, item.email]
        .filter(Boolean)
        .some((candidate) => String(candidate).trim().toLowerCase() === normalized)
    );
    if (user) return user.display_name || user.username;
    return normalized.includes('@') ? '未匹配人员' : value;
  };

  // 静默自动生成任务（当设计安排保存后触发，无弹窗）
  const autoGenerateTasks = async () => {
    try {
      const response = await fetch('/api/tasks/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({ year, month }),
      });
      
      if (response.ok) {
        await loadTasks();
        console.log('自动生成任务成功');
      } else {
        console.warn('自动生成任务失败:', await response.text());
      }
    } catch (error) {
      console.error('自动生成任务异常:', error);
    }
  };

  // 自动生成任务（当设计安排保存后触发）
  useEffect(() => {
    if (autoGenerateKey && autoGenerateKey > 0) {
      autoGenerateTasks();
    }
  }, [autoGenerateKey]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/tasks?year=${year}&month=${month}`, {
        headers: {
          'x-session': session?.access_token || '',
        },
      });
      if (response.ok) {
        const data = await response.json();
        setTasks(data.tasks || []);
      }
    } catch (error) {
      console.error('加载任务失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const generateTasks = async () => {
    if (!confirm(`确认从设计安排表格生成${year}年${month}月的任务？`)) return;
    
    setGenerating(true);
    try {
      const response = await fetch('/api/tasks/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({ year, month }),
      });
      
      if (response.ok) {
        const data = await response.json();
        await loadTasks();
        alert(`成功生成 ${data.count} 个任务`);
      } else {
        alert('生成任务失败');
      }
    } catch (error) {
      console.error('生成任务失败:', error);
      alert('生成任务失败');
    } finally {
      setGenerating(false);
    }
  };

  const addTask = async () => {
    if (adding) return;
    if (!newTask.date || !newTask.person || !newTask.project || !newTask.work) {
      alert('请填写完整信息');
      return;
    }

    try {
      setAdding(true);
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({ ...newTask, source: 'manual' }),
      });
      
      if (response.ok) {
        const data = await response.json();
        const created: Task = {
          id: data.id,
          date: data.date,
          person: data.person,
          project: data.project,
          work: data.work,
          progress: data.progress,
          status: data.status,
          actualDate: data.actual_date,
          remark: data.remark,
          source: data.source,
          assignees: data.assignees || [],
        };
        setTasks(current => [...current, created].sort((a, b) => a.date.localeCompare(b.date)));
        setShowAddModal(false);
        setNewTask({
          date: '',
          person: '',
          project: '',
          work: '',
          progress: 0,
          status: '未开始',
          assignees: [],
        });
      } else {
        const error = await response.json().catch(() => null);
        alert(`添加任务失败：${error?.error || `HTTP ${response.status}`}`);
      }
    } catch (error) {
      console.error('添加任务失败:', error);
      alert('添加任务失败，请检查网络连接');
    } finally {
      setAdding(false);
    }
  };

  const updateTask = async (task: Task) => {
    console.log('更新任务:', task);
    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify(task),
      });
      
      console.log('更新响应:', response.status);
      
      if (response.ok) {
        await loadTasks();
        setShowEditModal(false);
        setEditingTask(null);
      } else {
        const error = await response.json();
        console.error('更新失败:', error);
        alert('更新失败：' + error.error);
      }
    } catch (error) {
      console.error('更新任务异常:', error);
      alert('更新异常');
    }
  };

  const updateTaskInline = async (taskId: string, task: Task) => {
    console.log('行内更新任务:', taskId, task);
    console.log('更新前 tasks:', tasks);
    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify(task),
      });
      
      if (response.ok) {
        // 更新前端状态
        const newTasks = tasks.map(t => t.id === taskId ? task : t);
        console.log('更新后 tasks:', newTasks);
        setTasks(newTasks);
      } else {
        const error = await response.json();
        console.error('更新失败:', error);
      }
    } catch (error) {
      console.error('更新任务异常:', error);
    }
  };

  const saveTasks = async () => {
    try {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      
      // 自动同步符合条件的任务到视觉安排
      for (const task of tasks) {
        // 判断是否需要同步：未完成、已延期、或日期等于当天
        const isUncompleted = task.status === '未开始' || task.status === '进行中';
        const isOverdue = task.status === '已延期';
        const isToday = task.date === todayStr;
        
        if (isUncompleted || isOverdue || isToday) {
          // 同步到视觉安排
          const response = await fetch('/api/visual-arrangements/sync-task', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-session': session?.access_token || '',
            },
            body: JSON.stringify({
              year,
              month,
              task: {
                date: task.date,
                person: task.person,
                project: task.project,
                work: task.work,
                status: task.status,
                assignees: task.assignees || [],
              },
            }),
          });
          
          if (!response.ok) {
            console.error(`同步任务失败：${task.person}-${task.project}-${task.work}`);
          }
        }
      }
      
      alert('保存成功！已自动同步符合条件的任务到视觉安排');
      await loadTasks();
    } catch (error) {
      console.error('保存任务失败:', error);
      alert('保存失败');
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!confirm('确认删除此任务？')) return;
    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'DELETE',
        headers: {
          'x-session': session?.access_token || '',
        },
      });
      if (response.ok) {
        await loadTasks();
      }
    } catch (error) {
      console.error('删除任务失败:', error);
    }
  };

  const syncToVisualArrangement = async (task: Task) => {
    try {
      const response = await fetch('/api/visual-arrangements/sync-task', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({
          year,
          month,
          task: {
            date: task.date,
            person: task.person,
            project: task.project,
            work: task.work,
            status: task.status,
            assignees: task.assignees || [],
          },
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        alert('同步成功');
      } else if (data.notFound) {
        alert(data.message || '没有找到对应工作');
      } else {
        alert(`同步失败：${data.error || '未知错误'}`);
      }
    } catch (error) {
      console.error('同步任务失败:', error);
      alert('同步失败');
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case '已完成': return <CheckCircle className="w-3 h-3 text-green-400" />;
      case '进行中': return <Clock className="w-3 h-3 text-blue-400" />;
      case '已延期': return <AlertCircle className="w-3 h-3 text-red-400" />;
      default: return <Circle className="w-3 h-3 text-gray-400" />;
    }
  };

  const personOptions = useMemo(
    () => Array.from(new Set(tasks.map((task) => task.person).filter(Boolean))).sort(),
    [tasks]
  );

  const projectOptions = useMemo(
    () => Array.from(new Set(tasks.map((task) => task.project).filter(Boolean))).sort(),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const keyword = filterKeyword.trim().toLowerCase();

    return tasks.filter((task) => {
      const taskDate = task.date.split(' ')[0];
      const searchableText = [
        task.date,
        task.person,
        task.project,
        task.work,
        task.remark,
        ...(task.assignees || []).map(getAssigneeDisplayName),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return (
        (!keyword || searchableText.includes(keyword)) &&
        (!filterDate || taskDate === filterDate) &&
        (!filterPerson || task.person === filterPerson) &&
        (!filterProject || task.project === filterProject) &&
        (!filterStatus || task.status === filterStatus)
      );
    });
  }, [tasks, users, filterKeyword, filterDate, filterPerson, filterProject, filterStatus]);

  const hasActiveFilters = Boolean(
    filterKeyword || filterDate || filterPerson || filterProject || filterStatus
  );

  const clearFilters = () => {
    setFilterKeyword('');
    setFilterDate('');
    setFilterPerson('');
    setFilterProject('');
    setFilterStatus('');
  };

  return (
    <div className="bg-gray-800 rounded-lg shadow-sm border border-gray-700 overflow-hidden h-full flex flex-col">
      {/* 标题栏 */}
      <div className="bg-gray-700 px-3 py-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">任务生成</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-2 py-1 text-xs rounded bg-green-600 hover:bg-green-700 text-white transition flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
            手动添加
          </button>
          <button
            onClick={saveTasks}
            className="px-2 py-1 text-xs rounded bg-yellow-600 hover:bg-yellow-700 text-white transition flex items-center gap-1"
          >
            保存
          </button>
          <button
            onClick={loadTasks}
            className="px-2 py-1 text-xs rounded bg-blue-600 hover:bg-blue-700 text-white transition flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            刷新
          </button>
        </div>
      </div>

      {/* 规则说明 */}
      <div className="bg-gray-750 px-3 py-2 border-b border-gray-700">
        <div className="text-[10px] text-gray-400 space-y-0.5">
          <p><span className="text-blue-400">自动生成：</span>从设计安排表格读取数据，格式：负责人 - 项目（从单元格）+ 具体工作（从第三列）</p>
          <p><span className="text-green-400">手动编辑：</span>进度、状态、实际完成日期、备注均为手动填写</p>
          <p><span className="text-yellow-400">合并单元格：</span>跨越多天时只按合并块的起始日期生成一个任务</p>
          <p><span className="text-purple-400">自动同步：</span>保存时自动同步未完成、已延期、当天的任务到视觉安排</p>
        </div>
      </div>

      {/* 筛选栏 */}
      <div className="bg-gray-800 px-3 py-2 border-b border-gray-700 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={filterKeyword}
          onChange={(e) => setFilterKeyword(e.target.value)}
          className="min-w-[180px] flex-1 bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
          placeholder="搜索任务号、姓名、项目、工作内容或执行人"
        />
        <input
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600"
          title="按日期筛选"
        />
        <select
          value={filterPerson}
          onChange={(e) => setFilterPerson(e.target.value)}
          className="bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600"
        >
          <option value="">全部姓名</option>
          {personOptions.map((person) => <option key={person} value={person}>{person}</option>)}
        </select>
        <select
          value={filterProject}
          onChange={(e) => setFilterProject(e.target.value)}
          className="bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600"
        >
          <option value="">全部项目</option>
          {projectOptions.map((project) => <option key={project} value={project}>{project}</option>)}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600"
        >
          <option value="">全部状态</option>
          <option value="未开始">未开始</option>
          <option value="进行中">进行中</option>
          <option value="已完成">已完成</option>
          <option value="已延期">已延期</option>
        </select>
        <span className="text-[10px] text-gray-400 whitespace-nowrap">
          显示 {filteredTasks.length} / {tasks.length}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="px-2 py-1.5 text-xs rounded bg-gray-600 hover:bg-gray-500 text-white transition"
          >
            清除筛选
          </button>
        )}
      </div>

      {/* 任务列表 */}
      <div className="flex-1 overflow-y-auto">
        {tasks.length === 0 ? (
          <div className="text-center text-gray-400 text-xs py-8">
            <p className="mb-2">暂无任务，点击"自动生成"或"手动添加"</p>
            <div className="bg-gray-750 rounded p-2 mt-3 text-left">
              <p className="text-[10px] text-gray-500 mb-1">自动生成格式说明：</p>
              <p className="text-[10px] text-blue-400">姓名-项目-具体工作</p>
              <p className="text-[10px] text-gray-500 mt-1">示例：昕 - 梦游仙境 - 详情</p>
            </div>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="text-center text-gray-400 text-xs py-8">
            没有符合当前筛选条件的任务
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-700 text-white sticky top-0">
                <tr>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">任务号</th>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">日期</th>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">姓名</th>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">项目</th>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">具体工作</th>
                  <th className="px-2 py-1.5 text-center border-b border-gray-600">进度</th>
                  <th className="px-2 py-1.5 text-center border-b border-gray-600">状态</th>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">执行人</th>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">实际完成日期</th>
                  <th className="px-2 py-1.5 text-left border-b border-gray-600">备注</th>
                  <th className="px-2 py-1.5 text-center border-b border-gray-600">操作</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((task) => {
                  // 格式化日期为"9 月 1 日"
                  const dateMatch = task.date.match(/(\d{4})-(\d{2})-(\d{2})/);
                  const shortDate = dateMatch ? `${parseInt(dateMatch[2])}月${parseInt(dateMatch[3])}日` : task.date;
                  // 格式化完整日期为"2026 年 9 月 1 日"
                  const fullDate = dateMatch ? `${dateMatch[1]}年${parseInt(dateMatch[2])}月${parseInt(dateMatch[3])}日` : task.date;
                  // 任务号：2026 年 9 月 1 日 - 馒头 - 梦游仙境 - 文案策划
                  const taskNumber = `${fullDate}-${task.person}-${task.project}${task.work ? '-' + task.work : ''}`;
                  
                  return (
                    <tr key={task.id} className="border-b border-gray-700 hover:bg-gray-750">
                      <td className={`px-2 py-1.5 font-medium ${
                        task.status === '已完成' ? 'text-red-500' : 'text-blue-400'
                      }`} style={task.status === '已完成' ? { color: '#dc2626' } : {}}>{taskNumber}</td>
                      <td className="px-2 py-1.5 text-gray-300">{shortDate}</td>
                      <td className="px-2 py-1.5 text-white font-medium">{task.person}</td>
                      <td className="px-2 py-1.5 text-gray-300">{task.project}</td>
                      <td className="px-2 py-1.5 text-gray-300">{task.work}</td>
                      <td className="px-2 py-1.5 text-center">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={task.progress}
                          onChange={(e) => {
                            const newProgress = parseInt(e.target.value) || 0;
                            updateTaskInline(task.id!, { ...task, progress: newProgress });
                          }}
                          className="w-12 bg-gray-700 text-white text-xs px-1 py-0.5 rounded border border-gray-600 text-center"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-center relative">
                        <select
                          value={task.status}
                          onChange={(e) => {
                            updateTaskInline(task.id!, { ...task, status: e.target.value as any });
                          }}
                          className={`bg-gray-700 text-xs px-1 py-0.5 rounded border border-gray-600 relative z-10 ${
                            task.status === '已完成' ? 'text-red-700 font-semibold' : 'text-white'
                          }`}
                          style={{ minWidth: '60px' }}
                        >
                          <option value="未开始">未开始</option>
                          <option value="进行中">进行中</option>
                          <option value="已完成">已完成</option>
                          <option value="已延期">已延期</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {(task.assignees || []).map((assignee) => (
                            <span
                              key={assignee}
                              className="px-1.5 py-0.5 bg-blue-600/20 text-blue-400 text-[10px] rounded border border-blue-600/30 cursor-pointer hover:bg-red-600/20 hover:text-red-400 hover:border-red-600/30"
                              onClick={() => {
                                const newAssignees = (task.assignees || []).filter(a => a !== assignee);
                                updateTaskInline(task.id!, { ...task, assignees: newAssignees });
                              }}
                              title="点击删除"
                            >
                              {getAssigneeDisplayName(assignee)} ×
                            </span>
                          ))}
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) {
                                const newAssignees = [...(task.assignees || []), e.target.value];
                                updateTaskInline(task.id!, { ...task, assignees: newAssignees });
                                e.target.value = '';
                              }
                            }}
                            className="bg-gray-700 hover:bg-gray-600 text-gray-400 text-[10px] rounded border border-gray-600 px-1 py-0.5"
                          >
                            <option value="">+ 添加</option>
                            {users.map((user) => (
                              <option key={user.username} value={user.username}>
                                {user.display_name || user.username}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="date"
                          value={task.actualDate || ''}
                          onChange={(e) => {
                            updateTaskInline(task.id!, { ...task, actualDate: e.target.value });
                          }}
                          className="w-full bg-gray-700 text-white text-xs px-1 py-0.5 rounded border border-gray-600"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={task.remark || ''}
                          onChange={(e) => {
                            updateTaskInline(task.id!, { ...task, remark: e.target.value });
                          }}
                          className="w-full bg-gray-700 text-white text-xs px-1 py-0.5 rounded border border-gray-600"
                          placeholder="备注"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => syncToVisualArrangement(task)}
                            className="text-blue-400 hover:text-blue-300"
                            title="同步到视觉安排"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => deleteTask(task.id!)}
                            className="text-red-400 hover:text-red-300"
                            title="删除"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 添加任务弹窗 */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-lg p-4 max-w-md w-full mx-4 border border-gray-700">
            <h3 className="text-sm font-semibold text-white mb-3">手动添加任务</h3>
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400">日期</label>
                  <input
                    type="date"
                    value={newTask.date}
                    onChange={(e) => setNewTask({ ...newTask, date: e.target.value })}
                    className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400">负责人</label>
                  <input
                    type="text"
                    value={newTask.person}
                    onChange={(e) => setNewTask({ ...newTask, person: e.target.value })}
                    className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                    placeholder="姓名"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-gray-400">项目</label>
                <input
                  type="text"
                  value={newTask.project}
                  onChange={(e) => setNewTask({ ...newTask, project: e.target.value })}
                  className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                  placeholder="项目名称"
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-400">具体工作</label>
                <input
                  type="text"
                  value={newTask.work}
                  onChange={(e) => setNewTask({ ...newTask, work: e.target.value })}
                  className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                  placeholder="工作内容"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-3 py-1.5 text-xs rounded bg-gray-700 hover:bg-gray-600 text-white transition"
              >
                取消
              </button>
              <button
                disabled={adding}
                onClick={addTask}
                className="px-3 py-1.5 text-xs rounded bg-green-600 hover:bg-green-700 text-white transition"
              >
                {adding ? '添加中...' : '添加'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 编辑任务弹窗 */}
      {showEditModal && editingTask && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-lg p-4 max-w-md w-full mx-4 border border-gray-700">
            <h3 className="text-sm font-semibold text-white mb-3">编辑任务</h3>
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400">进度 (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={editingTask.progress}
                    onChange={(e) => setEditingTask({ ...editingTask, progress: parseInt(e.target.value) || 0 })}
                    className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400">状态</label>
                  <select
                    value={editingTask.status}
                    onChange={(e) => setEditingTask({ ...editingTask, status: e.target.value as any })}
                    className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                  >
                    <option value="未开始">未开始</option>
                    <option value="进行中">进行中</option>
                    <option value="已完成">已完成</option>
                    <option value="已延期">已延期</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[10px] text-gray-400">实际完成日期</label>
                <input
                  type="date"
                  value={editingTask.actualDate || ''}
                  onChange={(e) => setEditingTask({ ...editingTask, actualDate: e.target.value })}
                  className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-400">备注</label>
                <textarea
                  value={editingTask.remark || ''}
                  onChange={(e) => setEditingTask({ ...editingTask, remark: e.target.value })}
                  className="w-full bg-gray-700 text-white text-xs px-2 py-1.5 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
                  rows={2}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <button
                onClick={() => { setShowEditModal(false); setEditingTask(null); }}
                className="px-3 py-1.5 text-xs rounded bg-gray-700 hover:bg-gray-600 text-white transition"
              >
                取消
              </button>
              <button
                onClick={() => updateTask(editingTask)}
                className="px-3 py-1.5 text-xs rounded bg-blue-600 hover:bg-blue-700 text-white transition"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
