'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronLeft, ChevronRight, Save, Download, Plus, Trash2 } from 'lucide-react';

// 班次类型
type ShiftType = '早前' | '早后' | '晚前' | '晚后' | '中后' | '早' | '休' | '请假' | '离职' | '';

// 员工类型
interface Employee {
  id: number;
  name: string;
  position: string;
}

// 排班数据类型
type ScheduleData = Record<string, ShiftType>;

// 班次颜色映射
const shiftColors: Record<string, string> = {
  '早前': 'bg-green-600 text-white',
  '早后': 'bg-orange-500 text-white',
  '晚前': 'bg-green-700 text-white',
  '晚后': 'bg-orange-600 text-white',
  '中后': 'bg-blue-500 text-white',
  '早': 'bg-green-400 text-white',
  '休': 'bg-gray-500 text-white',
  '请假': 'bg-red-500 text-white',
  '离职': 'bg-gray-700 text-white',
};

// 获取某月天数
function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

// 获取星期几
function getDayOfWeek(year: number, month: number, day: number): string {
  const days = ['日', '一', '二', '三', '四', '五', '六'];
  return days[new Date(year, month - 1, day).getDay()];
}

// 2026年节日列表
const HOLIDAYS_2026: Record<string, string> = {
  '2026-01-01': '元旦',
  '2026-01-24': '除夕',
  '2026-01-25': '春节',
  '2026-01-26': '春节',
  '2026-01-27': '春节',
  '2026-01-28': '春节',
  '2026-01-29': '春节',
  '2026-01-30': '春节',
  '2026-01-31': '春节',
  '2026-02-14': '情人节',
  '2026-04-05': '清明',
  '2026-04-06': '清明',
  '2026-04-07': '清明',
  '2026-05-01': '劳动节',
  '2026-05-02': '劳动节',
  '2026-05-03': '劳动节',
  '2026-05-31': '端午节',
  '2026-06-01': '端午节',
  '2026-06-02': '端午节',
  '2026-09-25': '中秋节',
  '2026-09-26': '中秋节',
  '2026-09-27': '中秋节',
  '2026-10-01': '国庆节',
  '2026-10-02': '国庆节',
  '2026-10-03': '国庆节',
  '2026-10-04': '国庆节',
  '2026-10-05': '国庆节',
  '2026-10-06': '国庆节',
  '2026-10-07': '国庆节',
};

// 获取节日名称
function getHoliday(year: number, month: number, day: number): string {
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return HOLIDAYS_2026[dateStr] || '';
}

// 计算班次工时（小时）
function getShiftHours(shiftType: string, position: string): number {
  const hoursMap: Record<string, number> = {
    '早前': 7.5,  // 售前早班 8:30-16:00
    '早后': 7.5,  // 售后早班 8:30-16:00
    '晚前': 7.5,  // 售前晚班 16:00-23:30
    '晚后': 7.5,  // 售后晚班 16:00-23:30
    '中后': 8,    // 售前中班 11:00-19:00
    '早': 7.5,    // 通用早班
  };
  return hoursMap[shiftType] || 0;
}

// 统计数据类型
interface ShiftStats {
  attendanceDays: number;  // 出勤天数
  totalHours: number;      // 总工时
  leaveDays: number;       // 请假天数
  restDays: number;        // 休息天数
  earlyBeforeDays: number; // 早前天数
  earlyAfterDays: number;  // 早后天数
  lateBeforeDays: number;  // 晚前天数
  lateAfterDays: number;   // 晚后天数
  middleAfterDays: number; // 中后天数
  earlyDays: number;       // 早天数
  holidayOvertimeDays: number; // 节假日加班天数
}

