'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ListChecks,
  Loader2,
  PlayCircle,
  RefreshCw,
  TimerReset,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BOARD_SOURCES, BoardTask, boardStats, boardToday } from '@/lib/task-board-statistics';

type ViewMode = 'day' | 'week' | 'month';
type PageMode = 'board' | 'completed';
type WorkflowTask = BoardTask;
type PeriodStats = ReturnType<typeof boardStats> & { key: string; label: string; sublabel: string };
type CompletionRow = {
  id: string;
  date: string;
  source: BoardTask['source'];
  sourceLabel: string;
  name: string;
  detail: string;
  project: string;
  brand: string;
  platform: string;
  ownerIds: string[];
  ownerNames: string[];
  minutes: number | null;
};
const pad = (value: number) => String(value).padStart(2, '0');
const dateKey = (date: Date) => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
function taskDate(task: BoardTask) { return task.dueDate ? new Date(Number(task.dueDate.slice(0,4)), Number(task.dueDate.slice(5,7))-1, Number(task.dueDate.slice(8,10))) : null; }
function formatMinutes(value: number) {
  if (value > 0 && value < 1) return Math.round(value * 60) + '秒';
  return Number(value.toFixed(2)).toLocaleString('zh-CN') + '分钟';
}
function buildStats(key: string, label: string, sublabel: string, tasks: BoardTask[], today: string): PeriodStats { return {key,label,sublabel,...boardStats(tasks,today)}; }

function MetricValue({ count, hours }: { count: number; hours: number }) {
  return (
    <div className="flex flex-col items-center leading-tight">
      <span className="font-semibold text-white">{count} 项</span>
      <span className="mt-1 text-[11px] text-slate-400">{formatMinutes(hours)}</span>
    </div>
  );
}

