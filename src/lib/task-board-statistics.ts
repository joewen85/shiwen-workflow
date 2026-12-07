export const BOARD_SOURCES = { work: '日常登记', activity: 'S级活动', daily: '日常专属', platformActivity: '平台活动', fixedFlow: '固定流程', weekly: '每周工作', monthly: '每月工作', meeting: '会议', patrol: '每日巡店' } as const;
export type BoardSource = keyof typeof BOARD_SOURCES;
export type BoardTask = {
  id: string;
  name: string;
  source: BoardSource;
  reportSource?: string;
  dueDate: string | null;
  createdDate: string | null;
  status: 'completed' | 'in_progress' | 'not_started' | 'unknown';
  progress: number;
  minutes: number | null;
  ownerIds: string[];
  ownerNames: string[];
  project: string;
  brand: string;
  platform: string;
  workContent: string;
  completionDates: string[];
  storeName?: string;
};
export function boardToday(input = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(input);
  const get = (key: string) => parts.find(part => part.type === key)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function boardOverdueDays(task: BoardTask, today: string) {
  if (!task.dueDate || task.status === 'completed' || task.status === 'unknown') return 0;
  return Math.max(0, Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(task.dueDate + 'T00:00:00Z')) / 86400000));
}
export function boardStats(tasks: BoardTask[], today: string) {
  const rows = [...new Map(tasks.map(task => [task.id, task])).values()];
  const completed = rows.filter(task => task.status === 'completed' && task.completionDates.length > 0), inProgress = rows.filter(task => task.status === 'in_progress');
  const notStarted = rows.filter(task => task.status === 'not_started'), unrecorded = rows.filter(task => task.status === 'unknown');
  const completedWithoutDate = rows.filter(task => task.status === 'completed' && task.completionDates.length === 0);
  const overdue = rows.filter(task => boardOverdueDays(task, today) > 0);
  const minutes = (items: BoardTask[]) => items.reduce((sum, task) => sum + (task.minutes || 0), 0), unknownRows = [...unrecorded, ...completedWithoutDate], known = rows.length - unknownRows.length;
  return { total: rows.length, hours: minutes(rows), unknownDuration: rows.filter(task => task.minutes == null).length,
    completed: completed.length, completedHours: minutes(completed), inProgress: inProgress.length, inProgressHours: minutes(inProgress),
    notStarted: notStarted.length, notStartedHours: minutes(notStarted), overdue: overdue.length, overdueHours: minutes(overdue),
    overdueDays: overdue.reduce((sum, task) => sum + boardOverdueDays(task, today), 0), unrecorded: unknownRows.length,
    completionRate: known ? completed.length / known * 100 : 0,
    averageProgress: known ? rows.filter(task => task.status !== 'unknown' && !(task.status === 'completed' && task.completionDates.length === 0)).reduce((sum, task) => sum + task.progress, 0) / known : 0 };
}