// 计算统计数据
function calculateStats(scheduleData: ScheduleData, employeeName: string, position: string, year: number, month: number, daysInMonth: number): ShiftStats {
  const stats: ShiftStats = {
    attendanceDays: 0,
    totalHours: 0,
    leaveDays: 0,
    restDays: 0,
    earlyBeforeDays: 0,
    earlyAfterDays: 0,
    lateBeforeDays: 0,
    lateAfterDays: 0,
    middleAfterDays: 0,
    earlyDays: 0,
    holidayOvertimeDays: 0,
  };

  for (let day = 1; day <= daysInMonth; day++) {
    const shift = scheduleData[`${employeeName}-${day}`] || '';
    const holiday = getHoliday(year, month, day);

    // 统计各类型天数
    if (shift === '请假') {
      stats.leaveDays++;
    } else if (shift === '休') {
      stats.restDays++;
    } else if (shift === '离职') {
      // 离职不计入统计
    } else if (shift) {
      stats.attendanceDays++;
      stats.totalHours += getShiftHours(shift, position);

      // 统计各班次类型
      if (shift === '早前') stats.earlyBeforeDays++;
      else if (shift === '早后') stats.earlyAfterDays++;
      else if (shift === '晚前') stats.lateBeforeDays++;
      else if (shift === '晚后') stats.lateAfterDays++;
      else if (shift === '中后') stats.middleAfterDays++;
      else if (shift === '早') stats.earlyDays++;

      // 节假日加班
      if (holiday) {
        stats.holidayOvertimeDays++;
      }
    }
  }

  return stats;
}

// 默认员工列表
const defaultEmployees: Employee[] = [
  { id: 1, name: '曹维向', position: '售前' },
  { id: 2, name: '王哲', position: '售前' },
  { id: 3, name: '杨碧霞', position: '售后/售前' },
  { id: 4, name: '邓丽珍', position: '售后' },
  { id: 5, name: '余嘉欣', position: '售后' },
  { id: 6, name: '莫凤娇', position: '审单/打单' },
  { id: 7, name: '梁琦', position: '代发/物流跟踪' },
  { id: 8, name: '翁燕飞', position: '退件/拆包' },
];