export default function TasksPage() {
  const { session } = useAuth();
  const initialDate = useMemo(() => boardToday(), []);
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [year, setYear] = useState(Number(initialDate.slice(0,4)));
  const [month, setMonth] = useState(Number(initialDate.slice(5,7)));
  const [ownerId, setOwnerId] = useState('all');
  const [pageMode, setPageMode] = useState<PageMode>('board');
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [source, setSource] = useState('all');
  const [reportDay, setReportDay] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [scope, setScope] = useState('self');
  const [todayKey, setTodayKey] = useState(initialDate);
  const [detailPage, setDetailPage] = useState(1);
  const requestVersion = useRef(0);
  const loadTasks = useCallback(async () => {
    const version = ++requestVersion.current;
    setTasks([]); setError(''); setWarnings([]);
    if (!session?.access_token) { setLoading(false); return; }
    setLoading(true);
    try {
      const response = await fetch('/api/task-board?year=' + year + '&month=' + month, {headers:{'x-session':session.access_token}});
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || '看板数据读取失败');
      if (version !== requestVersion.current) return;
      setTasks(body.tasks || []); setAvailableYears(body.years || []); setWarnings(body.warnings || []);
      setScope(body.scope || 'self'); setTodayKey(body.today || boardToday());
    } catch (requestError) {
      if (version === requestVersion.current) setError(requestError instanceof Error ? requestError.message : '任务数据加载失败');
    } finally { if (version === requestVersion.current) setLoading(false); }
  }, [session?.access_token, year, month]);
  useEffect(() => { loadTasks(); return () => { requestVersion.current += 1; }; }, [loadTasks]);
  const years = useMemo(() => [...new Set([Number(initialDate.slice(0,4)),year,...availableYears])].sort((a,b)=>b-a),[year,availableYears,initialDate]);
  const owners = useMemo(() => {
    const values = new Map<string,string>();
    tasks.forEach(task => task.ownerIds.forEach((id,index)=>values.set(id,task.ownerNames[index] || id)));
    return [...values].map(([id,name])=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
  },[tasks]);
  const filteredTasks = useMemo(() => tasks.filter(task => (source === 'all' || task.source === source) && (ownerId === 'all' || task.ownerIds.includes(ownerId))),[tasks,source,ownerId]);
  const pendingTasks = useMemo(() => filteredTasks.filter(task => !task.dueDate),[filteredTasks]);
  const monthTasks = useMemo(() => filteredTasks.filter(task => task.dueDate?.startsWith(year + '-' + pad(month) + '-')),[filteredTasks,year,month]);

  const periodRows = useMemo(() => {
    if (viewMode === 'month') {
      return [buildStats(`${year}-${month}`, `${year}年${month}月`, '当月汇总', monthTasks, todayKey)];
    }

    if (viewMode === 'day') {
      const lastDay = new Date(year, month, 0).getDate();
      return Array.from({ length: lastDay }, (_, index) => {
        const date = new Date(year, month - 1, index + 1);
        const key = dateKey(date);
        const dayTasks = monthTasks.filter(task => taskDate(task) && dateKey(taskDate(task)!) === key);
        const weekday = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][date.getDay()];
        return buildStats(key, `${month}月${index + 1}日`, weekday, dayTasks, todayKey);
      });
    }

    const lastDay = new Date(year, month, 0).getDate();
    const rows: PeriodStats[] = [];
    let cursor = new Date(year, month - 1, 1);
    let weekNumber = 1;
    while (cursor.getMonth() === month - 1) {
      const start = new Date(cursor);
      const daysUntilSunday = (7 - start.getDay()) % 7;
      const end = new Date(year, month - 1, Math.min(lastDay, start.getDate() + daysUntilSunday));
      const weekTasks = monthTasks.filter(task => {
        const date = taskDate(task);
        return Boolean(date && date >= start && date <= end);
      });
      rows.push(buildStats(
        `${dateKey(start)}-${dateKey(end)}`,
        `第${weekNumber}周`,
        `${month}/${start.getDate()}—${month}/${end.getDate()}`,
        weekTasks,
        todayKey,
      ));
      cursor = new Date(year, month - 1, end.getDate() + 1);
      weekNumber += 1;
    }
    return rows;
  }, [monthTasks, viewMode, year, month, todayKey]);

  const totals = useMemo(() => buildStats('total', '筛选汇总', '', monthTasks, todayKey), [monthTasks, todayKey]);
  const cumulative = useMemo(() => boardStats(filteredTasks, todayKey), [filteredTasks, todayKey]);
  const detailTasks = useMemo(() => [...monthTasks, ...pendingTasks].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.name.localeCompare(b.name, 'zh-CN')), [monthTasks, pendingTasks]);
  useEffect(() => setDetailPage(1), [year, month, ownerId, source]);
  useEffect(() => setReportDay('all'), [year, month]);
  const reportBrands = useMemo(() => [...new Set(filteredTasks.map(task => task.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')), [filteredTasks]);
  const reportPlatforms = useMemo(() => [...new Set(filteredTasks.map(task => task.platform).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')), [filteredTasks]);
  const reportSourceTasks = useMemo(() => filteredTasks.filter(task => (
    (brandFilter === 'all' || task.brand === brandFilter)
    && (platformFilter === 'all' || task.platform === platformFilter)
  )), [filteredTasks, brandFilter, platformFilter]);
  const completionRows = useMemo(() => {
    const rows: CompletionRow[] = [];
    reportSourceTasks.forEach(task => {
      if (task.status !== 'completed') return;
      task.completionDates.forEach(date => rows.push({
        id: `${task.id}:${date}`, date, source: task.source,
        sourceLabel: task.reportSource || BOARD_SOURCES[task.source], name: task.name, detail: task.workContent,
        project: task.project, brand: task.brand, platform: task.platform,
        ownerIds: task.ownerIds, ownerNames: task.ownerNames, minutes: task.minutes,
      }));
    });
    const monthPrefix = `${year}-${pad(month)}-`;
    return [...new Map(rows.map(row => [row.id, row])).values()]
      .filter(row => row.date.startsWith(monthPrefix) && (reportDay === 'all' || row.date === reportDay))
      .sort((left, right) => right.date.localeCompare(left.date) || left.ownerNames.join('、').localeCompare(right.ownerNames.join('、'), 'zh-CN') || left.name.localeCompare(right.name, 'zh-CN'));
  }, [reportSourceTasks, year, month, reportDay]);
  const missingCompletionTasks = useMemo(() => reportSourceTasks
    .filter(task => task.status === 'completed' && task.completionDates.length === 0)
    .sort((left, right) => (left.ownerNames.join('、') || '未指定').localeCompare(right.ownerNames.join('、') || '未指定', 'zh-CN') || left.name.localeCompare(right.name, 'zh-CN')),
  [reportSourceTasks]);
  const completedMinutes = useMemo(() => completionRows.reduce((sum, row) => sum + (row.minutes || 0), 0), [completionRows]);
  const completedPeople = useMemo(() => new Set(completionRows.flatMap(row => row.ownerIds.length ? row.ownerIds : row.ownerNames)).size, [completionRows]);
  const statusCards = [
    { label: '已完成', count: totals.completed, hours: totals.completedHours, icon: CheckCircle2, tone: 'text-emerald-400', toneKey: 'green', background: 'from-emerald-950/45 to-[#0f1723]' },
    { label: '进行中', count: totals.inProgress, hours: totals.inProgressHours, icon: PlayCircle, tone: 'text-blue-400', toneKey: 'blue', background: 'from-blue-950/50 to-[#0f1723]' },
    { label: '未开始', count: totals.notStarted, hours: totals.notStartedHours, icon: Clock3, tone: 'text-slate-400', toneKey: 'slate', background: 'from-slate-800/70 to-[#0f1723]' },
    { label: '已延期（另计）', count: totals.overdue, hours: totals.overdueHours, icon: AlertTriangle, tone: 'text-red-400', toneKey: 'red', background: 'from-red-950/45 to-[#0f1723]' },
  ];

  return (
    <div className="ops-page space-y-5">
      <div className="ops-page-header">
        <div>
          <div className="ops-kicker">
            <BarChart3 className="h-4 w-4" /> 任务数据中心
          </div>
          <h1 className="ops-title">任务看板</h1>
          <p className="ops-subtitle">汇总日常登记、专属任务、平台活动、固定工作、会议和巡店；同一任务只计一次</p>
        </div>
        <Button variant="outline" onClick={loadTasks} disabled={loading} className="w-fit">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          刷新数据
        </Button>
      </div>

      <div className="flex w-fit rounded-xl border border-slate-700 bg-slate-900/80 p-1">
        <button type="button" onClick={() => setPageMode('board')} className={`rounded-lg px-5 py-2 text-sm font-semibold transition ${pageMode === 'board' ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/30' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
          任务看板
        </button>
        <button type="button" onClick={() => setPageMode('completed')} className={`rounded-lg px-5 py-2 text-sm font-semibold transition ${pageMode === 'completed' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/30' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
          已完成报表
        </button>
      </div>

      <Card className="ops-filter-panel">
        <CardContent className="flex flex-col gap-4 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="space-y-1.5 text-xs font-medium text-slate-400">
              年份
              <select value={year} onChange={event => setYear(Number(event.target.value))} className="h-10 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-white outline-none transition focus:border-sky-500">
                {years.map(value => <option key={value} value={value}>{value}年</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-slate-400">
              月份
              <select value={month} onChange={event => setMonth(Number(event.target.value))} className="h-10 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-white outline-none transition focus:border-sky-500">
                {Array.from({ length: 12 }, (_, index) => index + 1).map(value => <option key={value} value={value}>{value}月</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-slate-400">
              负责人
              <span className="relative block">
                <UserRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <select value={ownerId} onChange={event => setOwnerId(event.target.value)} className="h-10 w-full rounded-lg border border-slate-600 bg-slate-800 pl-9 pr-3 text-sm text-white outline-none transition focus:border-sky-500">
                  <option value="all">{scope === 'all' ? '全部负责人' : '本人任务'}</option>
                  {owners.map(owner => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                </select>
              </span>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-slate-400">任务来源
              <select aria-label="任务来源" value={source} onChange={event => setSource(event.target.value)} className="h-10 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-white">
                <option value="all">全部来源</option>{Object.entries(BOARD_SOURCES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
          {pageMode === 'board' ? <div className="flex rounded-xl border border-[#344047] bg-[#141a1e]/80 p-1">
            {([['day', '按天'], ['week', '按周'], ['month', '当月']] as const).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setViewMode(value)} className={`min-w-20 rounded-lg px-4 py-2 text-sm font-medium transition ${viewMode === value ? 'bg-[#2563eb] text-white shadow-md shadow-blue-950/30' : 'text-[#7f8b9d] hover:bg-[#162131] hover:text-[#f4f7fb]'}`}>
                {label}
              </button>
            ))}
          </div> : <div className="grid w-full gap-2 sm:grid-cols-3 xl:w-auto">
            <select aria-label="完成日期" value={reportDay} onChange={event => setReportDay(event.target.value)} className="h-10 min-w-36 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-white">
              <option value="all">全月完成日期</option>
              {Array.from({ length: new Date(year, month, 0).getDate() }, (_, index) => `${year}-${pad(month)}-${pad(index + 1)}`).map(date => <option key={date} value={date}>{date}</option>)}
            </select>
            <select aria-label="品牌筛选" value={brandFilter} onChange={event => setBrandFilter(event.target.value)} className="h-10 min-w-32 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-white">
              <option value="all">全部品牌</option>{reportBrands.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select aria-label="平台筛选" value={platformFilter} onChange={event => setPlatformFilter(event.target.value)} className="h-10 min-w-32 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-white">
              <option value="all">全部平台</option>{reportPlatforms.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>}
        </CardContent>
      </Card>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}

      {pageMode === 'completed' && <div className="space-y-5">
        <Card className="border-emerald-500/25 bg-emerald-950/10"><CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-white"><CheckCircle2 className="h-5 w-5 text-emerald-400" />已完成报表</h2>
              <p className="mt-1 text-xs text-slate-400">按实际完成日期汇总；每日巡店每家店铺每天只算一项任务，不再拆分巡店内容。</p>
            </div>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">{year}年{month}月{reportDay === 'all' ? '' : ` · ${Number(reportDay.slice(-2))}日`}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3"><p className="text-xs text-slate-500">完成记录</p><p className="mt-1 text-xl font-semibold text-white">{completionRows.length} 项</p></div>
            <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3"><p className="text-xs text-slate-500">完成人数</p><p className="mt-1 text-xl font-semibold text-white">{completedPeople} 人</p></div>
            <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3"><p className="text-xs text-slate-500">已知统计用时</p><p className="mt-1 text-xl font-semibold text-emerald-300">{formatMinutes(completedMinutes)}</p></div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3"><p className="text-xs text-amber-300">历史日期待补录</p><p className="mt-1 text-xl font-semibold text-amber-200">{missingCompletionTasks.length} 项</p></div>
          </div>
          <p className="text-xs leading-5 text-slate-500">同一任务同步到多个页面只统计一次；模板、隐藏、取消和删除任务不统计。没有实际完成日期的历史任务不会用计划日期代替。</p>
        </CardContent></Card>

        <Card>
          <CardHeader className="border-b border-slate-800 pb-4"><CardTitle className="text-base">完成明细</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[68vh] overflow-auto" tabIndex={0} role="region" aria-label="已完成任务报表，可滚动查看">
              <table className="w-full min-w-[1180px] text-xs">
                <thead className="sticky top-0 z-10 bg-[#131e2d] text-slate-400"><tr className="border-b border-slate-700">
                  {['完成日期', '负责人', '来源板块', '项目', '品牌', '平台', '已完成工作', '用时'].map(label => <th key={label} className="px-3 py-3 text-left font-medium">{label}</th>)}
                </tr></thead>
                <tbody>{completionRows.map((row, index) => <tr key={row.id} className={`border-b border-slate-800/90 ${index % 2 ? 'bg-slate-900/45' : 'bg-slate-950/20'} hover:bg-emerald-950/20`}>
                  <td className="whitespace-nowrap px-3 py-3 font-medium text-emerald-300">{row.date}</td>
                  <td className="px-3 py-3 text-white">{row.ownerNames.join('、') || '未指定'}</td>
                  <td className="px-3 py-3"><span className="rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-slate-300">{row.sourceLabel}</span></td>
                  <td className="px-3 py-3 text-slate-300">{row.project || '—'}</td>
                  <td className="px-3 py-3 text-slate-300">{row.brand || '—'}</td>
                  <td className="px-3 py-3 text-slate-300">{row.platform || '—'}</td>
                  <td className="max-w-[360px] px-3 py-3"><p className="font-medium text-white">{row.name}</p>{row.detail && <p className="mt-1 line-clamp-2 text-slate-500">{row.detail}</p>}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-sky-300">{row.minutes == null ? '时长不确定' : formatMinutes(row.minutes)}</td>
                </tr>)}</tbody>
              </table>
            </div>
            {!loading && completionRows.length === 0 && <div className="flex flex-col items-center gap-2 px-4 py-12 text-center"><CheckCircle2 className="h-9 w-9 text-slate-700" /><p className="text-sm text-slate-400">当前条件下没有带实际完成日期的记录</p><p className="text-xs text-slate-600">可以切换月份、负责人、来源、品牌或平台查看</p></div>}
          </CardContent>
        </Card>

        <Card><CardContent className="p-4"><details open={missingCompletionTasks.length > 0}><summary className="cursor-pointer text-sm font-semibold text-amber-200">历史已完成但日期待补录（{missingCompletionTasks.length}项）</summary>
          <p className="mt-2 text-xs text-slate-500">这些任务已经是完成状态，但没有可靠的实际完成日期，因此不进入上方按日统计。</p>
          {missingCompletionTasks.length > 0 && <div className="mt-3 max-h-[45vh] overflow-auto"><table className="w-full min-w-[900px] text-xs"><thead className="sticky top-0 bg-[#131e2d]"><tr>{['负责人', '来源板块', '任务', '项目', '品牌', '平台', '计划日期'].map(label => <th key={label} className="p-2 text-left text-slate-400">{label}</th>)}</tr></thead><tbody>
            {missingCompletionTasks.map(task => <tr key={task.id} className="border-b border-slate-800"><td className="p-2">{task.ownerNames.join('、') || '未指定'}</td><td className="p-2">{task.reportSource || BOARD_SOURCES[task.source]}</td><td className="p-2 text-white">{task.name}</td><td className="p-2">{task.project || '—'}</td><td className="p-2">{task.brand || '—'}</td><td className="p-2">{task.platform || '—'}</td><td className="p-2">{task.dueDate || '待定'}</td></tr>)}
          </tbody></table></div>}
        </details></CardContent></Card>
      </div>}

      <div className={pageMode === 'board' ? 'contents' : 'hidden'}>
      <Card><CardContent className="p-4 space-y-3">
        <details><summary className="cursor-pointer font-semibold text-sm">统计规则与累计说明（点击展开）</summary>
          <ul className="mt-3 space-y-2 text-xs leading-6 text-slate-400">
            <li>范围：日常登记、S级活动、日常专属、平台活动、固定流程子任务、每周/每月工作、会议、每日巡店。S级视觉、S级运营和日常视觉属于对应专属任务视图，不重复计数；流程抬头、骨架、配置表和个人AI建议镜像不计数；模板、隐藏、取消及已删除任务不计入。</li>
            <li>计数：一条实际任务算一项；同一任务同步到多个页面仍算一次。多人任务在全部负责人视图只算一次，个人数量不能直接相加。</li>
            <li>周期：固定工作和周期会议按“记录＋执行日期”展开；从现存记录建立的周/月或可追溯历史周期开始，不虚构建立之前的次数。短月29–31号按月末计算，提醒日期不新增任务。</li>
            <li>巡店：已保存店铺月表按“店铺＋日期”计算，一家店铺一天只算一项；全部巡店项登记完成才算店铺完成，部分完成算进行中。报表只认带完整日期的登记，不再用旧列号推算日期；未保存的店铺表不纳入。</li>
            <li>日期：当月按计划结束/执行日期归属，不按任务持续天数反复叠加；待定日期独立展示，不用开始/创建日期冒充截止日期。</li>
            <li>累计：含截至所选月末的现存可追溯任务及待定任务，不等于完整历史档案。修改、刷新、跨月未完成不会新增计数；周期历史只按现存记录追溯，已删除旧记录无法重建。</li>
            <li>状态：任务数量＝已完成＋进行中＋未开始＋历史未记录。延期是额外标记，可与进行中/未开始重叠，不再相加；未知历史不猜测完成或延期。</li>
            <li>工时：只加已知正数分钟；时长不确定仍计任务数，单列未知数量，不按0分钟任务处理。完成率＝已完成÷状态已知任务数；平均进度也只统计已知状态，完成任务按100%。</li>
            <li>本页是计划到期统计，不是实际完成月份统计；现有记录缺少真实完成时间，不用计划日期推算完成日期。管理员可查看全部，普通账号仅返回本人执行任务。</li>
          </ul>
        </details>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 text-sm">
          <div>截至{year}年{month}月末累计<p className="mt-1 font-semibold text-white">{cumulative.total} 项</p></div>
          <div>独立日期待定（不计当月）<p className="mt-1 font-semibold text-white">{pendingTasks.length} 项</p></div>
          <div>当月时长不确定<p className="mt-1 font-semibold text-white">{totals.unknownDuration} 项</p></div>
          <div>当月历史状态未记录<p className="mt-1 font-semibold text-white">{totals.unrecorded} 项</p></div>
        </div>
        <p className="text-xs text-slate-500">累计按当前来源及负责人筛选，含所选月未来计划，并非截至今天的已完成数量。下方当月统计不含日期待定。</p>
        {warnings.map(warning => <p key={warning} className="text-xs text-amber-300">{warning}</p>)}
        <div className="flex flex-wrap gap-3 text-xs text-slate-400">{Object.entries(BOARD_SOURCES).map(([key, label]) => <span key={key}>{label}：{monthTasks.filter(task => task.source === key).length} 项</span>)}</div>
      </CardContent></Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {statusCards.map(item => {
          const Icon = item.icon;
          return (
            <Card key={item.label} data-tone={item.toneKey} className={`status-summary-card bg-gradient-to-br ${item.background}`}>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">{item.label}</p>
                  <div className="mt-1 flex items-end gap-2">
                    <strong className="text-2xl text-white">{item.count}</strong>
                    <span className="pb-0.5 text-xs text-slate-400">项 / {formatMinutes(item.hours)}</span>
                  </div>
                </div>
                <div className={`rounded-xl border border-white/10 bg-slate-950/35 p-2.5 ${item.tone}`}><Icon className="h-5 w-5" /></div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: '当月任务数量', value: `${totals.total} 项`, icon: ListChecks, color: 'text-[#74627f]' },
          { label: '已知预估时间', value: formatMinutes(totals.hours), icon: Clock3, color: 'text-[#9b7548]' },
          { label: '完成率', value: `${totals.completionRate.toFixed(1)}%`, icon: CheckCircle2, color: 'text-emerald-400' },
          { label: '平均进度', value: `${totals.averageProgress.toFixed(1)}%`, icon: BarChart3, color: 'text-[#526b7a]' },
        ].map(item => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="flex items-center gap-3 rounded-xl border border-[#344047]/80 bg-[#171e22]/85 p-3.5 shadow-[0_8px_20px_rgba(0,0,0,0.14)]">
              <Icon className={`h-5 w-5 ${item.color}`} />
              <div><p className="text-[11px] text-[#7f8b9d]">{item.label}</p><p className="font-semibold text-[#f4f7fb]">{item.value}</p></div>
            </div>
          );
        })}
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between border-b border-[#27364b]/80 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-4 w-4 text-blue-400" />{viewMode === 'day' ? '每日统计' : viewMode === 'week' ? '每周统计' : '当月统计'}</CardTitle>
            <p className="mt-1 text-xs text-[#7f8b9d]">延期另计，不与基础状态相加；工时只加已知分钟。完成率和平均进度不含历史未记录任务。</p>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-[65vh] overflow-auto" tabIndex={0} role="region" aria-label="任务统计表，可滚动查看，表头固定">
            <table className="w-full min-w-[1120px] text-sm">
              <thead className="sticky top-0 z-10 bg-[#131e2d]">
                <tr className="border-b border-[#27364b] bg-[#131e2d] text-xs text-[#91a0b3]">
                  <th className="px-4 py-3 text-left font-medium">统计周期</th>
                  <th className="px-3 py-3 text-center font-medium">任务数量</th>
                  <th className="px-3 py-3 text-center font-medium">预估工时</th>
                  <th className="px-3 py-3 text-center font-medium text-emerald-400">已完成</th>
                  <th className="px-3 py-3 text-center font-medium text-blue-400">进行中</th>
                  <th className="px-3 py-3 text-center font-medium">未开始</th>
                  <th className="px-3 py-3 text-center font-medium">历史未记录</th>
                  <th className="px-3 py-3 text-center font-medium text-red-400">延期（另计）</th>
                  <th className="px-3 py-3 text-center font-medium">延期天数</th>
                  <th className="px-3 py-3 text-center font-medium">完成率</th>
                  <th className="px-4 py-3 text-center font-medium">平均进度</th>
                </tr>
              </thead>
              <tbody>
                {periodRows.map((row, index) => (
                  <tr key={row.key} className={`border-b border-[#27364b]/75 transition hover:bg-[#162a46]/70 ${index % 2 ? 'bg-[#111b29]/70' : 'bg-[#0d1520]/75'}`}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{row.label}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{row.sublabel}</p>
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-white">{row.total}</td>
                    <td className="px-3 py-3 text-center text-amber-400">{formatMinutes(row.hours)}{row.unknownDuration > 0 && <p className="mt-1 text-xs text-slate-400">另 {row.unknownDuration} 项时长不确定</p>}</td>
                    <td className="px-3 py-3 text-center"><MetricValue count={row.completed} hours={row.completedHours} /></td>
                    <td className="px-3 py-3 text-center"><MetricValue count={row.inProgress} hours={row.inProgressHours} /></td>
                    <td className="px-3 py-3 text-center"><MetricValue count={row.notStarted} hours={row.notStartedHours} /></td>
                    <td className="px-3 py-3 text-center text-slate-400">{row.unrecorded} 项</td>
                    <td className="px-3 py-3 text-center"><MetricValue count={row.overdue} hours={row.overdueHours} /></td>
                    <td className="px-3 py-3 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${row.overdueDays ? 'bg-red-950/55 text-red-300' : 'bg-slate-800 text-slate-400'}`}>
                        <TimerReset className="h-3.5 w-3.5" />{row.overdueDays} 天
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center"><span className="font-medium text-emerald-400">{row.completionRate.toFixed(1)}%</span></td>
                    <td className="px-4 py-3">
                      <div className="mx-auto flex w-28 items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#233147]"><div className="h-full rounded-full bg-gradient-to-r from-[#60a5fa] to-[#2563eb]" style={{ width: `${row.averageProgress}%` }} /></div>
                        <span className="w-12 text-right text-xs text-slate-300">{row.averageProgress.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!loading && totals.total === 0 && (
            <div className="flex flex-col items-center gap-2 border-t border-slate-800 px-4 py-10 text-center">
              <ListChecks className="h-8 w-8 text-slate-600" />
              <p className="text-sm text-slate-400">当前筛选条件下没有任务</p>
              <p className="text-xs text-slate-600">可切换年份、月份或负责人查看其他数据</p>
            </div>
          )}
        </CardContent>
      </Card>
      <Card><CardContent className="p-4"><details><summary className="cursor-pointer text-sm font-semibold">核对任务明细：当月 {monthTasks.length} 项，独立待定 {pendingTasks.length} 项</summary>
        <div className="mt-3 max-h-[65vh] overflow-auto"><table className="w-full min-w-[700px] text-xs"><thead className="sticky top-0 z-10 bg-[#131e2d]"><tr>{['任务名称', '来源', '计划日期', '执行人', '状态', '预估时间'].map(label => <th key={label} className="p-2 text-left">{label}</th>)}</tr></thead><tbody>
          {detailTasks.slice((detailPage - 1) * 100, detailPage * 100).map(task => <tr key={task.id} className="border-b border-[#27364b]"><td className="p-2">{task.name}</td><td className="p-2">{BOARD_SOURCES[task.source]}</td><td className="p-2">{task.dueDate || '待定（不计当月）'}</td><td className="p-2">{task.ownerNames.join('、') || '未指定'}</td><td className="p-2">{{ completed: '已完成', in_progress: '进行中', not_started: '未开始', unknown: '历史未记录' }[task.status]}</td><td className="p-2">{task.minutes == null ? '时长不确定' : formatMinutes(task.minutes)}</td></tr>)}
        </tbody></table></div>
        <div className="mt-3 flex items-center gap-3"><Button size="sm" variant="outline" disabled={detailPage <= 1} onClick={() => setDetailPage(page => page - 1)}>上一页</Button><span className="text-xs text-slate-400">{detailPage}/{Math.max(1, Math.ceil(detailTasks.length / 100))} 页 · 每页100项</span><Button size="sm" variant="outline" disabled={detailPage * 100 >= detailTasks.length} onClick={() => setDetailPage(page => page + 1)}>下一页</Button></div>
      </details></CardContent></Card>
      </div>
    </div>
  );
}
