'use client';

import { EstimatedDurationInput } from '@/components/estimated-duration-input';
import { fixedWorkCalendar, isFixedWorkDue } from '@/lib/fixed-work-calendar';

import { Fragment, useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PersonBadge, PersonBadgeList, splitPersonNames } from '@/components/ui/person-badge';
import { getTaxonomyBadgeStyle } from '@/components/ui/taxonomy-badge';
import { Plus, Trash2, Save, ArrowUpDown, Download, ChevronDown, ChevronRight, ArrowUp, ArrowDown, GripVertical, ListTree } from 'lucide-react';

interface FixedWorkSubtask {
  id: string;
  task_name: string;
  work_content: string;
  executor: string;
  duration: string;
  status: string;
  actual_completion_date: string;
  actual_completion_dates: string[];
  day: string;
  reminder_date: string;
  status_date?: string;
  last_day_status?: string;
  history?: Array<{ day: string; status: string; completionDates?: string[] }>;
  notes: string;
}

interface FixedWorkRow {
  id: string;
  project: string;
  brand: string;
  platform: string;
  task_name: string;
  work_content: string;
  frequency: string;
  day: string;
  reminder_date: string;
  status: string;
  status_week?: string;
  last_week_key?: string;
  last_week_status?: string;
  weekly_history?: Array<{ week: string; status: string }>;
  actual_completion_dates?: string[];
  actual_completion_date?: string;
  assigner: string;
  executor: string;
  duration: string; // 所需时间，单位为分钟
  notes: string;
  sort_order?: number;
  subtasks?: FixedWorkSubtask[];
}

interface WorkDataItem {
  id: string;
  name: string;
  username?: string;
  display_name?: string;
}

