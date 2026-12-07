'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Download } from 'lucide-react';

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
}

interface TaskReportProps {
  year: number;
  month: number;
}

export default function TaskReport({ year, month }: TaskReportProps) {
  const { session } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<string>('全部');

  useEffect(() => {
    loadTasks();
  }, [year, month]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/tasks', {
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

  // 获取所有人员列表
  const persons = ['全部', ...new Set(tasks.map(t => t.person))];

  // 筛选任务
  const filteredTasks = tasks.filter(task => {
    if (selectedPerson !== '全部' && task.person !== selectedPerson) return false;
    return true;
  });

  // 计算统计数据
  const getStats = () => {
    const total = filteredTasks.length;
    const completed = filteredTasks.filter(t => t.status === '已完成').length;
    const inProgress = filteredTasks.filter(t => t.status === '进行中').length;
    const notStarted = filteredTasks.filter(t => t.status === '未开始').length;
    const delayed = filteredTasks.filter(t => t.status === '已延期').length;
    const completionRate = total > 0 ? (completed / total * 100).toFixed(1) : '0';
    const avgProgress = total > 0 ? (filteredTasks.reduce((sum, t) => sum + t.progress, 0) / total).toFixed(1) : '0';

    return { total, completed, inProgress, notStarted, delayed, completionRate, avgProgress };
  };

  const stats = getStats();

  // 按日期分组
  const tasksByDate = filteredTasks.reduce((acc, task) => {
    if (!acc[task.date]) acc[task.date] = [];
    acc[task.date].push(task);
    return acc;
  }, {} as Record<string, Task[]>);

  const dates = Object.keys(tasksByDate).sort();

  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

  return (
    <div className="bg-gray-800 rounded-lg shadow-sm border border-gray-700 overflow-hidden">
      {/* 标题栏 */}
      <div className="bg-gray-700 px-4 py-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">任务报表</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={loadTasks}
            className="px-3 py-1 text-xs rounded bg-gray-600 hover:bg-gray-500 text-white transition"
          >
            刷新
          </button>
          <button
            className="px-3 py-1 text-xs rounded bg-green-600 hover:bg-green-700 text-white transition flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            导出
          </button>
        </div>
      </div>

      {/* 筛选栏 */}
      <div className="bg-gray-750 px-4 py-2 flex items-center gap-3 border-b border-gray-700">
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-300">人员:</label>
          <select
            value={selectedPerson}
            onChange={(e) => setSelectedPerson(e.target.value)}
            className="bg-gray-700 text-white text-xs px-2 py-1 rounded border border-gray-600 focus:outline-none focus:border-blue-500"
          >
            {persons.map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="text-xs text-gray-400">
          {year}年{month}月
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-7 gap-1 p-3 bg-gray-750 border-b border-gray-700">
        <div className="text-center px-2">
          <div className="text-[10px] text-gray-400">总任务</div>
          <div className="text-base font-semibold text-white">{stats.total}</div>
        </div>
        <div className="text-center px-2">
          <div className="text-[10px] text-gray-400">已完成</div>
          <div className="text-base font-semibold text-green-400">{stats.completed}</div>
        </div>
        <div className="text-center px-2">
          <div className="text-[10px] text-gray-400">进行中</div>
          <div className="text-base font-semibold text-blue-400">{stats.inProgress}</div>
        </div>
        <div className="text-center px-2">
          <div className="text-[10px] text-gray-400">未开始</div>
          <div className="text-base font-semibold text-gray-400">{stats.notStarted}</div>
        </div>
        <div className="text-center px-2">
          <div className="text-[10px] text-gray-400">已延期</div>
          <div className="text-base font-semibold text-red-400">{stats.delayed}</div>
        </div>
        <div className="text-center px-2">
          <div className="text-[10px] text-gray-400">完成率</div>
          <div className="text-base font-semibold text-white">{stats.completionRate}%</div>
        </div>
        <div className="text-center px-2">
          <div className="text-[10px] text-gray-400">平均进度</div>
          <div className="text-base font-semibold text-white">{stats.avgProgress}%</div>
        </div>
      </div>

      {/* 任务报表表格 */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs" style={{tableLayout: 'auto'}}>
          <thead>
            <tr className="bg-gray-700 text-white">
              <th className="px-3 py-2 text-left border-b border-gray-600 whitespace-nowrap" style={{minWidth: '90px'}}>日期</th>
              <th className="px-3 py-2 text-left border-b border-gray-600 whitespace-nowrap" style={{minWidth: '50px'}}>星期</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '60px'}}>总任务</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '60px'}}>已完成</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '60px'}}>进行中</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '60px'}}>未开始</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '60px'}}>已延期</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '70px'}}>延期天数</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '70px'}}>完成率</th>
              <th className="px-3 py-2 text-center border-b border-gray-600 whitespace-nowrap" style={{minWidth: '80px'}}>平均进度</th>
              <th className="px-3 py-2 text-left border-b border-gray-600">任务明细</th>
            </tr>
          </thead>
          <tbody>
            {dates.map((date) => {
              const dayTasks = tasksByDate[date];
              const total = dayTasks.length;
              const completed = dayTasks.filter(t => t.status === '已完成').length;
              const inProgress = dayTasks.filter(t => t.status === '进行中').length;
              const notStarted = dayTasks.filter(t => t.status === '未开始').length;
              const delayed = dayTasks.filter(t => t.status === '已延期').length;
              const completionRate = total > 0 ? (completed / total * 100).toFixed(1) : '-';
              const avgProgress = total > 0 ? (dayTasks.reduce((sum, t) => sum + t.progress, 0) / total).toFixed(1) : '-';
              const taskDetails = dayTasks.map(t => `${t.project}-${t.work}`).join(', ');
              const dateObj = new Date(date);
              const weekday = WEEKDAYS[dateObj.getDay()];

              return (
                <tr key={date} className="border-b border-gray-700 hover:bg-gray-750">
                  <td className="px-3 py-2 text-white">{date}</td>
                  <td className="px-3 py-2 text-gray-300">{weekday}</td>
                  <td className="px-3 py-2 text-center text-white">{total}</td>
                  <td className="px-3 py-2 text-center text-green-400">{completed}</td>
                  <td className="px-3 py-2 text-center text-blue-400">{inProgress}</td>
                  <td className="px-3 py-2 text-center text-gray-400">{notStarted}</td>
                  <td className="px-3 py-2 text-center text-red-400">{delayed}</td>
                  <td className="px-3 py-2 text-center text-gray-300">-</td>
                  <td className="px-3 py-2 text-center text-white">{completionRate}%</td>
                  <td className="px-3 py-2 text-center text-white">{avgProgress}%</td>
                  <td className="px-3 py-2 text-gray-300">{taskDetails}</td>
                </tr>
              );
            })}
            {dates.length === 0 && (
              <tr>
                <td colSpan={11} className="px-3 py-8 text-center text-gray-400">
                  暂无任务数据，请先在上方生成任务
                </td>
              </tr>
            )}
            {/* 本周小计 */}
            {dates.length > 0 && (
              <tr className="bg-gray-700 border-b border-gray-600">
                <td className="px-3 py-2 text-white font-semibold">本周小计</td>
                <td className="px-3 py-2 text-gray-300">-</td>
                <td className="px-3 py-2 text-center text-white font-semibold">{stats.total}</td>
                <td className="px-3 py-2 text-center text-green-400 font-semibold">{stats.completed}</td>
                <td className="px-3 py-2 text-center text-blue-400 font-semibold">{stats.inProgress}</td>
                <td className="px-3 py-2 text-center text-gray-400 font-semibold">{stats.notStarted}</td>
                <td className="px-3 py-2 text-center text-red-400 font-semibold">{stats.delayed}</td>
                <td className="px-3 py-2 text-center text-gray-300">-</td>
                <td className="px-3 py-2 text-center text-white font-semibold">{stats.completionRate}%</td>
                <td className="px-3 py-2 text-center text-white font-semibold">{stats.avgProgress}%</td>
                <td className="px-3 py-2 text-gray-300">-</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {loading && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
          <div className="text-white text-sm">加载中...</div>
        </div>
      )}
    </div>
  );
}