// 8月份默认排班数据
const augustDefaultSchedule: ScheduleData = {
  // 曹维向 - 售前
  '曹维向-1': '晚前', '曹维向-2': '晚前', '曹维向-3': '休', '曹维向-4': '晚前', '曹维向-5': '晚前',
  '曹维向-6': '晚前', '曹维向-7': '晚前', '曹维向-8': '晚前', '曹维向-9': '晚前', '曹维向-10': '晚前',
  '曹维向-11': '晚前', '曹维向-12': '休', '曹维向-13': '晚前', '曹维向-14': '晚前', '曹维向-15': '晚前',
  '曹维向-16': '晚前', '曹维向-17': '晚前', '曹维向-18': '晚前', '曹维向-19': '休', '曹维向-20': '早前',
  '曹维向-21': '晚前', '曹维向-22': '晚前', '曹维向-23': '晚前', '曹维向-24': '晚前', '曹维向-25': '晚前',
  '曹维向-26': '休', '曹维向-27': '晚前', '曹维向-28': '晚前', '曹维向-29': '晚前', '曹维向-30': '晚前', '曹维向-31': '晚前',
  // 王哲 - 售前
  '王哲-1': '休', '王哲-2': '早前', '王哲-3': '早前', '王哲-4': '早前', '王哲-5': '早前',
  '王哲-6': '早前', '王哲-7': '早前', '王哲-8': '早前', '王哲-9': '休', '王哲-10': '早前',
  '王哲-11': '早前', '王哲-12': '早前', '王哲-13': '早前', '王哲-14': '休', '王哲-15': '早前',
  '王哲-16': '早前', '王哲-17': '早前', '王哲-18': '早前', '王哲-19': '早前', '王哲-20': '晚前',
  '王哲-21': '离职', '王哲-22': '离职', '王哲-23': '离职', '王哲-24': '离职', '王哲-25': '离职',
  '王哲-26': '离职', '王哲-27': '离职', '王哲-28': '离职', '王哲-29': '离职', '王哲-30': '离职', '王哲-31': '离职',
  // 杨碧霞 - 售后/售前
  '杨碧霞-1': '早前', '杨碧霞-2': '早后', '杨碧霞-3': '晚前', '杨碧霞-4': '晚后', '杨碧霞-5': '晚后',
  '杨碧霞-6': '中后', '杨碧霞-7': '休', '杨碧霞-8': '休', '杨碧霞-9': '早前', '杨碧霞-10': '晚后',
  '杨碧霞-11': '晚后', '杨碧霞-12': '晚前', '杨碧霞-13': '中后', '杨碧霞-14': '早前', '杨碧霞-15': '早后',
  '杨碧霞-16': '早后', '杨碧霞-17': '早后', '杨碧霞-18': '早后', '杨碧霞-19': '晚前', '杨碧霞-20': '休',
  '杨碧霞-21': '早前', '杨碧霞-22': '早前', '杨碧霞-23': '早前', '杨碧霞-24': '早前', '杨碧霞-25': '早前',
  '杨碧霞-26': '早前', '杨碧霞-27': '早前', '杨碧霞-28': '晚后', '杨碧霞-29': '休', '杨碧霞-30': '早前', '杨碧霞-31': '早前',
  // 邓丽珍 - 售后
  '邓丽珍-1': '晚前', '邓丽珍-2': '晚后', '邓丽珍-3': '晚后', '邓丽珍-4': '中后', '邓丽珍-5': '休',
  '邓丽珍-6': '晚后', '邓丽珍-7': '晚后', '邓丽珍-8': '晚后', '邓丽珍-9': '晚后', '邓丽珍-10': '中后',
  '邓丽珍-11': '早后', '邓丽珍-12': '早后', '邓丽珍-13': '早后', '邓丽珍-14': '早后', '邓丽珍-15': '中后',
  '邓丽珍-16': '休', '邓丽珍-17': '休', '邓丽珍-18': '晚后', '邓丽珍-19': '晚后', '邓丽珍-20': '晚后',
  '邓丽珍-21': '晚后', '邓丽珍-22': '晚后', '邓丽珍-23': '晚后', '邓丽珍-24': '晚后', '邓丽珍-25': '中后',
  '邓丽珍-26': '中后', '邓丽珍-27': '休', '邓丽珍-28': '早后', '邓丽珍-29': '中后', '邓丽珍-30': '早后', '邓丽珍-31': '早后',
  // 余嘉欣 - 售后
  '余嘉欣-1': '早后', '余嘉欣-2': '休', '余嘉欣-3': '早后', '余嘉欣-4': '早后', '余嘉欣-5': '早后',
  '余嘉欣-6': '早后', '余嘉欣-7': '早后', '余嘉欣-8': '早后', '余嘉欣-9': '早后', '余嘉欣-10': '早后',
  '余嘉欣-11': '休', '余嘉欣-12': '晚后', '余嘉欣-13': '晚后', '余嘉欣-14': '晚后', '余嘉欣-15': '晚后',
  '余嘉欣-16': '晚后', '余嘉欣-17': '晚后', '余嘉欣-18': '休', '余嘉欣-19': '早后', '余嘉欣-20': '早后',
  '余嘉欣-21': '早后', '余嘉欣-22': '早后', '余嘉欣-23': '早后', '余嘉欣-24': '早后', '余嘉欣-25': '休',
  '余嘉欣-26': '晚前', '余嘉欣-27': '中后', '余嘉欣-28': '早前', '余嘉欣-29': '早前', '余嘉欣-30': '晚后', '余嘉欣-31': '晚后',
  // 莫凤娇 - 审单/打单
  '莫凤娇-1': '早后', '莫凤娇-2': '早后', '莫凤娇-3': '早后', '莫凤娇-4': '早后', '莫凤娇-5': '早后',
  '莫凤娇-6': '休', '莫凤娇-7': '早后', '莫凤娇-8': '早后', '莫凤娇-9': '早后', '莫凤娇-10': '早后',
  '莫凤娇-11': '早后', '莫凤娇-12': '休', '莫凤娇-13': '早后', '莫凤娇-14': '早后', '莫凤娇-15': '早后',
  '莫凤娇-16': '早后', '莫凤娇-17': '早后', '莫凤娇-18': '早后', '莫凤娇-19': '早后', '莫凤娇-20': '早后',
  '莫凤娇-21': '休', '莫凤娇-22': '早后', '莫凤娇-23': '早后', '莫凤娇-24': '早后', '莫凤娇-25': '早后',
  '莫凤娇-26': '早后', '莫凤娇-27': '早后', '莫凤娇-28': '休', '莫凤娇-29': '早后', '莫凤娇-30': '早后', '莫凤娇-31': '早后',
  // 梁琦 - 代发/物流跟踪
  '梁琦-1': '早', '梁琦-2': '早', '梁琦-3': '早', '梁琦-4': '早', '梁琦-5': '休',
  '梁琦-6': '早', '梁琦-7': '早', '梁琦-8': '早', '梁琦-9': '早', '梁琦-10': '早',
  '梁琦-11': '早', '梁琦-12': '早', '梁琦-13': '早', '梁琦-14': '早', '梁琦-15': '早',
  '梁琦-16': '早', '梁琦-17': '早', '梁琦-18': '早', '梁琦-19': '早', '梁琦-20': '早',
  '梁琦-21': '早', '梁琦-22': '早', '梁琦-23': '早', '梁琦-24': '早', '梁琦-25': '早',
  '梁琦-26': '早', '梁琦-27': '早', '梁琦-28': '早', '梁琦-29': '早', '梁琦-30': '早', '梁琦-31': '早',
  // 翁燕飞 - 退件/拆包
  '翁燕飞-1': '早', '翁燕飞-2': '早', '翁燕飞-3': '早', '翁燕飞-4': '早', '翁燕飞-5': '早',
  '翁燕飞-6': '早', '翁燕飞-7': '早', '翁燕飞-8': '早', '翁燕飞-9': '早', '翁燕飞-10': '早',
  '翁燕飞-11': '早', '翁燕飞-12': '早', '翁燕飞-13': '早', '翁燕飞-14': '早', '翁燕飞-15': '早',
  '翁燕飞-16': '早', '翁燕飞-17': '早', '翁燕飞-18': '请假', '翁燕飞-19': '请假', '翁燕飞-20': '早',
  '翁燕飞-21': '早', '翁燕飞-22': '早', '翁燕飞-23': '早', '翁燕飞-24': '早', '翁燕飞-25': '早',
  '翁燕飞-26': '早', '翁燕飞-27': '早', '翁燕飞-28': '早', '翁燕飞-29': '早', '翁燕飞-30': '早', '翁燕飞-31': '早',
};