const normalizeCompletionDates = (...values: unknown[]) => [...new Set(values
  .flatMap(value => Array.isArray(value) ? value : [value])
  .map(value => String(value || '').trim())
  .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort();

export default function FixedWorkPage() {
  const { session } = useAuth();
  const pathname = usePathname();
  const isMeetingRegister = pathname === '/meeting-register';
  const isDailyWork = pathname === '/daily-work';
  const isMonthlyWork = pathname === '/monthly-work';
  const cycle = isDailyWork ? 'daily' : isMonthlyWork ? 'monthly' : 'weekly';
  const dateOptions = isDailyWork ? ['每天'] : isMonthlyWork ? Array.from({ length: 31 }, (_, i) => String(i + 1) + '号') : ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
  const apiEndpoint = isMeetingRegister ? '/api/meeting-register' : '/api/fixed-work';
  const moduleTitle = isMeetingRegister ? '会议登记' : isDailyWork ? '每日工作' : isMonthlyWork ? '每月工作' : '每周固定';
  
  // 筛选条件
  const [filters, setFilters] = useState({
    project: '',
    brand: '',
    platform: '',
    status: '',
    executor: '',
    task_name: '',
    work_content: '',
    day: '',
    reminder_date: '',
    assigner: '',
    notes: '',
  });
  
  // 显示筛选面板
  const [showFilters, setShowFilters] = useState(false);
  
  // 批量删除选中项
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // 工作资料数据
  const [projects, setProjects] = useState<WorkDataItem[]>([]);
  const [brands, setBrands] = useState<WorkDataItem[]>([]);
  const [platforms, setPlatforms] = useState<WorkDataItem[]>([]);
  const [departments, setDepartments] = useState<WorkDataItem[]>([]);
  const [people, setPeople] = useState<WorkDataItem[]>([]);
  
  // 表格数据
  const [rows, setRows] = useState<FixedWorkRow[]>([]);
  const [loadedIds, setLoadedIds] = useState<string[]>([]);
  const saveInFlight = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [sortField, setSortField] = useState<'day' | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [expandedSubtasks, setExpandedSubtasks] = useState<Set<string>>(new Set());
  const [openSubtaskExecutorId, setOpenSubtaskExecutorId] = useState<string | null>(null);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  
  // 分页状态
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  
  // 统计数据
  const [stats, setStats] = useState({
    total: 0,
    completed: 0,
    inProgress: 0,
    delayed: 0,
    completionRate: 0,
  });

  useEffect(() => {
    // 获取工作资料数据
    const fetchWorkData = async () => {
      try {
        const res = await fetch('/api/work-data', {
          headers: { 'x-session': session?.access_token || '' },
        });
        if (res.ok) {
          const data = await res.json();
          setProjects(data.projects || []);
          setBrands(data.brands || []);
          setPlatforms(data.platforms || []);
          setDepartments(data.departments || []);
          setPeople(data.users || []);
        }
      } catch (error) {
        console.error('获取工作资料失败:', error);
      }
    };
    fetchWorkData();
  }, [session]);

  useEffect(() => {
    // 获取固定工作数据
    const fetchFixedWork = async () => {
      try {
        const params = new URLSearchParams(); if (!isMeetingRegister) params.set('cycle', cycle);
        if (filters.project) params.set('project', filters.project);
        
        const res = await fetch(`${apiEndpoint}?${params}`, {
          headers: { 'x-session': session?.access_token || '' },
        });
        
        if (res.ok) {
          const data = await res.json();
          
          if (data.data && data.data.length > 0) {
            setRows(data.data);
            setLoadedIds(data.data.map((row: FixedWorkRow) => row.id));
          } else {
            // 数据库中没有数据，清空列表（不使用默认测试数据）
            setRows([]);
            setLoadedIds([]);
          }
        } else {
          console.error('API 请求失败，状态码:', res.status);
        }
      } catch (error) {
        console.error('获取固定工作失败:', error);
      }
    };
    fetchFixedWork();
  }, [session, filters.project, apiEndpoint, cycle, isMeetingRegister]);

  useEffect(() => {
    // 计算统计数据
    const total = rows.length;
    const completed = rows.filter(r => r.status === '已完成').length;
    const inProgress = rows.filter(r => r.status === '进行中' || r.status === '正常').length;
    const delayed = rows.filter(r => r.status === '延期').length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    
    setStats({ total, completed, inProgress, delayed, completionRate });
  }, [rows]);

  // 计算图表数据（同时返回次数和时间）
  const getExecutorStats = () => {
    const countStats: Record<string, number> = {};
    const durationStats: Record<string, number> = {};
    rows.forEach(row => {
      if (row.executor) {
        const executors = row.executor.split(',').map(e => e.trim()).filter(e => e);
        const duration = parseFloat(row.duration) || 0;
        executors.forEach(executor => {
          countStats[executor] = (countStats[executor] || 0) + 1;
          durationStats[executor] = (durationStats[executor] || 0) + duration;
        });
      }
    });
    return Object.entries(countStats)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => [name, count, durationStats[name] || 0] as [string, number, number]);
  };

  const getTaskNameStats = () => {
    const countStats: Record<string, number> = {};
    const durationStats: Record<string, number> = {};
    rows.forEach(row => {
      if (row.task_name) {
        const duration = parseFloat(row.duration) || 0;
        countStats[row.task_name] = (countStats[row.task_name] || 0) + 1;
        durationStats[row.task_name] = (durationStats[row.task_name] || 0) + duration;
      }
    });
    return Object.entries(countStats)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => [name, count, durationStats[name] || 0] as [string, number, number]);
  };

  const getDayStats = () => {
    const countStats: Record<string, number> = {};
    const durationStats: Record<string, number> = {};
    rows.forEach(row => {
      if (row.day) {
        const duration = parseFloat(row.duration) || 0;
        countStats[row.day] = (countStats[row.day] || 0) + 1;
        durationStats[row.day] = (durationStats[row.day] || 0) + duration;
      }
    });
    const dayOrder = dateOptions;
    return Object.entries(countStats)
      .sort((a, b) => dayOrder.indexOf(a[0]) - dayOrder.indexOf(b[0]))
      .map(([day, count]) => [day, count, durationStats[day] || 0] as [string, number, number]);
  };

  const getProjectStats = () => {
    const countStats: Record<string, number> = {};
    const durationStats: Record<string, number> = {};
    rows.forEach(row => {
      if (row.project) {
        const duration = parseFloat(row.duration) || 0;
        countStats[row.project] = (countStats[row.project] || 0) + 1;
        durationStats[row.project] = (durationStats[row.project] || 0) + duration;
      }
    });
    return Object.entries(countStats)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => [name, count, durationStats[name] || 0] as [string, number, number]);
  };

  // 获取今天的统计数据
  const getTodayStats = () => {
    const dayOrder = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const today = new Date();
    const todayDay = isDailyWork ? '每天' : isMonthlyWork ? String(fixedWorkCalendar(today).day) + '号' : dayOrder[today.getDay()]; // 获取今天是星期几
    
    // 筛选出 reminder_date 是今天的任务
    const todayTasks = rows.filter(row => isDailyWork || isMonthlyWork ? isFixedWorkDue(row, today) : row.reminder_date === todayDay);
    
    // 统计已完成的任务
    const completedTasks = todayTasks.filter(row => row.status === '已完成');
    
    // 统计剩余的任务（未完成）
    const remainingTasks = todayTasks.filter(row => row.status !== '已完成' && row.status !== '取消');
    
    // 计算预估剩余工作时间（剩余任务的总用时）
    const remainingDuration = remainingTasks.reduce((sum, row) => {
      return sum + (parseFloat(row.duration) || 0);
    }, 0);
    
    return {
      todayDay,
      totalToday: todayTasks.length,
      completed: completedTasks.length,
      remaining: remainingTasks.length,
      remainingDuration: remainingDuration.toFixed(1),
    };
  };

  // 执行人次数统计（按星期）
  const getExecutorDayCountStats = () => {
    const days = dateOptions;
    const executorStats: Record<string, Record<string, number>> = {};
    
    rows.forEach(row => {
      if (row.executor && row.day) {
        const executors = row.executor.split(',').map(e => e.trim()).filter(e => e);
        executors.forEach(executor => {
          if (!executorStats[executor]) {
            executorStats[executor] = {};
            days.forEach(day => { executorStats[executor][day] = 0; });
          }
          executorStats[executor][row.day] = (executorStats[executor][row.day] || 0) + 1;
        });
      }
    });

    return Object.entries(executorStats)
      .sort((a, b) => {
        const totalA = Object.values(a[1]).reduce((sum, v) => sum + v, 0);
        const totalB = Object.values(b[1]).reduce((sum, v) => sum + v, 0);
        return totalB - totalA;
      });
  };

  // 执行人用时统计（按星期）
  const getExecutorDayDurationStats = () => {
    const days = dateOptions;
    const executorStats: Record<string, Record<string, number>> = {};
    
    rows.forEach(row => {
      if (row.executor && row.day && row.duration) {
        const duration = parseFloat(row.duration) || 0;
        const executors = row.executor.split(',').map(e => e.trim()).filter(e => e);
        executors.forEach(executor => {
          if (!executorStats[executor]) {
            executorStats[executor] = {};
            days.forEach(day => { executorStats[executor][day] = 0; });
          }
          executorStats[executor][row.day] = (executorStats[executor][row.day] || 0) + duration;
        });
      }
    });

    return Object.entries(executorStats)
      .sort((a, b) => {
        const totalA = Object.values(a[1]).reduce((sum, v) => sum + v, 0);
        const totalB = Object.values(b[1]).reduce((sum, v) => sum + v, 0);
        return totalB - totalA;
      });
  };

  const addRow = () => {
    const newRow = { id: Date.now().toString(), project: '', brand: '', platform: '', task_name: '新任务', work_content: '', frequency: isDailyWork ? '每日' : isMonthlyWork ? '每月' : '每周', day: isDailyWork ? '每天' : isMonthlyWork ? '1号' : '星期一', reminder_date: isDailyWork ? '每天' : '', status: '正常', actual_completion_dates: [], actual_completion_date: '', assigner: '', executor: '', duration: '', notes: '' };
    const newRows = [...rows, newRow];
    setRows(newRows);
    
    // 计算新行在哪一页，并跳转到该页
    const newTotalPages = Math.ceil(newRows.length / pageSize);
    setCurrentPage(newTotalPages);
  };

  const deleteRow = (id: string) => {
    if (confirm('确定要删除这一行吗？删除后需要点击"保存数据"按钮才会生效。')) {
      setRows(rows.filter((r) => r.id !== id));
      setSelectedIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === rows.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map(row => row.id)));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const batchDelete = () => {
    if (selectedIds.size === 0) {
      alert('请先选择要删除的行');
      return;
    }
    if (confirm(`确定要删除选中的 ${selectedIds.size} 行吗？删除后需要点击"保存数据"按钮才会生效。`)) {
      setRows(rows.filter((r) => !selectedIds.has(r.id)));
      setSelectedIds(new Set());
    }
  };

  const updateRow = <K extends keyof FixedWorkRow,>(id: string, field: K, value: FixedWorkRow[K]) => {
    setRows(currentRows => currentRows.map((r) => {
      if (r.id !== id) return r;
      const scheduleChanged = (field === 'day' || field === 'reminder_date') && r[field] !== value;
      return { ...r, [field]: value, ...(scheduleChanged ? { status: '正常' } : {}) };
    }));
  };

  const moveRow = (id: string, direction: -1 | 1) => {
    const visibleIds = filteredRows.map(row => row.id);
    const visibleIndex = visibleIds.indexOf(id);
    const swapId = visibleIds[visibleIndex + direction];
    if (!swapId) return;
    setSortField(null);
    setRows(currentRows => {
      const next = [...currentRows];
      const from = next.findIndex(row => row.id === id);
      const to = next.findIndex(row => row.id === swapId);
      if (from < 0 || to < 0) return currentRows;
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  };

  const dropRow = (targetId: string) => {
    if (!draggingRowId || draggingRowId === targetId) return setDraggingRowId(null);
    setSortField(null);
    setRows(currentRows => {
      const next = [...currentRows];
      const from = next.findIndex(row => row.id === draggingRowId);
      const to = next.findIndex(row => row.id === targetId);
      if (from < 0 || to < 0) return currentRows;
      const [dragged] = next.splice(from, 1);
      next.splice(to, 0, dragged);
      return next;
    });
    setDraggingRowId(null);
  };

  const toggleSubtasks = (rowId: string) => {
    setExpandedSubtasks(current => {
      const next = new Set(current);
      if (next.has(rowId)) next.delete(rowId); else next.add(rowId);
      return next;
    });
  };

  const addSubtask = (rowId: string) => {
    const subtask: FixedWorkSubtask = {
      id: `subtask-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      task_name: '新子任务',
      work_content: '',
      executor: '',
      duration: '',
      status: '未开始',
      actual_completion_date: '',
      actual_completion_dates: [],
      day: '每天',
      reminder_date: '每天',
      last_day_status: '未记录',
      history: [],
      notes: '',
    };
    setRows(currentRows => currentRows.map(row => row.id === rowId
      ? { ...row, subtasks: [...(row.subtasks || []), subtask] }
      : row));
    setExpandedSubtasks(current => new Set(current).add(rowId));
  };

  const updateSubtask = <K extends keyof FixedWorkSubtask,>(rowId: string, subtaskId: string, field: K, value: FixedWorkSubtask[K]) => {
    setRows(currentRows => currentRows.map(row => row.id === rowId
      ? { ...row, subtasks: (row.subtasks || []).map(subtask => subtask.id === subtaskId ? { ...subtask, [field]: value } : subtask) }
      : row));
  };

  const deleteSubtask = (rowId: string, subtaskId: string) => {
    if (!confirm('确定要删除这个子任务吗？删除后请点击“保存数据”。')) return;
    setRows(currentRows => currentRows.map(row => row.id === rowId
      ? { ...row, subtasks: (row.subtasks || []).filter(subtask => subtask.id !== subtaskId) }
      : row));
  };

  const moveSubtask = (rowId: string, subtaskId: string, direction: -1 | 1) => {
    setRows(currentRows => currentRows.map(row => {
      if (row.id !== rowId) return row;
      const subtasks = [...(row.subtasks || [])];
      const from = subtasks.findIndex(subtask => subtask.id === subtaskId);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= subtasks.length) return row;
      [subtasks[from], subtasks[to]] = [subtasks[to], subtasks[from]];
      return { ...row, subtasks };
    }));
  };

  const dayOrder = dateOptions;

  const handleSort = () => {
    if (sortField !== 'day') {
      setSortField('day');
      setSortOrder('asc');
    } else {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    }
  };

  // 检测重复项（基于项目、品牌、平台、任务名称、工作内容、固定日期）
  const getDuplicateKey = (row: FixedWorkRow) => {
    return `${row.project}|${row.brand}|${row.platform}|${row.task_name}|${row.work_content}|${row.day}`;
  };

  const duplicateMap = rows.reduce((acc, row) => {
    const key = getDuplicateKey(row);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const isDuplicate = (row: FixedWorkRow) => {
    const key = getDuplicateKey(row);
    return duplicateMap[key] > 1;
  };

  // 筛选后的数据
  const filteredRows = rows.filter(row => {
    if (filters.project && !row.project.toLowerCase().includes(filters.project.toLowerCase())) return false;
    if (filters.brand && !row.brand.toLowerCase().includes(filters.brand.toLowerCase())) return false;
    if (filters.platform && !row.platform.toLowerCase().includes(filters.platform.toLowerCase())) return false;
    if (filters.status && row.status !== filters.status) return false;
    if (filters.executor && !row.executor.toLowerCase().includes(filters.executor.toLowerCase())) return false;
    if (filters.task_name && !row.task_name.toLowerCase().includes(filters.task_name.toLowerCase())) return false;
    if (filters.work_content && !row.work_content.toLowerCase().includes(filters.work_content.toLowerCase())) return false;
    if (filters.day && row.day !== filters.day) return false;
    if (filters.reminder_date && !row.reminder_date.includes(filters.reminder_date)) return false;
    if (filters.assigner && !row.assigner.toLowerCase().includes(filters.assigner.toLowerCase())) return false;
    if (filters.notes && !row.notes.toLowerCase().includes(filters.notes.toLowerCase())) return false;
    return true;
  });


  const sortedRows = [...filteredRows].sort((a, b) => {
    if (sortField === 'day') {
      const dayA = dayOrder.indexOf(a.day);
      const dayB = dayOrder.indexOf(b.day);
      if (sortOrder === 'asc') {
        return dayA - dayB;
      } else {
        return dayB - dayA;
      }
    }
    return 0;
  });

  // 分页计算
  const totalPages = Math.ceil(sortedRows.length / pageSize);
  const paginatedRows = sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);


  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  const handleSave = async () => {
    if (saveInFlight.current) return;
    if (rows.some(row => row.duration && row.duration !== '时长不确定' && (!Number.isFinite(Number(row.duration)) || Number(row.duration) <= 0))) {
      alert('请输入大于 0 的分钟数，或选择时长不确定');
      return;
    }
    if (rows.some(row => (row.subtasks || []).some(subtask => subtask.duration && subtask.duration !== '时长不确定' && (!Number.isFinite(Number(subtask.duration)) || Number(subtask.duration) <= 0)))) {
      alert('子任务请输入大于 0 的分钟数，或选择时长不确定');
      return;
    }
    if (rows.some(row => (row.subtasks || []).some(subtask => subtask.status === '已完成' && !normalizeCompletionDates(subtask.actual_completion_dates, subtask.actual_completion_date).length))) {
      alert('已完成的子任务必须填写实际完成日期');
      return;
    }
    if (!isMeetingRegister && rows.some(row => row.status === '已完成' && !normalizeCompletionDates(row.actual_completion_dates, row.actual_completion_date).length)) {
      alert('已完成的固定工作必须填写实际完成日期');
      return;
    }
    if (isMonthlyWork && rows.some(row => !dateOptions.includes(row.day) || (row.reminder_date && !dateOptions.includes(row.reminder_date)))) {
      alert('请选择每月 1—31 号的固定日期和提醒日期');
      return;
    }
    let saveCommitted = false;
    try {
      saveInFlight.current = true;
      setIsSaving(true);
      
      // 确保所有行的 project 字段使用筛选器的值
      const rowsToSave = rows.map(row => ({
        ...row,
        project: filters.project || row.project,
      }));

      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session?.access_token || '',
        },
        body: JSON.stringify({ rows: rowsToSave, cycle, deletedIds: loadedIds.filter(id => !rowsToSave.some(row => row.id === id)) }),
      });


      if (res.ok) {
        // Adopt the returned database IDs before any refresh; a failed GET must not duplicate new rows on retry.
        const savedResult = await res.json();
        saveCommitted = true;
        if (!isMeetingRegister && Array.isArray(savedResult.data)) {
          setRows(savedResult.data);
          setLoadedIds(savedResult.data.map((row: FixedWorkRow) => row.id));
        }
        alert('保存成功！');
        // 重新加载数据
        const params = new URLSearchParams(); if (!isMeetingRegister) params.set('cycle', cycle);
        if (filters.project) params.set('project', filters.project);
        const fetchRes = await fetch(`${apiEndpoint}?${params}`, {
          headers: { 'x-session': session?.access_token || '' },
        });
        if (fetchRes.ok) {
          const data = await fetchRes.json();
          setRows(data.data || []);
          setLoadedIds((data.data || []).map((row: FixedWorkRow) => row.id));
        }
      } else {
        const data = await res.json();
        if (!isMeetingRegister && Array.isArray(data.data)) {
          setRows(data.data);
          setLoadedIds(prev => [...new Set([...prev, ...data.data.map((row: FixedWorkRow) => row.id)])]);
        }
        console.error('保存失败详情:', data);
        alert(`保存失败：${data.error || '未知错误'}`);
      }
    } catch (error) {
      console.error('保存失败:', error);
      alert(saveCommitted ? '数据已保存，但刷新列表失败，请稍后刷新查看' : '保存失败，请稍后重试');
    } finally {
      saveInFlight.current = false;
      setIsSaving(false);
    }
  };

  const handleExport = () => {
    if (rows.length === 0) {
      alert('没有数据可导出');
      return;
    }

    // CSV 表头
    const headers = ['序号', '项目', '委派人', '品牌', '平台', '任务名称', '工作内容', '执行人', '固定日期', '提醒日期', '状态', '实际完成日期', '所需时间（分钟）', '备注'];

    // 数据行
    const rowsData = rows.map((row, index) => [
      (index + 1).toString(),
      row.project || '',
      row.assigner || '',
      row.brand || '',
      row.platform || '',
      row.task_name || '',
      row.work_content || '',
      row.executor || '',
      row.day || '',
      row.reminder_date || '',
      row.status || '',
      normalizeCompletionDates(row.actual_completion_dates, row.actual_completion_date).join('、'),
      row.duration || '',
      row.notes || '',
    ]);

    // 合并表头和数据
    const csvContent = [
      headers.join(','),
      ...rowsData.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    // 添加 BOM 以支持中文
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    
    // 创建下载链接
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${moduleTitle}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">{moduleTitle}</h1>
          <p className="text-slate-400 mt-1">{isMeetingRegister ? '管理和跟踪周期性会议任务' : isDailyWork ? '管理和跟踪每天重复执行的固定工作任务' : isMonthlyWork ? '管理和跟踪每月固定工作任务；短月按最后一天提醒' : '管理和跟踪每周固定工作任务'}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleExport} variant="outline" className="bg-slate-800 hover:bg-slate-700 text-white border-slate-700">
            <Download className="w-4 h-4 mr-2" />
            导出数据
          </Button>
          {selectedIds.size > 0 && (
            <Button 
              onClick={batchDelete} 
              className="bg-red-600 hover:bg-red-700"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              批量删除 ({selectedIds.size})
            </Button>
          )}
          <Button onClick={handleSave} disabled={isSaving} className="bg-green-600 hover:bg-green-700">
            <Save className="w-4 h-4 mr-2" />
            {isSaving ? '保存中…' : '保存数据'}
          </Button>
        </div>
      </div>

      {/* 统计图表区域 - 占用空间减少30% */}
      {rows.length > 0 && (
        <div className="space-y-2">
          {/* 四个小图表 - 2x2 网格 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {/* 执行人工作量排行 */}
            <Card className="bg-[#1e293b] border-slate-700">
              <CardContent className="px-2.5 pt-2.5 pb-2.5">
                <div className="space-y-1">
                  {getExecutorStats().map(([name, count, duration]) => {
                    const maxCount = getExecutorStats()[0]?.[1] || 1;
                    const percentage = (count / maxCount) * 100;
                    return (
                      <div key={name} className="space-y-0.5">
                        <div className="flex justify-between text-[9px]">
                          <span className="text-slate-300 truncate">{name}</span>
                          <span className="text-slate-400">{count}次 {duration > 0 ? `${duration}分钟` : ''}</span>
                        </div>
                        <div className="h-1 bg-slate-700 rounded-full overflow-hidden flex">
                          <div 
                            className="h-full bg-blue-500 rounded-l-full transition-all"
                            style={{ width: `${percentage}%` }}
                          />
                          {duration > 0 && (
                            <div 
                              className="h-full bg-cyan-400 rounded-r-full transition-all"
                              style={{ width: `${(duration / (getExecutorStats()[0]?.[2] || 1)) * 100}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {getExecutorStats().length === 0 && (
                    <p className="text-slate-500 text-[9px] text-center py-1.5">暂无数据</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 任务名称分布 */}
            <Card className="bg-[#1e293b] border-slate-700">
              <CardContent className="px-2.5 pt-2.5 pb-2.5">
                <div className="space-y-1">
                  {getTaskNameStats().map(([name, count, duration]) => {
                    const maxCount = getTaskNameStats()[0]?.[1] || 1;
                    const percentage = (count / maxCount) * 100;
                    return (
                      <div key={name} className="space-y-0.5">
                        <div className="flex justify-between text-[9px]">
                          <span className="text-slate-300 truncate">{name}</span>
                          <span className="text-slate-400">{count}次 {duration > 0 ? `${duration}分钟` : ''}</span>
                        </div>
                        <div className="h-1 bg-slate-700 rounded-full overflow-hidden flex">
                          <div 
                            className="h-full bg-green-500 rounded-l-full transition-all"
                            style={{ width: `${percentage}%` }}
                          />
                          {duration > 0 && (
                            <div 
                              className="h-full bg-emerald-400 rounded-r-full transition-all"
                              style={{ width: `${(duration / (getTaskNameStats()[0]?.[2] || 1)) * 100}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {getTaskNameStats().length === 0 && (
                    <p className="text-slate-500 text-[9px] text-center py-1.5">暂无数据</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 星期分布 */}
            <Card className="bg-[#1e293b] border-slate-700">
              <CardContent className="px-2.5 pt-2.5 pb-2.5">
                <div className="space-y-1">
                  {getDayStats().map(([day, count, duration]) => {
                    const maxCount = Math.max(...getDayStats().map(([_, c]) => c));
                    const percentage = (count / maxCount) * 100;
                    return (
                      <div key={day} className="space-y-0.5">
                        <div className="flex justify-between text-[9px]">
                          <span className="text-slate-300">{day}</span>
                          <span className="text-slate-400">{count}次 {duration > 0 ? `${duration}分钟` : ''}</span>
                        </div>
                        <div className="h-1 bg-slate-700 rounded-full overflow-hidden flex">
                          <div 
                            className="h-full bg-purple-500 rounded-l-full transition-all"
                            style={{ width: `${percentage}%` }}
                          />
                          {duration > 0 && (
                            <div 
                              className="h-full bg-fuchsia-400 rounded-r-full transition-all"
                              style={{ width: `${(duration / (Math.max(...getDayStats().map(([, , d]) => d)) || 1)) * 100}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {getDayStats().length === 0 && (
                    <p className="text-slate-500 text-[9px] text-center py-1.5">暂无数据</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 项目分布 */}
            <Card className="bg-[#1e293b] border-slate-700">
              <CardContent className="px-2 pt-1.5 pb-1.5">
                <div className="space-y-0.5">
                  {getProjectStats().map(([name, count, duration]) => {
                    const maxCount = getProjectStats()[0]?.[1] || 1;
                    const percentage = (count / maxCount) * 100;
                    return (
                      <div key={name} className="space-y-0">
                        <div className="flex justify-between text-[9px] leading-tight">
                          <span className="text-slate-300 truncate">{name}</span>
                          <span className="text-slate-200 font-medium whitespace-nowrap ml-1">{count}次 {duration > 0 ? `${duration}分钟` : ''}</span>
                        </div>
                        <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden flex">
                          <div 
                            className="h-full bg-orange-500 rounded-l-full transition-all"
                            style={{ width: `${percentage}%` }}
                          />
                          {duration > 0 && (
                            <div 
                              className="h-full bg-amber-400 rounded-r-full transition-all"
                              style={{ width: `${(duration / (getProjectStats()[0]?.[2] || 1)) * 100}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {getProjectStats().length === 0 && (
                    <p className="text-slate-500 text-[8px] text-center py-1">暂无数据</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 执行人统计表格 - 紧凑布局 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {/* 执行人次数统计表 - 矩阵形式：行=人名，列=星期，中间=次数 */}
            <Card className="bg-[#1e293b] border-slate-700">
              <CardContent className="px-1.5 pt-1.5 pb-1.5">
                <div className="overflow-x-auto">
                  <table className="w-full text-[8px] border-collapse">
                    <thead>
                      <tr className="bg-slate-800/80">
                        <th className="text-left text-slate-300 px-1 py-0.5 font-medium border border-slate-700/50">执行人</th>
                        {dateOptions.map(day => (
                          <th key={day} className="text-center text-slate-300 px-1 py-0.5 font-medium border border-slate-700/50">{day}</th>
                        ))}
                        <th className="text-center text-slate-300 px-1 py-0.5 font-medium border border-slate-700/50 bg-red-900/40">合计</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getExecutorDayCountStats().map(([executor, dayCounts]) => {
                        const total = Object.values(dayCounts).reduce((sum, v) => sum + v, 0);
                        return (
                          <tr key={executor} className="hover:bg-slate-800/30">
                            <td className="px-1 py-0.5 border border-slate-700/50"><PersonBadge name={executor} compact /></td>
                            {dateOptions.map(day => (
                              <td key={day} className="text-center px-1 py-0.5 border border-slate-700/50">
                                {dayCounts[day] > 0 ? (
                                  <span className="inline-block px-0.5 py-0 bg-blue-900/60 rounded text-blue-200 font-medium text-[8px]">{dayCounts[day]}次</span>
                                ) : (
                                  <span className="text-slate-600">-</span>
                                )}
                              </td>
                            ))}
                            <td className="text-center px-1 py-0.5 text-slate-300 font-bold border border-slate-700/50 bg-red-900/40">{total}次</td>
                          </tr>
                        );
                      })}
                      {getExecutorDayCountStats().length === 0 && (
                        <tr>
                          <td colSpan={9} className="text-center text-slate-500 py-1">暂无数据</td>
                        </tr>
                      )}
                      {getExecutorDayCountStats().length > 0 && (
                        <tr className="bg-slate-800/80">
                          <td className="px-1 py-0.5 text-slate-300 font-bold border border-slate-700/50">合计</td>
                          {dateOptions.map(day => {
                            const dayTotal = getExecutorDayCountStats().reduce((sum, [_, dayCounts]) => sum + (dayCounts[day] || 0), 0);
                            return (
                              <td key={day} className="text-center px-1 py-0.5 text-slate-300 font-bold border border-slate-700/50">{dayTotal}</td>
                            );
                          })}
                          <td className="text-center px-1 py-0.5 text-slate-300 font-bold border border-slate-700/50 bg-red-900/40">{rows.length}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* 执行人用时统计表 */}
            <Card className="bg-[#1e293b] border-slate-700">
              <CardContent className="px-1.5 pt-1.5 pb-1.5">
                <div className="overflow-x-auto">
                  <table className="w-full text-[8px] border-collapse">
                    <thead>
                      <tr className="bg-slate-800/80">
                        <th className="text-left text-slate-300 px-1 py-0.5 font-medium border border-slate-700/50">执行人</th>
                        {dateOptions.map(day => (
                          <th key={day} className="text-center text-slate-300 px-1 py-0.5 font-medium border border-slate-700/50">{day}</th>
                        ))}
                        <th className="text-center text-slate-300 px-1 py-0.5 font-medium border border-slate-700/50 bg-green-900/40">合计</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getExecutorDayDurationStats().map(([executor, dayCounts]) => {
                        const total = Object.values(dayCounts).reduce((sum, v) => sum + v, 0);
                        return (
                          <tr key={executor} className="hover:bg-slate-800/30">
                            <td className="px-1 py-0.5 border border-slate-700/50"><PersonBadge name={executor} compact /></td>
                            {dateOptions.map(day => (
                              <td key={day} className="text-center px-1 py-0.5 border border-slate-700/50">
                                {dayCounts[day] > 0 ? (
                                  <span className="inline-block px-0.5 py-0 bg-green-900/60 rounded text-green-200 font-medium text-[8px]">{Number(dayCounts[day].toFixed(2))}分钟</span>
                                ) : (
                                  <span className="text-slate-600">-</span>
                                )}
                              </td>
                            ))}
                            <td className="text-center px-1 py-0.5 text-slate-300 font-medium border border-slate-700/50 bg-green-900/40">{Number(total.toFixed(2))}分钟</td>
                          </tr>
                        );
                      })}
                      {getExecutorDayDurationStats().length === 0 && (
                        <tr>
                          <td colSpan={9} className="text-center text-slate-500 py-1">暂无数据</td>
                        </tr>
                      )}
                      {getExecutorDayDurationStats().length > 0 && (
                        <tr className="bg-slate-800/80">
                          <td className="px-1 py-0.5 text-slate-300 font-bold border border-slate-700/50">合计</td>
                          {dateOptions.map(day => {
                            const dayTotal = getExecutorDayDurationStats().reduce((sum, [_, dayCounts]) => sum + (dayCounts[day] || 0), 0);
                            return (
                              <td key={day} className="text-center px-1 py-0.5 text-slate-300 font-bold border border-slate-700/50">{dayTotal.toFixed(1)}</td>
                            );
                          })}
                          <td className="text-center px-1 py-0.5 text-slate-300 font-bold border border-slate-700/50 bg-green-900/40">
                            {Number(getExecutorDayDurationStats().reduce((sum, [_, dayCounts]) => sum + Object.values(dayCounts).reduce((s, v) => s + v, 0), 0).toFixed(2))}分钟
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* 表格填写区 */}
      <Card className="bg-[#1e293b] border-dashed border-slate-700">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-4">
              <CardTitle className="text-white text-sm">{moduleTitle}列表</CardTitle>
              <Button 
                onClick={() => setShowFilters(!showFilters)} 
                size="sm" 
                variant="outline"
                className="text-xs"
              >
                {showFilters ? '隐藏筛选' : '显示筛选'}
              </Button>
              {(filters.project || filters.brand || filters.platform || filters.status || filters.executor || filters.task_name || filters.work_content || filters.day || filters.reminder_date || filters.assigner || filters.notes) && (
                <Button 
                  onClick={() => setFilters({ project: '', brand: '', platform: '', status: '', executor: '', task_name: '', work_content: '', day: '', reminder_date: '', assigner: '', notes: '' })} 
                  size="sm" 
                  variant="ghost"
                  className="text-xs text-slate-400"
                >
                  重置筛选
                </Button>
              )}
            </div>
            <Button onClick={addRow} size="sm" className="bg-blue-600 hover:bg-blue-700">
              <Plus className="w-4 h-4 mr-1" />
              添加行
            </Button>
          </div>
          
          {/* 筛选面板 */}
          {showFilters && (
            <div className="grid grid-cols-6 gap-3 p-3 bg-slate-800/50 rounded-lg">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">项目</label>
                <Input
                  value={filters.project}
                  onChange={(e) => setFilters({ ...filters, project: e.target.value })}
                  placeholder="筛选项目..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">品牌</label>
                <Input
                  value={filters.brand}
                  onChange={(e) => setFilters({ ...filters, brand: e.target.value })}
                  placeholder="筛选品牌..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">平台</label>
                <Input
                  value={filters.platform}
                  onChange={(e) => setFilters({ ...filters, platform: e.target.value })}
                  placeholder="筛选平台..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">状态</label>
                <select
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                  className="w-full bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 [&>option]:bg-slate-700 [&>option]:text-white"
                >
                  <option value="">全部状态</option>
                  <option value="正常">正常</option>
                  <option value="进行中">进行中</option>
                  <option value="延期">延期</option>
                  <option value="已完成">已完成</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">执行人</label>
                <Input
                  value={filters.executor}
                  onChange={(e) => setFilters({ ...filters, executor: e.target.value })}
                  placeholder="筛选执行人..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">委派人</label>
                <Input
                  value={filters.assigner}
                  onChange={(e) => setFilters({ ...filters, assigner: e.target.value })}
                  placeholder="筛选委派人..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">任务名称</label>
                <Input
                  value={filters.task_name}
                  onChange={(e) => setFilters({ ...filters, task_name: e.target.value })}
                  placeholder="筛选任务名称..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">工作内容</label>
                <Input
                  value={filters.work_content}
                  onChange={(e) => setFilters({ ...filters, work_content: e.target.value })}
                  placeholder="筛选工作内容..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">固定日期</label>
                <select
                  value={filters.day}
                  onChange={(e) => setFilters({ ...filters, day: e.target.value })}
                  className="w-full bg-slate-700 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500 [&>option]:bg-slate-700 [&>option]:text-white"
                >
                  <option value="">全部日期</option>
                  {dateOptions.map(day => <option key={day} value={day}>{day}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">提醒日期</label>
                <Input
                  value={filters.reminder_date}
                  onChange={(e) => setFilters({ ...filters, reminder_date: e.target.value })}
                  placeholder="筛选提醒日期..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">备注</label>
                <Input
                  value={filters.notes}
                  onChange={(e) => setFilters({ ...filters, notes: e.target.value })}
                  placeholder="筛选备注..."
                  className="bg-slate-700 border-slate-600 text-white text-xs"
                />
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            {/* 筛选结果提示 */}
            {(filters.project || filters.brand || filters.platform || filters.status || filters.executor) && (
              <div className="mb-2 text-xs text-slate-400">
                显示 {filteredRows.length} 条记录（共 {rows.length} 条）
              </div>
            )}
            
            {/* 重复项图例 */}
            {Object.values(duplicateMap).some(count => count > 1) && (
              <div className="mb-2 flex items-center gap-2 text-xs text-slate-400">
                <span className="inline-block w-3 h-3 bg-yellow-900/40 rounded"></span>
                <span>黄色底色 = 重复项（相同项目 + 品牌 + 平台 + 任务名称 + 工作内容 + 固定日期）</span>
              </div>
            )}
            
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-700 bg-slate-900/50">
                  <th className="text-center text-[10px] font-medium text-slate-300 px-1.5 py-1.5 w-8">
                    <input
                      type="checkbox"
                      checked={filteredRows.length > 0 && selectedIds.size === filteredRows.length}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                  <th className="min-w-[92px] px-1.5 py-1.5 text-left text-[10px] font-medium text-slate-300">序号 / 排序</th>
                  <th className="min-w-[100px] border-l-2 border-blue-500/40 px-2.5 py-1.5 text-left text-[10px] font-medium text-blue-200">项目</th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[80px]">委派人</th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[80px]">品牌</th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[60px]">平台</th>
                  <th className="min-w-[80px] border-l-2 border-cyan-500/35 px-2.5 py-1.5 text-left text-[10px] font-medium text-cyan-100">任务名称</th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[200px]">工作内容</th>
                  <th className="min-w-[100px] border-l-2 border-violet-500/35 px-2.5 py-1.5 text-left text-[10px] font-medium text-violet-100">执行人（多选）</th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[80px]">
                    <div className="flex items-center gap-1">
                      <span>固定日期</span>
                      <button
                        onClick={handleSort}
                        className="hover:text-blue-400 transition-colors"
                        title={sortOrder === 'asc' ? '升序' : '降序'}
                      >
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </div>
                  </th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[80px]">提醒日期</th>
                  <th className="min-w-[70px] border-l-2 border-amber-500/35 px-2.5 py-1.5 text-left text-[10px] font-medium text-amber-100">{isMeetingRegister ? '本期状态' : isDailyWork ? '今日状态' : isMonthlyWork ? '本月状态' : '本周状态'}</th>
                  {!isMeetingRegister && <th className="min-w-[230px] px-2 py-1.5 text-left text-[10px] font-medium text-emerald-200">实际完成日期（可多个）</th>}
                  {!isMeetingRegister && <th className="min-w-[76px] px-2 py-1.5 text-left text-[10px] font-medium text-slate-300">{isDailyWork ? '昨日结果' : isMonthlyWork ? '上月结果' : '上周结果'}</th>}
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[82px]">所需时间（分钟）</th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 min-w-[120px]">备注</th>
                  <th className="text-left text-[10px] font-medium text-slate-300 px-1.5 py-1.5 w-10">操作</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRows.map((row, index) => {
                  const duplicate = isDuplicate(row);
                  const isSelected = selectedIds.has(row.id);
                  const rowOrder = rows.findIndex(item => item.id === row.id) + 1;
                  const visibleIndex = filteredRows.findIndex(item => item.id === row.id);
                  const subtasks = row.subtasks || [];
                  const subtasksExpanded = expandedSubtasks.has(row.id);
                  return (
                    <Fragment key={row.id}>
                    <tr 
                      draggable
                      onDragStart={() => setDraggingRowId(row.id)}
                      onDragEnd={() => setDraggingRowId(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => dropRow(row.id)}
                      className={`border-b border-slate-700/50 hover:bg-slate-700/30 ${
                        duplicate ? 'bg-yellow-900/30' : ''
                      } ${isSelected ? 'bg-blue-900/30' : ''} ${
                        !duplicate && !isSelected ? (index % 2 === 0 ? 'bg-slate-800/60' : 'bg-slate-900/60') : ''
                      } ${draggingRowId === row.id ? 'opacity-50 ring-1 ring-blue-400' : ''}`}
                    >
                      <td className="px-1.5 py-1 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRow(row.id)}
                          className="rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-1.5 py-1 text-[10px] text-slate-400">
                        <div className="flex items-center gap-1">
                          <GripVertical className="h-3.5 w-3.5 cursor-grab text-slate-500" aria-label="拖动调整顺序" />
                          <span className="min-w-4 text-center font-semibold text-slate-200">{rowOrder}</span>
                          <button type="button" onClick={() => moveRow(row.id, -1)} disabled={visibleIndex <= 0} title="上移" className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-25">
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button type="button" onClick={() => moveRow(row.id, 1)} disabled={visibleIndex < 0 || visibleIndex >= filteredRows.length - 1} title="下移" className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-25">
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                        {duplicate && (
                          <span className="ml-1 inline-block px-1 py-0.5 text-[9px] bg-yellow-600 text-white rounded">
                            重复
                          </span>
                        )}
                      </td>
                    <td className="border-l-2 border-blue-500/20 px-2.5 py-1">
                      <select
                        value={row.project}
                        onChange={(e) => updateRow(row.id, 'project', e.target.value)}
                        className="rounded-md border px-1.5 py-1 text-[10px] focus:outline-none whitespace-nowrap"
                        style={getTaxonomyBadgeStyle('project', row.project)}
                      >
                        <option value="" className="bg-slate-800">选择项目</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.name} className="bg-slate-800">{p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-1">
                      <select
                        value={row.assigner}
                        onChange={(e) => updateRow(row.id, 'assigner', e.target.value)}
                        className="rounded-md border border-slate-600/70 bg-slate-800/70 px-1.5 py-1 text-[10px] text-slate-100 focus:outline-none whitespace-nowrap"
                      >
                        <option value="" className="bg-slate-800">选择委派人</option>
                        {people.map((p) => (
                          <option key={p.id} value={p.display_name || p.username} className="bg-slate-800">{p.display_name || p.username}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-1">
                      <select
                        value={row.brand}
                        onChange={(e) => updateRow(row.id, 'brand', e.target.value)}
                        className="rounded-md border border-slate-600/70 bg-slate-800/70 px-1.5 py-1 text-[10px] text-slate-100 focus:outline-none whitespace-nowrap"
                      >
                        <option value="" className="bg-slate-800">选择品牌</option>
                        {brands.map((b) => (
                          <option key={b.id} value={b.name} className="bg-slate-800">{b.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-1">
                      <select
                        value={row.platform}
                        onChange={(e) => updateRow(row.id, 'platform', e.target.value)}
                        className="rounded-md border px-1.5 py-1 text-[10px] focus:outline-none whitespace-nowrap"
                        style={getTaxonomyBadgeStyle('platform', row.platform)}
                      >
                        <option value="" className="bg-slate-800">选择平台</option>
                        {platforms.map((p) => (
                          <option key={p.id} value={p.name} className="bg-slate-800">{p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="border-l-2 border-cyan-500/15 px-2.5 py-1">
                      <Input
                        value={row.task_name}
                        onChange={(e) => updateRow(row.id, 'task_name', e.target.value)}
                        placeholder="任务名称"
                        className="bg-transparent border-0 border-b border-slate-600 rounded-none px-0 py-0.5 text-[10px] text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:border-blue-500"
                      />
                    </td>
                    <td className="px-1.5 py-1">
                      <Input
                        value={row.work_content}
                        onChange={(e) => updateRow(row.id, 'work_content', e.target.value)}
                        placeholder="工作内容"
                        className="bg-transparent border-0 border-b border-slate-600 rounded-none px-0 py-0.5 text-[10px] text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:border-blue-500"
                      />
                    </td>
                    <td className="border-l-2 border-violet-500/15 px-2.5 py-1">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            const dropdown = document.getElementById(`executor-dropdown-${row.id}`);
                            if (dropdown) {
                              dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
                            }
                          }}
                          className="bg-slate-800 border border-slate-600 rounded px-1 py-0.5 text-[10px] text-white text-left min-h-[20px] flex items-center whitespace-nowrap"
                        >
                          {(() => {
                            const executors = splitPersonNames(row.executor);
                            return <PersonBadgeList names={executors} compact emptyText="选择执行人" />;
                          })()}
                        </button>
                        <div
                          id={`executor-dropdown-${row.id}`}
                          className="absolute top-full left-0 right-0 mt-0.5 bg-slate-800 border border-slate-600 rounded shadow-lg z-50 max-h-[120px] overflow-y-auto hidden"
                          style={{ minWidth: '100%' }}
                        >
                          {people.map((p) => {
                            const personName = (p.display_name || p.username) as string;
                            const currentExecutors = splitPersonNames(row.executor);
                            const isChecked = currentExecutors.includes(personName);
                            return (
                              <label
                                key={p.id}
                                className="flex items-center gap-1 px-2 py-1 text-[10px] text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    let newExecutors = [...currentExecutors];
                                    if (e.target.checked) {
                                      newExecutors.push(personName);
                                    } else {
                                      newExecutors = newExecutors.filter(e => e !== personName);
                                    }
                                    updateRow(row.id, 'executor', newExecutors.join(','));
                                    // 勾选后隐藏下拉框
                                    const dropdown = document.getElementById(`executor-dropdown-${row.id}`);
                                    if (dropdown) {
                                      dropdown.style.display = 'none';
                                    }
                                  }}
                                  className="w-3 h-3 rounded border-slate-600 bg-slate-900 text-blue-600 focus:ring-0 focus:ring-offset-0"
                                />
                                <PersonBadge name={personName} compact />
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </td>
                    <td className="px-1.5 py-1">
                      <select
                        value={row.day}
                        onChange={(e) => updateRow(row.id, 'day', e.target.value)}
                        className="bg-transparent border-0 border-b border-slate-600 rounded-none px-0 py-0.5 text-[10px] text-white focus:outline-none focus:border-blue-500 whitespace-nowrap"
                      >
                        <option value="" className="bg-slate-800">选择固定日期</option>
                        {dateOptions.map(day => <option key={day} value={day} className="bg-slate-800">{day}</option>)}
                      </select>
                    </td>
                    <td className="px-1.5 py-1">
                      <select
                        value={row.reminder_date}
                        onChange={(e) => updateRow(row.id, 'reminder_date', e.target.value)}
                        className="bg-transparent border-0 border-b border-slate-600 rounded-none px-0 py-0.5 text-[10px] text-white focus:outline-none focus:border-blue-500 whitespace-nowrap"
                      >
                        <option value="" className="bg-slate-800">选择提醒日期</option>
                        {dateOptions.map(day => <option key={day} value={day} className="bg-slate-800">{day}</option>)}
                      </select>
                    </td>
                    <td className="border-l-2 border-amber-500/15 px-2.5 py-1">
                      <select
                        value={row.status}
                        onChange={(e) => {
                          if(e.target.value === '已完成' && !normalizeCompletionDates(row.actual_completion_dates, row.actual_completion_date).length){
                            alert('请先填写实际完成日期，再标记已完成');
                            return;
                          }
                          updateRow(row.id, 'status', e.target.value);
                        }}
                        className="bg-transparent border-0 border-b border-slate-600 rounded-none px-0 py-0.5 text-[10px] text-white focus:outline-none focus:border-blue-500 whitespace-nowrap"
                      >
                        <option value="正常" className="bg-slate-800">正常</option>
                        <option value="进行中" className="bg-slate-800">进行中</option>
                        <option value="已完成" className="bg-slate-800">已完成</option>
                        <option value="延期" className="bg-slate-800">延期</option>
                        <option value="取消" className="bg-slate-800">取消</option>
                      </select>
                    </td>
                    {!isMeetingRegister && (
                      <td className="px-2 py-1">
                        <div className="flex min-w-[220px] flex-wrap items-center gap-1">
                          {normalizeCompletionDates(row.actual_completion_dates).map(date => (
                            <span key={date} className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/40 px-1.5 py-0.5 text-[9px] text-emerald-300">
                              {date}
                              <button type="button" aria-label={`删除完成日期 ${date}`} onClick={() => updateRow(row.id, 'actual_completion_dates', normalizeCompletionDates(row.actual_completion_dates).filter(item => item !== date))}>×</button>
                            </span>
                          ))}
                          <Input
                            type="date"
                            value={row.actual_completion_date || ''}
                            onChange={(e) => updateRow(row.id, 'actual_completion_date', e.target.value)}
                            className="h-7 w-[112px] border-slate-600 bg-slate-800/70 px-1.5 text-[10px] text-white"
                          />
                          <button type="button" onClick={() => {
                            if (!row.actual_completion_date) return;
                            updateRow(row.id, 'actual_completion_dates', normalizeCompletionDates(row.actual_completion_dates, row.actual_completion_date));
                            updateRow(row.id, 'actual_completion_date', '');
                          }} className="h-7 rounded border border-emerald-600/60 px-2 text-[10px] text-emerald-300 hover:bg-emerald-950/40">＋添加</button>
                        </div>
                      </td>
                    )}
                    {!isMeetingRegister && (
                      <td className="px-2 py-1">
                        <span
                          title={row.last_week_key ? `上期周期：${row.last_week_key}` : '暂无上期记录'}
                          className={`inline-flex min-w-[54px] items-center justify-center rounded-md border px-1.5 py-1 text-[10px] font-semibold ${
                            row.last_week_status === '已完成'
                              ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-300'
                              : row.last_week_status === '未完成'
                                ? 'border-rose-500/45 bg-rose-950/35 text-rose-300'
                                : row.last_week_status === '取消'
                                  ? 'border-slate-600 bg-slate-800 text-slate-400'
                                  : 'border-slate-700 bg-slate-900/60 text-slate-500'
                          }`}
                        >
                          {row.last_week_status || '未记录'}
                        </span>
                      </td>
                    )}
                    <td className="px-1.5 py-1">
                      <EstimatedDurationInput
                        value={!row.duration || row.duration === '时长不确定' ? null : Number(row.duration)}
                        onChange={(value) => updateRow(row.id, 'duration', value === null ? '时长不确定' : String(value))}
                        className="bg-transparent border-0 border-b border-slate-600 rounded-none px-0 py-0.5 text-[10px] text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:border-blue-500 w-16"
                      />
                    </td>
                    <td className="px-1.5 py-1">
                      <Input
                        value={row.notes}
                        onChange={(e) => updateRow(row.id, 'notes', e.target.value)}
                        placeholder="备注"
                        className="bg-transparent border-0 border-b border-slate-600 rounded-none px-0 py-0.5 text-[10px] text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:border-blue-500"
                      />
                    </td>
                    <td className="px-1.5 py-1">
                      <div className="flex items-center gap-0.5">
                        {isDailyWork && (
                          <>
                            <button type="button" onClick={() => toggleSubtasks(row.id)} title={subtasksExpanded ? '隐藏子任务' : '展开子任务'} className="rounded p-1 text-cyan-300 hover:bg-cyan-950/50">
                              {subtasksExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </button>
                            <button type="button" onClick={() => addSubtask(row.id)} title="添加子任务" className="relative rounded p-1 text-emerald-300 hover:bg-emerald-950/50">
                              <ListTree className="h-3.5 w-3.5" />
                              {subtasks.length > 0 && <span className="absolute -right-1 -top-1 min-w-3 rounded-full bg-cyan-600 px-0.5 text-center text-[8px] leading-3 text-white">{subtasks.length}</span>}
                            </button>
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteRow(row.id)}
                          className="text-red-400 hover:text-red-300 hover:bg-red-900/20 p-0.5"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                  {isDailyWork && subtasksExpanded && (
                    <tr className="border-b border-cyan-900/50 bg-[#101c2d]">
                      <td colSpan={17} className="px-4 py-3">
                        <div className="ml-10 rounded-xl border border-cyan-800/50 bg-slate-950/35 p-3 shadow-inner">
                          <div className="mb-2 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
                              <ListTree className="h-4 w-4" />
                              {row.task_name || '当前任务'} · 子任务（{subtasks.length}）
                            </div>
                            <button type="button" onClick={() => addSubtask(row.id)} className="inline-flex items-center gap-1 rounded-md border border-emerald-600/50 bg-emerald-950/30 px-2 py-1 text-[10px] text-emerald-300 hover:bg-emerald-900/40">
                              <Plus className="h-3 w-3" />添加子任务
                            </button>
                          </div>
                          {subtasks.length === 0 ? (
                            <button type="button" onClick={() => addSubtask(row.id)} className="w-full rounded-lg border border-dashed border-slate-700 py-4 text-xs text-slate-500 hover:border-cyan-700 hover:text-cyan-300">
                              暂无子任务，点击添加
                            </button>
                          ) : (
                            <div className="overflow-x-auto rounded-lg border border-slate-700/80">
                              <div className="grid min-w-[1600px] grid-cols-[150px_minmax(240px,1.4fr)_160px_90px_90px_100px_240px_86px_118px_minmax(150px,1fr)_110px] items-center bg-slate-950/80 text-[10px] font-semibold text-slate-300">
                                <div className="border-r border-slate-700 px-2 py-2 text-cyan-100">任务名称</div>
                                <div className="border-r border-slate-700 px-2 py-2">工作内容</div>
                                <div className="border-r border-violet-500/35 px-2 py-2 text-violet-100">执行人（多选）</div>
                                <div className="border-r border-slate-700 px-2 py-2">固定日期</div>
                                <div className="border-r border-slate-700 px-2 py-2">提醒日期</div>
                                <div className="border-r border-amber-500/35 px-2 py-2 text-amber-100">今日状态</div>
                                <div className="border-r border-slate-700 px-2 py-2 text-emerald-200">实际完成日期（可多个）</div>
                                <div className="border-r border-slate-700 px-2 py-2">昨日结果</div>
                                <div className="border-r border-slate-700 px-2 py-2">所需时间（分钟）</div>
                                <div className="border-r border-slate-700 px-2 py-2">备注</div>
                                <div className="px-2 py-2 text-center">操作</div>
                              </div>
                              {subtasks.map((subtask, subtaskIndex) => (
                                <div key={subtask.id} className={`grid min-w-[1600px] grid-cols-[150px_minmax(240px,1.4fr)_160px_90px_90px_100px_240px_86px_118px_minmax(150px,1fr)_110px] items-center border-t border-slate-700/70 text-[10px] ${subtaskIndex % 2 === 0 ? 'bg-slate-800/65' : 'bg-slate-900/70'}`}>
                                  <div className="flex items-center gap-1 border-r border-slate-700/70 px-2 py-2">
                                    <span className="shrink-0 text-[9px] font-semibold text-cyan-400">{rowOrder}.{subtaskIndex + 1}</span>
                                    <Input value={subtask.task_name} onChange={(event) => updateSubtask(row.id, subtask.id, 'task_name', event.target.value)} placeholder="子任务名称" className="h-7 min-w-0 border-0 border-b border-slate-600 bg-transparent px-1 text-[10px] text-white focus-visible:ring-0" />
                                  </div>
                                  <div className="border-r border-slate-700/70 px-2 py-2"><Input value={subtask.work_content} onChange={(event) => updateSubtask(row.id, subtask.id, 'work_content', event.target.value)} placeholder="工作内容" className="h-7 border-0 border-b border-slate-600 bg-transparent px-1 text-[10px] text-white focus-visible:ring-0" /></div>
                                  <div className="relative border-r border-violet-500/20 px-2 py-2">
                                    <button type="button" onClick={() => setOpenSubtaskExecutorId(current => current === subtask.id ? null : subtask.id)} className="flex min-h-7 w-full items-center rounded-md border border-slate-600 bg-slate-800/80 px-1.5 text-left text-[10px] text-white">
                                      <PersonBadgeList names={splitPersonNames(subtask.executor)} compact emptyText="选择执行人" />
                                    </button>
                                    {openSubtaskExecutorId === subtask.id && (
                                      <div className="absolute left-2 top-full z-[70] mt-0.5 max-h-44 min-w-[190px] overflow-y-auto rounded-md border border-slate-600 bg-slate-900 p-1 shadow-xl">
                                        {people.map(person => {
                                          const personName = String(person.display_name || person.username || '');
                                          const currentExecutors = splitPersonNames(subtask.executor);
                                          const checked = currentExecutors.includes(personName);
                                          return (
                                            <label key={person.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[10px] text-white hover:bg-slate-700">
                                              <input type="checkbox" checked={checked} onChange={(event) => {
                                                const next = event.target.checked
                                                  ? [...currentExecutors, personName]
                                                  : currentExecutors.filter(name => name !== personName);
                                                updateSubtask(row.id, subtask.id, 'executor', [...new Set(next)].join(','));
                                              }} className="h-3 w-3 rounded border-slate-600 bg-slate-800 text-violet-500" />
                                              <PersonBadge name={personName} compact />
                                            </label>
                                          );
                                        })}
                                        <button type="button" onClick={() => setOpenSubtaskExecutorId(null)} className="mt-1 w-full rounded border border-slate-700 py-1 text-[10px] text-slate-300 hover:bg-slate-800">完成</button>
                                      </div>
                                    )}
                                  </div>
                                  <div className="border-r border-slate-700/70 px-2 py-2"><select value={subtask.day || '每天'} onChange={(event) => updateSubtask(row.id, subtask.id, 'day', event.target.value)} className="h-7 w-full rounded border border-slate-600 bg-slate-800 px-1 text-[10px] text-white"><option value="每天">每天</option></select></div>
                                  <div className="border-r border-slate-700/70 px-2 py-2"><select value={subtask.reminder_date || '每天'} onChange={(event) => updateSubtask(row.id, subtask.id, 'reminder_date', event.target.value)} className="h-7 w-full rounded border border-slate-600 bg-slate-800 px-1 text-[10px] text-white"><option value="每天">每天</option></select></div>
                                  <div className="border-r border-amber-500/20 px-2 py-2"><select value={subtask.status} onChange={(event) => {
                                    if (event.target.value === '已完成' && !normalizeCompletionDates(subtask.actual_completion_dates, subtask.actual_completion_date).length) {
                                      alert('请先填写子任务实际完成日期');
                                      return;
                                    }
                                    updateSubtask(row.id, subtask.id, 'status', event.target.value);
                                  }} className="h-7 w-full rounded-md border border-slate-600 bg-slate-800 px-1 text-[10px] text-white">
                                    <option value="正常">正常</option><option value="未开始">未开始</option><option value="进行中">进行中</option><option value="已完成">已完成</option><option value="延期">延期</option><option value="取消">取消</option>
                                  </select></div>
                                  <div className="border-r border-slate-700/70 px-2 py-1.5">
                                    <div className="mb-1 flex min-h-4 flex-wrap gap-1">
                                      {normalizeCompletionDates(subtask.actual_completion_dates).map(date => (
                                        <span key={date} className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/40 px-1.5 py-0.5 text-[9px] text-emerald-300">{date}<button type="button" onClick={() => updateSubtask(row.id, subtask.id, 'actual_completion_dates', normalizeCompletionDates(subtask.actual_completion_dates).filter(item => item !== date))}>×</button></span>
                                      ))}
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <Input type="date" value={subtask.actual_completion_date || ''} onChange={(event) => updateSubtask(row.id, subtask.id, 'actual_completion_date', event.target.value)} className="h-7 w-[122px] border-slate-600 bg-slate-800 px-1 text-[10px] text-white" />
                                      <button type="button" onClick={() => {
                                        if (!subtask.actual_completion_date) return;
                                        updateSubtask(row.id, subtask.id, 'actual_completion_dates', normalizeCompletionDates(subtask.actual_completion_dates, subtask.actual_completion_date));
                                        updateSubtask(row.id, subtask.id, 'actual_completion_date', '');
                                      }} className="h-7 rounded border border-emerald-600/60 px-2 text-[10px] text-emerald-300 hover:bg-emerald-950/40">＋添加</button>
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-center border-r border-slate-700/70 px-2 py-2"><span className={`rounded border px-1.5 py-1 text-[9px] ${subtask.last_day_status === '已完成' ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300' : subtask.last_day_status === '未完成' ? 'border-rose-500/40 bg-rose-950/35 text-rose-300' : 'border-slate-600 bg-slate-800 text-slate-400'}`}>{subtask.last_day_status || '未记录'}</span></div>
                                  <div className="border-r border-slate-700/70 px-2 py-2"><EstimatedDurationInput value={!subtask.duration || subtask.duration === '时长不确定' ? null : Number(subtask.duration)} onChange={(value) => updateSubtask(row.id, subtask.id, 'duration', value === null ? '时长不确定' : String(value))} className="h-7 w-full border-slate-600 bg-slate-800 text-[10px] text-white" /></div>
                                  <div className="border-r border-slate-700/70 px-2 py-2"><Input value={subtask.notes} onChange={(event) => updateSubtask(row.id, subtask.id, 'notes', event.target.value)} placeholder="备注" className="h-7 border-0 border-b border-slate-600 bg-transparent px-1 text-[10px] text-white focus-visible:ring-0" /></div>
                                  <div className="flex items-center justify-center gap-1 px-2 py-2">
                                    <button type="button" disabled={subtaskIndex === 0} onClick={() => moveSubtask(row.id, subtask.id, -1)} className="rounded p-1 text-slate-300 hover:bg-slate-700 disabled:opacity-20" title="子任务上移"><ArrowUp className="h-3 w-3" /></button>
                                    <button type="button" disabled={subtaskIndex === subtasks.length - 1} onClick={() => moveSubtask(row.id, subtask.id, 1)} className="rounded p-1 text-slate-300 hover:bg-slate-700 disabled:opacity-20" title="子任务下移"><ArrowDown className="h-3 w-3" /></button>
                                    <button type="button" onClick={() => deleteSubtask(row.id, subtask.id)} className="inline-flex h-7 items-center justify-center gap-1 rounded border border-rose-700/60 px-1.5 text-[10px] text-rose-300 hover:bg-rose-950/40"><Trash2 className="h-3 w-3" />删除</button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="mt-2 text-[10px] text-slate-500">子任务继承父任务的项目、品牌、平台和“每天”频率；默认收起，点击行末树形图标展开。</div>
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
        
        {/* 分页导航 */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-700 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="text-sm text-slate-400">
                第 {currentPage} 页，共 {totalPages} 页
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-400">每页显示:</span>
                <select
                  value={pageSize}
                  onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                  className="bg-slate-700 border border-slate-600 rounded px-2 py-1 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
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
      </Card>
    </div>
  );
}