export default function ShiftSchedulePage() {
  const { session } = useAuth();
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(8);
  const [employees, setEmployees] = useState<Employee[]>(defaultEmployees);
  const [scheduleData, setScheduleData] = useState<ScheduleData>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [autoFilled, setAutoFilled] = useState(false);

  const daysInMonth = getDaysInMonth(year, month);

  const fetchData = useCallback(async () => {
    try {
      if (!session?.access_token) return;

      const res = await fetch(`/api/shift-schedules?year=${year}&month=${month}`, {
        headers: { 'x-session': session.access_token },
      });

      if (res.ok) {
        const data = await res.json();
        const scheduleMap: ScheduleData = {};
        (data.schedules || []).forEach((s: any) => {
          scheduleMap[`${s.employee_name}-${s.day}`] = s.shift_type;
        });
        setScheduleData(scheduleMap);
        // 如果有数据，标记为已加载
        if (Object.keys(scheduleMap).length > 0) {
          setAutoFilled(true);
        }
      }
    } catch (error) {
      console.error('获取排班数据失败:', error);
    } finally {
      setLoading(false);
    }
  }, [session, year, month]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleShiftChange = (employeeName: string, day: number, shiftType: ShiftType) => {
    setScheduleData(prev => ({
      ...prev,
      [`${employeeName}-${day}`]: shiftType,
    }));
  };

  const handleSave = async () => {
    if (!session?.access_token) return;

    setSaving(true);
    try {
      const schedules = Object.entries(scheduleData)
        .filter(([_, value]) => value !== '')
        .map(([key, value]) => {
          const [employeeName, day] = key.split('-');
          const employee = employees.find(e => e.name === employeeName);
          return {
            year,
            month,
            employee_name: employeeName,
            position: employee?.position || '',
            day: parseInt(day),
            shift_type: value,
          };
        });

      const res = await fetch('/api/shift-schedules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({ year, month, schedules }),
      });

      if (res.ok) {
        alert('保存成功');
      } else {
        const error = await res.json();
        alert(`保存失败：${error.error}`);
      }
    } catch (error) {
      console.error('保存排班数据失败:', error);
      alert('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleEmployeeChange = (index: number, field: 'name' | 'position', value: string) => {
    const newEmployees = [...employees];
    newEmployees[index] = { ...newEmployees[index], [field]: value };
    setEmployees(newEmployees);
  };

  const handleInsertRow = (index: number) => {
    const newEmployees = [...employees];
    const newId = Math.max(...employees.map(e => e.id)) + 1;
    newEmployees.splice(index + 1, 0, { id: newId, name: '', position: '' });
    setEmployees(newEmployees);
  };

  const handleDeleteRow = (index: number) => {
    if (employees.length <= 1) {
      alert('至少保留一行');
      return;
    }
    const newEmployees = employees.filter((_, i) => i !== index);
    setEmployees(newEmployees);
  };

  const handleExport = () => {
    // 生成 CSV 内容
    const headers = ['序号', '姓名', '职位', '上月剩余休', ...Array.from({ length: daysInMonth }, (_, i) => `${i + 1}日`)];
    const rows = employees.map((employee, index) => {
      return [
        index + 1,
        employee.name,
        employee.position,
        '-',
        ...Array.from({ length: daysInMonth }, (_, i) => scheduleData[`${employee.name}-${i + 1}`] || ''),
      ];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    // 添加 BOM 以支持中文
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `排班表_${year}年${month}月.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const prevMonth = () => {
    if (month === 1) {
      setYear(year - 1);
      setMonth(12);
    } else {
      setMonth(month - 1);
    }
    setAutoFilled(false);
  };

  const nextMonth = () => {
    if (month === 12) {
      setYear(year + 1);
      setMonth(1);
    } else {
      setMonth(month + 1);
    }
    setAutoFilled(false);
  };

  const shiftTypes: ShiftType[] = ['早前', '早后', '晚前', '晚后', '中后', '早', '休', '请假', '离职'];

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div>
        <h1 className="text-2xl font-bold text-white">客服排班</h1>
        <p className="text-sm text-slate-400 mt-1">管理客服人员的排班安排</p>
      </div>

      {/* 月份导航和班次说明 */}
      <div className="flex items-center justify-between bg-slate-800 rounded-lg p-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={prevMonth}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Select value={year.toString()} onValueChange={(v) => { setYear(parseInt(v)); setAutoFilled(false); }}>
            <SelectTrigger className="w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 5 }, (_, i) => 2024 + i).map(y => (
                <SelectItem key={y} value={y.toString()}>{y}年</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={month.toString()} onValueChange={(v) => { setMonth(parseInt(v)); setAutoFilled(false); }}>
            <SelectTrigger className="w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <SelectItem key={m} value={m.toString()}>{m}月</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={nextMonth}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="default"
            onClick={() => {
              setScheduleData({ ...augustDefaultSchedule });
              setAutoFilled(true);
            }}
          >
            填充默认排班
          </Button>
        </div>

        <div className="text-sm text-slate-300 space-y-1">
          <div><span className="text-slate-400">【售前】:</span> 早班 8:30-16:00, 中班 11:00-19:00, 晚班 16:00-23:30</div>
          <div><span className="text-slate-400">【售后】:</span> 早班 8:30-16:00, 中班 11:30-19:00, 晚班 16:00-23:30</div>
          <div><span className="text-slate-400">【注】:</span> 活动期间会调整上下班时间</div>
        </div>
      </div>

      {/* 排班表格 */}
      <div className="bg-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-700">
                <th className="border border-slate-600 p-1 text-white text-xs font-medium sticky left-0 bg-slate-700 z-10" style={{ minWidth: '32px' }}>序号</th>
                <th className="border border-slate-600 p-1 text-white text-xs font-medium sticky left-[32px] bg-slate-700 z-10" style={{ minWidth: '48px' }}>姓名</th>
                <th className="border border-slate-600 p-1 text-white text-xs font-medium sticky left-[80px] bg-slate-700 z-10" style={{ minWidth: '64px' }}>职位</th>
                <th className="border border-slate-600 p-1 text-white text-xs font-medium" style={{ minWidth: '40px' }}>上月<br/>剩余休</th>
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
                  const dayOfWeek = getDayOfWeek(year, month, day);
                  const isWeekend = dayOfWeek === '六' || dayOfWeek === '日';
                  const holiday = getHoliday(year, month, day);
                  return (
                    <th key={day} className={`border border-slate-600 p-0.5 text-xs font-medium ${isWeekend ? 'text-red-400' : 'text-white'}`} style={{ minWidth: '28px', maxWidth: '28px' }}>
                      <div>{day}</div>
                      <div className="text-[8px] font-normal">{dayOfWeek}</div>
                      {holiday && <div className="text-[7px] text-red-400 font-normal">{holiday}</div>}
                    </th>
                  );
                })}
                <th className="border border-slate-600 p-1 text-white text-xs font-medium sticky right-0 bg-slate-700 z-10" style={{ minWidth: '40px' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((employee, index) => {
                const stats = calculateStats(scheduleData, employee.name, employee.position, year, month, daysInMonth);
                return (
                  <tr key={employee.id} className="hover:bg-slate-750">
                    <td className="border border-slate-600 p-1 text-center text-white text-xs sticky left-0 bg-slate-800 z-10" style={{ minWidth: '32px' }}>
                      <input
                        type="number"
                        value={employee.id}
                        onChange={(e) => {
                          const newEmployees = [...employees];
                          newEmployees[index] = { ...newEmployees[index], id: parseInt(e.target.value) || index + 1 };
                          setEmployees(newEmployees);
                        }}
                        className="w-8 bg-transparent text-center text-white text-xs border-none outline-none"
                      />
                    </td>
                    <td className="border border-slate-600 p-1 text-center text-white text-xs font-medium sticky left-[32px] bg-slate-800 z-10" style={{ minWidth: '48px' }}>
                      <input
                        type="text"
                        value={employee.name}
                        onChange={(e) => handleEmployeeChange(index, 'name', e.target.value)}
                        className="w-12 bg-transparent text-center text-white text-xs border-none outline-none"
                      />
                    </td>
                    <td className="border border-slate-600 p-1 text-center text-white text-xs sticky left-[80px] bg-slate-800 z-10" style={{ minWidth: '64px' }}>
                      <input
                        type="text"
                        value={employee.position}
                        onChange={(e) => handleEmployeeChange(index, 'position', e.target.value)}
                        className="w-16 bg-transparent text-center text-white text-xs border-none outline-none"
                      />
                    </td>
                    <td className="border border-slate-600 p-1 text-center text-slate-400 text-xs" style={{ minWidth: '40px' }}>-</td>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
                      const shiftType = scheduleData[`${employee.name}-${day}`] || '';
                      const colorClass = shiftColors[shiftType] || 'bg-slate-700';
                      const holiday = getHoliday(year, month, day);
                      return (
                        <td key={day} className="border border-slate-600 p-0 text-center relative" style={{ minWidth: '28px', maxWidth: '28px' }} title={holiday || ''}>
                          <select
                            value={shiftType}
                            onChange={(e) => handleShiftChange(employee.name, day, e.target.value as ShiftType)}
                            className={`w-full h-5 text-[8px] font-medium rounded-none border-none outline-none cursor-pointer appearance-none text-center ${colorClass}`}
                            style={{ backgroundImage: 'none' }}
                          >
                            <option value="">-</option>
                            {shiftTypes.map(type => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                          </select>
                          {holiday && <div className="absolute bottom-0 left-0 right-0 text-[6px] text-red-400 leading-none">{holiday.substring(0, 1)}</div>}
                        </td>
                      );
                    })}
                    <td className="border border-slate-600 p-1 text-center sticky right-0 bg-slate-800 z-10" style={{ minWidth: '40px' }}>
                      <button
                        onClick={() => handleDeleteRow(index)}
                        className="text-red-400 hover:text-red-300 transition-colors"
                        title="删除此行"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex justify-between gap-3">
        <div className="flex gap-2">
          <Button onClick={() => handleInsertRow(employees.length - 1)} variant="outline" size="sm">
            <Plus className="h-4 w-4 mr-2" />
            插入行
          </Button>
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            导出
          </Button>
        </div>
        <Button onClick={handleSave} disabled={saving} className="bg-blue-600 hover:bg-blue-700">
          <Save className="h-4 w-4 mr-2" />
          {saving ? '保存中...' : '保存排班'}
        </Button>
      </div>

      {/* 图例说明和统计 */}
      <div className="bg-slate-800 rounded-lg p-4">
        <h3 className="text-sm font-medium text-white mb-3">班次图例</h3>
        <div className="flex flex-wrap gap-3 mb-4">
          {Object.entries(shiftColors).map(([type, color]) => (
            <div key={type} className="flex items-center gap-2">
              <div className={`w-8 h-6 rounded ${color} flex items-center justify-center text-xs`}>
                {type}
              </div>
            </div>
          ))}
        </div>
        
        <h3 className="text-sm font-medium text-white mb-3">员工统计明细</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-700">
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">姓名</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">职位</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">出勤天数</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">总工时</th>
                <th className="border border-slate-600 p-2 text-red-400 text-xs font-medium">请假天数</th>
                <th className="border border-slate-600 p-2 text-gray-400 text-xs font-medium">休息天数</th>
                <th className="border border-slate-600 p-2 text-amber-400 text-xs font-medium">节假日加班</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">早前</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">早后</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">晚前</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">晚后</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">中后</th>
                <th className="border border-slate-600 p-2 text-white text-xs font-medium">早</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((employee) => {
                const stats = calculateStats(scheduleData, employee.name, employee.position, year, month, daysInMonth);
                return (
                  <tr key={employee.id} className="hover:bg-slate-750">
                    <td className="border border-slate-600 p-2 text-white text-xs font-medium">{employee.name}</td>
                    <td className="border border-slate-600 p-2 text-slate-300 text-xs">{employee.position}</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.attendanceDays}天</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.totalHours}小时</td>
                    <td className="border border-slate-600 p-2 text-red-400 text-xs text-center">{stats.leaveDays}天</td>
                    <td className="border border-slate-600 p-2 text-gray-400 text-xs text-center">{stats.restDays}天</td>
                    <td className="border border-slate-600 p-2 text-amber-400 text-xs text-center">{stats.holidayOvertimeDays}天</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.earlyBeforeDays}天</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.earlyAfterDays}天</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.lateBeforeDays}天</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.lateAfterDays}天</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.middleAfterDays}天</td>
                    <td className="border border-slate-600 p-2 text-white text-xs text-center">{stats.earlyDays}天</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        
        <div className="mt-3 text-xs text-slate-400">
          <div>工时计算：早前/早后/晚前/晚后/早 = 7.5小时，中后 = 8小时</div>
          <div>节假日：元旦、春节、清明、劳动节、端午、中秋、国庆等法定节假日</div>
        </div>
      </div>
    </div>
  );
}
