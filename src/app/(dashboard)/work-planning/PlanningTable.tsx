'use client';

import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Download, Upload, Clipboard } from 'lucide-react';

interface WorkPlanRow {
  id?: string;
  platform: string;
  shop: string;
  extra?: string;
  dayData: Record<string, string>;
  dayColors: Record<string, string>; // 新增：单元格颜色
  mergedCells: string[];
}

interface PlanningTableProps {
  title: string;
  apiPath: string;
  year: number;
  month: number;
  onYearMonthChange?: (year: number, month: number) => void;
  colorScheme?: 'green' | 'blue' | 'purple';
  enablePaste?: boolean; // 是否启用粘贴功能，默认 false
  tableId?: string; // 新增：表格唯一标识
  onSave?: () => void; // 保存成功后的回调
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const PLANNING_COLORS = [
  { color: '#d97706', textColor: 'white', ringColor: 'ring-white' },
  { color: '#ca8a04', textColor: 'white', ringColor: 'ring-white' },
  { color: '#0d9488', textColor: 'white', ringColor: 'ring-white' },
  { color: '#4b5563', textColor: 'white', ringColor: 'ring-white' },
  { color: '#d1d5db', textColor: 'black', ringColor: 'ring-white' },
  { color: '#e5e7eb', textColor: 'black', ringColor: 'ring-gray-400' },
  { color: '#2563eb', textColor: 'white', ringColor: 'ring-white' },
  { color: '#7c3aed', textColor: 'white', ringColor: 'ring-white' },
  { color: '#db2777', textColor: 'white', ringColor: 'ring-white' },
];

const DEFAULT_COLOR_LABELS = ['昕', '麦', '馒头', '深灰', '浅灰', '灰白', '蓝色', '紫色', '粉色'];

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
  '2026-05-04': '劳动节',
  '2026-05-05': '劳动节',
  '2026-06-19': '端午',
  '2026-06-20': '端午',
  '2026-06-21': '端午',
  '2026-09-25': '中秋',
  '2026-09-26': '中秋',
  '2026-09-27': '中秋',
  '2026-10-01': '国庆',
  '2026-10-02': '国庆',
  '2026-10-03': '国庆',
  '2026-10-04': '国庆',
  '2026-10-05': '国庆',
  '2026-10-06': '国庆',
  '2026-10-07': '国庆',
};

const generateMonthDates = (year: number, month: number) => {
  const dates = [];
  const daysInMonth = new Date(year, month, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    dates.push({
      full: dateStr,
      day,
      weekday: WEEKDAYS[date.getDay()],
      isWeekend: date.getDay() === 0 || date.getDay() === 6,
      isToday: new Date().toDateString() === date.toDateString(),
      holiday: HOLIDAYS_2026[dateStr] || '',
    });
  }
  return dates;
};

export default function PlanningTable({ title, apiPath, year, month, onYearMonthChange, colorScheme = 'green', enablePaste = false, tableId, onSave }: PlanningTableProps) {
  const { session } = useAuth();
  const [dates, setDates] = useState(generateMonthDates(year, month));
  const [rows, setRows] = useState<WorkPlanRow[]>([
    { platform: '天猫', shop: '旗舰店', extra: '', dayData: {}, dayColors: {}, mergedCells: [] },
    { platform: '抖音', shop: '专卖店', extra: '', dayData: {}, dayColors: {}, mergedCells: [] },
  ]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; date: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [selectedCells, setSelectedCells] = useState<string[]>([]);
  const [mergeMode, setMergeMode] = useState(false);
  const [cancelMergeMode, setCancelMergeMode] = useState(false); // 取消合并模式：直接点击合并单元格取消合并
  const [colorMode, setColorMode] = useState(false); // 新增：染色模式
  const [selectedColor, setSelectedColor] = useState(''); // 新增：选中的颜色
  const colorLabelStorageKey = `planning-color-labels:${tableId || apiPath}`;
  const [colorLabels, setColorLabels] = useState<string[]>(DEFAULT_COLOR_LABELS);
  const [editingLabelIndex, setEditingLabelIndex] = useState<number | null>(null); // 正在编辑的颜色按钮索引
  const [editingLabelText, setEditingLabelText] = useState(''); // 正在编辑的文字
  const [rowLabel1, setRowLabel1] = useState('');
  const [rowLabel2, setRowLabel2] = useState('');
  const [extraLabel, setExtraLabel] = useState('');
  const [wrapMode, setWrapMode] = useState(false); // 换行模式：false=单行省略，true=自动换行
  const [fixedRows, setFixedRows] = useState<{ platform: string; shop: string; extra: string }[]>([
    { platform: '天猫', shop: '旗舰店', extra: '' },
    { platform: '抖音', shop: '专卖店', extra: '' },
  ]); // 固定行数据（前三列）
  const [tasks, setTasks] = useState<any[]>([]); // 任务数据
  const rowsRef = useRef(rows); // 使用 ref 保存最新的 rows 数据
  rowsRef.current = rows; // 每次渲染时更新 ref
  const editingCellRef = useRef(editingCell); // 使用 ref 保存最新的 editingCell 数据
  editingCellRef.current = editingCell; // 每次渲染时更新 ref
  const containerRef = useRef<HTMLDivElement>(null); // 表格容器 ref

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(colorLabelStorageKey) || '[]');
      if (Array.isArray(saved)) {
        setColorLabels(DEFAULT_COLOR_LABELS.map((label, index) => String(saved[index] || label)));
      }
    } catch {
      // 旧的本地设置损坏时使用默认文字。
    }
  }, [colorLabelStorageKey]);

  const saveColorLabel = (index: number) => {
    const newLabels = [...colorLabels];
    newLabels[index] = editingLabelText.trim() || colorLabels[index];
    setColorLabels(newLabels);
    window.localStorage.setItem(colorLabelStorageKey, JSON.stringify(newLabels));
    setEditingLabelIndex(null);
  };

  // 粘贴功能已通过 input 元素的 onPaste 事件处理，无需全局监听器

  useEffect(() => {
    setDates(generateMonthDates(year, month));
    loadData(year, month);
  }, [year, month]);

  // 页面重新获得焦点时自动刷新数据
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        loadData(year, month);
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [year, month, session]);

  const loadData = async (y: number, m: number) => {
    if (!session) return;
    setLoading(true);
    try {
      const res = await fetch(`${apiPath}?year=${y}&month=${m}`, {
        headers: { 'x-session': session.access_token },
      });
      const data = await res.json();
      
      if (data.success && data.data && data.data.length > 0) {
        // 直接使用服务器返回的数据
        const loadedRows: WorkPlanRow[] = data.data.map((serverItem: any) => ({
          id: serverItem.id,
          platform: serverItem.platform || '',
          shop: serverItem.shop || '',
          extra: serverItem.extra || '',
          dayData: serverItem.day_data || {},
          dayColors: serverItem.day_colors || {},
          mergedCells: serverItem.merged_cells || [],
        }));
        
        setRows(loadedRows);
        // 更新 fixedRows
        const newFixedRows = loadedRows.map(row => ({
          platform: row.platform,
          shop: row.shop,
          extra: row.extra || '',
        }));
        setFixedRows(newFixedRows);
      } else {
        // 如果没有数据，保留当前所有行的前三列数据
        const currentRows = rowsRef.current;
        const currentFixedRows = fixedRows;
        if (currentRows.length > 0) {
          const emptyRows: WorkPlanRow[] = currentRows.map(row => ({
            platform: row.platform,
            shop: row.shop,
            extra: row.extra || '',
            dayData: {},
            dayColors: {},
            mergedCells: [],
          }));
          setRows(emptyRows);
        } else if (currentFixedRows.length > 0) {
          const emptyRows: WorkPlanRow[] = currentFixedRows.map(fixed => ({
            platform: fixed.platform,
            shop: fixed.shop,
            extra: fixed.extra,
            dayData: {},
            dayColors: {},
            mergedCells: [],
          }));
          setRows(emptyRows);
        }
      }
    } catch (error) {
      console.error(`加载${title}失败:`, error);
    } finally {
      // 获取任务数据（不影响设计安排数据加载）
      try {
        if (session) {
          const tasksRes = await fetch(`/api/tasks?year=${year}&month=${month}`, {
            headers: { 'x-session': session.access_token },
          });
          if (tasksRes.ok) {
            const tasksData = await tasksRes.json();
            const loadedTasks = tasksData.tasks || [];
            console.log('=== 任务数据加载 ===');
            console.log('加载的任务数量:', loadedTasks.length);
            console.log('已完成的任务:', loadedTasks.filter((t: any) => t.status === '已完成').map((t: any) => ({
              date: t.date,
              person: t.person,
              project: t.project,
              status: t.status
            })));
            setTasks(loadedTasks);
          }
        }
      } catch (tasksError) {
        console.error('加载任务数据失败:', tasksError);
      }
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!session) return;
    setSaving(true);
    try {
      // 保存前更新 fixedRows
      const newFixedRows = rows.map(row => ({
        platform: row.platform,
        shop: row.shop,
        extra: row.extra || '',
      }));
      setFixedRows(newFixedRows);
      
      console.log('保存数据:', { year, month, rowsCount: rows.length });
      console.log('rows 数据:', rows.map(r => ({ platform: r.platform, shop: r.shop, extra: r.extra })));
      
      const res = await fetch(apiPath, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({ year, month, rows }),
      });
      const data = await res.json();
      if (data.success) {
        alert('保存成功');
        // 重新加载数据
        await loadData(year, month);
        // 触发保存回调
        if (onSave) {
          onSave();
        }
      } else {
        alert(`保存失败：${data.error || '未知错误'}`);
      }
    } catch (error) {
      console.error(`保存${title}失败:`, error);
      alert(`保存失败：${error}`);
    } finally {
      setSaving(false);
    }
  };

  const addRow = () => {
    const newRow = { platform: '', shop: '', extra: '', dayData: {}, dayColors: {}, mergedCells: [] };
    setRows([...rows, newRow]);
    // 同时更新 fixedRows
    setFixedRows([...fixedRows, { platform: '', shop: '', extra: '' }]);
  };

  const deleteRow = (index: number) => {
    if (confirm('确定删除这行吗？')) {
      const newRows = rows.filter((_, i) => i !== index);
      setRows(newRows);
    }
  };

  const handleCellClick = (rowIndex: number, date: string) => {
    // 取消合并模式：直接点击合并单元格取消合并
    if (cancelMergeMode) {
      handleDirectCancelMerge(rowIndex, date);
      return;
    }
    
    // 合并模式：处理单元格选择（优先级最高）
    if (mergeMode) {
      const cellKey = `${rowIndex}|${date}`;
      
      // 检查这个单元格是否是合并的起始单元格
      const row = rows[rowIndex];
      if (row.mergedCells && row.mergedCells.length > 0) {
        // 找到这个单元格后面的所有被合并的单元格
        const dateIndex = dates.findIndex(d => d.full === date);
        if (dateIndex !== -1) {
          const mergedCellsInRegion = [cellKey];
          for (let i = dateIndex + 1; i < dates.length; i++) {
            const nextCellKey = `${rowIndex}|${dates[i].full}`;
            if (row.mergedCells.includes(nextCellKey)) {
              mergedCellsInRegion.push(nextCellKey);
            } else {
              break;
            }
          }
          
          // 如果这个单元格是合并区域的起始单元格（后面有被合并的单元格）
          if (mergedCellsInRegion.length > 1) {
            // 检查是否已经选中了整个合并区域
            const allSelected = mergedCellsInRegion.every(c => selectedCells.includes(c));
            if (allSelected) {
              // 取消选中整个合并区域
              setSelectedCells(selectedCells.filter(c => !mergedCellsInRegion.includes(c)));
            } else {
              // 选中整个合并区域
              const newSelected = [...selectedCells.filter(c => !mergedCellsInRegion.includes(c)), ...mergedCellsInRegion];
              setSelectedCells(newSelected);
            }
            return;
          }
        }
      }
      
      // 普通单元格的选择逻辑
      if (selectedCells.includes(cellKey)) {
        setSelectedCells(selectedCells.filter(c => c !== cellKey));
      } else {
        setSelectedCells([...selectedCells, cellKey]);
      }
      return;
    }
    
    // 染色模式：点击单元格应用颜色
    if (colorMode && selectedColor) {
      const newRows = [...rows];
      newRows[rowIndex].dayColors[date] = selectedColor;
      setRows(newRows);
      return;
    }
    
    // 正常模式：设置编辑单元格
    setEditingCell({ rowIndex, date });
    setEditValue(rows[rowIndex].dayData[date] || '');
  };

  // 直接取消合并：点击合并单元格时直接取消合并
  const handleDirectCancelMerge = (rowIndex: number, date: string) => {
    const row = rows[rowIndex];
    if (!row.mergedCells || row.mergedCells.length === 0) return;
    
    const dateIndex = dates.findIndex(d => d.full === date);
    if (dateIndex === -1) return;
    
    // 检查这个单元格是否是合并的起始单元格
    const cellKey = `${rowIndex}|${date}`;
    const mergedCellsInRegion = [cellKey];
    for (let i = dateIndex + 1; i < dates.length; i++) {
      const nextCellKey = `${rowIndex}|${dates[i].full}`;
      if (row.mergedCells.includes(nextCellKey)) {
        mergedCellsInRegion.push(nextCellKey);
      } else {
        break;
      }
    }
    
    // 如果不是合并起始单元格，不处理
    if (mergedCellsInRegion.length <= 1) return;
    
    // 创建新的 rows 数组，确保 React 能检测到状态变化
    const newRows = rows.map((r, idx) => {
      if (idx !== rowIndex) return r;
      // 创建该行的深拷贝
      return {
        ...r,
        dayData: { ...r.dayData },
        mergedCells: [...(r.mergedCells || [])],
      };
    });
    
    const mergedValue = newRows[rowIndex].dayData[date] || '';
    const values = mergedValue.split('\n');
    
    // 将值分配回各个单元格
    mergedCellsInRegion.forEach((cell, index) => {
      const [, d] = cell.split('|');
      newRows[rowIndex].dayData[d] = values[index] || '';
    });
    
    // 从 mergedCells 中移除这些单元格
    newRows[rowIndex].mergedCells = newRows[rowIndex].mergedCells.filter(
      cell => !mergedCellsInRegion.includes(cell)
    );
    
    setRows(newRows);
  };

  const handleCellEdit = () => {
    if (!editingCell) return;
    const newRows = [...rows];
    newRows[editingCell.rowIndex].dayData[editingCell.date] = editValue;
    setRows(newRows);
    setEditingCell(null);
    setEditValue('');
  };

  const handleMerge = () => {
    if (selectedCells.length < 2) {
      alert('请至少选择两个单元格');
      return;
    }
    
    const newRows = [...rows];
    const firstCell = selectedCells[0];
    const [firstRow, firstDate] = firstCell.split('|');
    const rowIndex = parseInt(firstRow);
    
    // 收集所有选中单元格的值
    const mergedValue = selectedCells
      .map(cell => {
        const [r, d] = cell.split('|');
        return newRows[parseInt(r)].dayData[d] || '';
      })
      .filter(v => v)
      .join('\n');
    
    // 设置第一个单元格的值
    newRows[rowIndex].dayData[firstDate] = mergedValue;
    
    // 记录被合并的单元格
    newRows[rowIndex].mergedCells = [...(newRows[rowIndex].mergedCells || []), ...selectedCells.slice(1)];
    
    // 删除其他单元格的值
    selectedCells.slice(1).forEach(cell => {
      const [r, d] = cell.split('|');
      delete newRows[parseInt(r)].dayData[d];
    });
    
    setRows(newRows);
    setSelectedCells([]);
    setMergeMode(false);
  };

  const handleCancelMerge = () => {
    if (selectedCells.length === 0) {
      alert('请先选择要取消合并的单元格');
      return;
    }
    
    const newRows = [...rows];
    
    // 找到所有涉及的行
    const affectedRows = new Set(selectedCells.map(cell => parseInt(cell.split('|')[0])));
    
    affectedRows.forEach(rowIndex => {
      if (newRows[rowIndex].mergedCells && newRows[rowIndex].mergedCells.length > 0) {
        // 找出要取消的合并区域（从 selectedCells 中属于该行的单元格）
        const rowSelectedCells = selectedCells.filter(cell => {
          const [r] = cell.split('|');
          return parseInt(r) === rowIndex;
        });
        
        // 找到合并区域的第一个单元格（不在 mergedCells 中的）
        const mergedSet = new Set(newRows[rowIndex].mergedCells);
        const firstCell = rowSelectedCells.find(cell => !mergedSet.has(cell));
        
        if (firstCell) {
          const [, firstDate] = firstCell.split('|');
          // 恢复被合并单元格的值（从第一个单元格的值中分割）
          const mergedValue = newRows[rowIndex].dayData[firstDate] || '';
          const values = mergedValue.split('\n');
          
          // 将值分配回各个单元格
          rowSelectedCells.forEach((cell, index) => {
            const [, d] = cell.split('|');
            newRows[rowIndex].dayData[d] = values[index] || '';
          });
          
          // 从 mergedCells 中移除这些单元格
          newRows[rowIndex].mergedCells = newRows[rowIndex].mergedCells.filter(
            cell => !rowSelectedCells.includes(cell)
          );
        }
      }
    });
    
    setRows(newRows);
    setSelectedCells([]);
    setMergeMode(false);
  };

  const prevMonth = () => {
    let newMonth = month - 1;
    let newYear = year;
    if (newMonth < 1) {
      newMonth = 12;
      newYear = year - 1;
    }
    if (onYearMonthChange) {
      onYearMonthChange(newYear, newMonth);
    }
  };

  const nextMonth = () => {
    let newMonth = month + 1;
    let newYear = year;
    if (newMonth > 12) {
      newMonth = 1;
      newYear = year + 1;
    }
    if (onYearMonthChange) {
      onYearMonthChange(newYear, newMonth);
    }
  };

  const goToToday = () => {
    const today = new Date();
    if (onYearMonthChange) {
      onYearMonthChange(today.getFullYear(), today.getMonth() + 1);
    }
  };

  // 统一配色方案 - 柔和中性色调
  const getColors = () => {
    return {
      headerBg: 'bg-gray-500',
      headerText: 'text-white',
      accentColor: 'border-gray-400',
      accentText: 'text-gray-600',
      accentBg: 'bg-gray-600',
      accentBgHover: 'hover:bg-gray-700',
      rowEven: 'bg-gray-300',
      rowOdd: 'bg-gray-200',
      rowBorder: 'border-b border-gray-400',
      cellBorder: 'border-r border-black border-dashed',
      cellText: '!text-black',
      inputBg: 'focus:bg-white',
      inputText: '!text-black',
      todayBg: 'bg-yellow-200',
      todayText: '!text-black',
      weekendText: 'text-gray-200',
      stickyBg: 'bg-gray-300',
      stickyBgOdd: 'bg-gray-200',
      stickyBorder: 'border-r-2 border-gray-400',
      hoverBg: 'hover:bg-gray-100',
      sectionBorder: 'border-l-4 border-gray-500',
      holidayText: 'text-yellow-300',
    };
  };

  const colors = getColors();

  return (
    <div className={`planning-table-container bg-gray-800 rounded-lg shadow-sm border border-gray-700 overflow-hidden ${colors.sectionBorder}`}>
      {/* 控制栏 */}
      <div className={`${colors.headerBg} px-3 py-2 flex items-center justify-between`}>
        <div className="flex items-center gap-2">
          <h2 className={`text-sm font-semibold ${colors.headerText} mr-3`}>{title}</h2>
          <button
            onClick={prevMonth}
            className="px-2 py-1 text-xs rounded bg-white/10 hover:bg-white/20 text-white transition"
          >
            ←
          </button>
          <span className={`text-xs font-medium ${colors.headerText}`}>
            {year}年{month}月
          </span>
          <button
            onClick={nextMonth}
            className="px-2 py-1 text-xs rounded bg-white/10 hover:bg-white/20 text-white transition"
          >
            →
          </button>
          <button
            onClick={goToToday}
            className="px-2 py-1 text-xs rounded bg-white/10 hover:bg-white/20 text-white transition"
          >
            今天
          </button>
          <div className="h-4 w-px bg-white/20 mx-1"></div>
          <button
            onClick={addRow}
            className={`px-2 py-1 text-xs rounded ${colors.accentBg} ${colors.accentBgHover} text-white transition`}
          >
            添加行
          </button>
          {mergeMode || cancelMergeMode ? (
            <>
              <button
                onClick={handleMerge}
                disabled={cancelMergeMode}
                className="px-2 py-1 text-xs rounded bg-amber-500 hover:bg-amber-600 text-white transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                合并
              </button>
              <button
                onClick={handleCancelMerge}
                disabled={cancelMergeMode}
                className="px-2 py-1 text-xs rounded bg-orange-500 hover:bg-orange-600 text-white transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                取消合并
              </button>
              <button
                onClick={() => { setMergeMode(false); setCancelMergeMode(false); setSelectedCells([]); }}
                className="px-2 py-1 text-xs rounded bg-gray-500 hover:bg-gray-600 text-white transition"
              >
                退出合并模式
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => { setMergeMode(true); setCancelMergeMode(false); }}
                className={`px-2 py-1 text-xs rounded transition ${mergeMode ? 'bg-amber-600 text-white' : 'bg-amber-500 hover:bg-amber-600 text-white'}`}
              >
                合并模式
              </button>
              <button
                onClick={() => { setCancelMergeMode(true); setMergeMode(false); }}
                className={`px-2 py-1 text-xs rounded transition ${cancelMergeMode ? 'bg-orange-600 text-white' : 'bg-orange-500 hover:bg-orange-600 text-white'}`}
              >
                取消合并模式
              </button>
            </>
          )}
          <button
            onClick={() => setWrapMode(!wrapMode)}
            className={`px-2 py-1 text-xs rounded transition ${wrapMode ? 'bg-green-600 text-white' : 'bg-green-500 hover:bg-green-600 text-white'}`}
            title={wrapMode ? '关闭换行' : '开启换行'}
          >
            {wrapMode ? '换行：开' : '换行：关'}
          </button>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className={`px-3 py-1 text-xs rounded ${colors.accentBg} ${colors.accentBgHover} text-white transition disabled:opacity-50`}
          >
            {saving ? '保存中...' : '保存'}
          </button>
          <div className="h-4 w-px bg-white/20 mx-1"></div>
          {/* 导出和导入按钮 */}
          <button
            onClick={() => {
              const csvContent = rows.map(row => {
                const dayValues = Object.values(row.dayData || {});
                return [row.platform, row.shop, row.extra || '', ...dayValues].join(',');
              }).join('\n');
              const BOM = '\uFEFF';
              const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `${title}_${year}-${String(month).padStart(2, '0')}.csv`;
              link.click();
              URL.revokeObjectURL(url);
            }}
            className="px-2 py-1 text-xs rounded bg-blue-500 hover:bg-blue-600 text-white transition flex items-center gap-1"
          >
            <Download size={12} />
            导出
          </button>
          <button
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = '.csv';
              input.onchange = (e) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (event) => {
                  try {
                    const text = event.target?.result as string;
                    const lines = text.replace(/^\uFEFF/, '').split('\n').filter(l => l.trim());
                    if (lines.length === 0) {
                      alert('文件为空');
                      return;
                    }
                    const importedRows: WorkPlanRow[] = lines.slice(1).map(line => {
                      const parts = line.split(',');
                      const platform = parts[0] || '';
                      const shop = parts[1] || '';
                      const extra = parts[2] || '';
                      const dayValues = parts.slice(3);
                      const dayData: Record<string, string> = {};
                      dayValues.forEach((val, idx) => {
                        const day = idx + 1;
                        dayData[String(day)] = val;
                      });
                      return { platform, shop, extra, dayData, dayColors: {}, mergedCells: [] };
                    });
                    if (window.confirm(`确认导入 ${importedRows.length} 行数据？将覆盖当前数据。`)) {
                      setRows(importedRows);
                      setTimeout(() => handleSave(), 100);
                    }
                  } catch (err) {
                    console.error('导入失败:', err);
                    alert('导入失败，请检查文件格式');
                  }
                };
                reader.readAsText(file);
              };
              input.click();
            }}
            className="px-2 py-1 text-xs rounded bg-green-500 hover:bg-green-600 text-white transition flex items-center gap-1"
          >
            <Upload size={12} />
            导入
          </button>
          {/* 粘贴功能：通过 Ctrl+V 快捷键触发，无需按钮 */}
          <div className="h-4 w-px bg-white/20 mx-1"></div>
          {/* 颜色按钮 */}
          <>
            {PLANNING_COLORS.map((item, idx) => (
              editingLabelIndex === idx ? (
                <input
                  key={idx}
                  type="text"
                  value={editingLabelText}
                  onChange={(e) => setEditingLabelText(e.target.value)}
                  onBlur={() => saveColorLabel(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      saveColorLabel(idx);
                    }
                  }}
                  autoFocus
                  className="w-12 px-2 py-1 text-xs rounded border border-gray-300 bg-white text-black focus:outline-none"
                />
              ) : (
                <button
                  key={idx}
                  onClick={() => { setColorMode(!colorMode); setSelectedColor(item.color); }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingLabelIndex(idx);
                    setEditingLabelText(colorLabels[idx]);
                  }}
                  className={`px-3 py-1 text-xs rounded transition ${colorMode && selectedColor === item.color ? `ring-2 ${item.ringColor}` : ''}`}
                  style={{ backgroundColor: item.color, color: item.textColor }}
                  title="单击选择颜色，双击编辑按钮文字"
                >
                  {colorLabels[idx]}
                </button>
              )
            ))}
            {colorMode && (
              <button
                onClick={() => { setColorMode(false); setSelectedColor(''); }}
                className="px-2 py-1 text-xs rounded bg-gray-500 hover:bg-gray-600 text-white transition"
              >
                取消染色
              </button>
            )}
          </>
        </div>
      </div>

      {/* 表格 */}
      <div className="overflow-x-auto bg-gray-800" ref={containerRef} tabIndex={-1} data-table-id={tableId}>
        <table className="border-collapse text-xs w-full" style={{tableLayout: 'auto'}}>
          <thead>
            <tr>
              <th className={`${colors.headerBg} ${colors.headerText} ${colors.stickyBorder} border-b text-xs font-medium px-2 py-1.5 sticky left-0 z-20 text-center`} style={{minWidth: '80px'}}>
                <input
                  type="text"
                  value={rowLabel1}
                  onChange={(e) => setRowLabel1(e.target.value)}
                  className="bg-transparent text-xs font-medium w-full focus:outline-none px-1 py-0.5 rounded bg-white/10 text-white placeholder-white/50"
                  placeholder=""
                />
              </th>
              <th className={`${colors.headerBg} ${colors.headerText} ${colors.stickyBorder} border-b text-xs font-medium px-2 py-1.5 sticky left-[80px] z-20 text-center`} style={{minWidth: '100px'}}>
                <input
                  type="text"
                  value={rowLabel2}
                  onChange={(e) => setRowLabel2(e.target.value)}
                  className="bg-transparent text-xs font-medium w-full focus:outline-none px-1 py-0.5 rounded bg-white/10 text-white placeholder-white/50"
                  placeholder=""
                />
              </th>
              <th className={`${colors.headerBg} ${colors.headerText} ${colors.stickyBorder} border-b text-xs font-medium px-2 py-1.5 sticky left-[180px] z-20 text-center`} style={{minWidth: '100px'}}>
                <input
                  type="text"
                  value={extraLabel}
                  onChange={(e) => setExtraLabel(e.target.value)}
                  className="bg-transparent text-xs font-medium w-full focus:outline-none px-1 py-0.5 rounded bg-white/10 text-white placeholder-white/50"
                  placeholder=""
                />
              </th>
              {dates.map((date) => (
                <th
                  key={date.full}
                  className={`${colors.headerBg} ${colors.headerText} border-b border-r border-white/10 text-xs font-medium px-1 py-1.5 text-center whitespace-nowrap`}
                  style={{minWidth: '40px'}}
                >
                  <div className="flex flex-col items-center">
                    <span className="font-semibold">{date.day}</span>
                    <span className={`text-[10px] ${date.isWeekend ? 'text-yellow-300' : 'text-white/60'}`}>
                      周{date.weekday}
                    </span>
                    {date.holiday && (
                      <span className={`text-[9px] ${colors.holidayText} font-medium`}>
                        {date.holiday}
                      </span>
                    )}
                  </div>
                </th>
              ))}
              <th className={`${colors.headerBg} ${colors.headerText} border-b text-xs font-medium px-2 py-1.5 text-center whitespace-nowrap`} style={{minWidth: '60px'}}>
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => {
              const rowBg = rowIndex % 2 === 0 ? colors.rowEven : colors.rowOdd;
              const stickyBg = rowIndex % 2 === 0 ? colors.stickyBg : colors.stickyBgOdd;
              
              return (
                <tr key={rowIndex} className={`${colors.rowBorder} ${colors.hoverBg} transition`}>
                  <td className={`${stickyBg} text-xs px-2 py-0.5 ${colors.stickyBorder} ${colors.cellText} sticky left-0 z-10 font-medium text-center whitespace-nowrap`} style={{minWidth: '80px'}}>
                    <input
                      type="text"
                      value={row.platform}
                      onChange={(e) => {
                        const newRows = [...rows];
                        newRows[rowIndex] = { ...newRows[rowIndex], platform: e.target.value };
                        setRows(newRows);
                        // 同时更新 fixedRows
                        const newFixedRows = [...fixedRows];
                        newFixedRows[rowIndex] = { ...newFixedRows[rowIndex], platform: e.target.value };
                        setFixedRows(newFixedRows);
                      }}
                      className={`planning-fixed-cell-editor bg-transparent text-xs w-full focus:outline-none px-1 py-0.5 rounded ${colors.inputText} font-medium`}
                      placeholder=""
                    />
                  </td>
                  <td className={`${stickyBg} text-xs px-2 py-0.5 ${colors.stickyBorder} ${colors.cellText} sticky left-[80px] z-10 text-center whitespace-nowrap`} style={{minWidth: '100px'}}>
                    <input
                      type="text"
                      value={row.shop}
                      onChange={(e) => {
                        const newRows = [...rows];
                        newRows[rowIndex] = { ...newRows[rowIndex], shop: e.target.value };
                        setRows(newRows);
                        // 同时更新 fixedRows
                        const newFixedRows = [...fixedRows];
                        newFixedRows[rowIndex] = { ...newFixedRows[rowIndex], shop: e.target.value };
                        setFixedRows(newFixedRows);
                      }}
                      className={`planning-fixed-cell-editor bg-transparent text-xs w-full focus:outline-none px-1 py-0.5 rounded ${colors.inputText}`}
                      placeholder=""
                    />
                  </td>
                  <td className={`${stickyBg} text-xs px-2 py-0.5 ${colors.stickyBorder} ${colors.cellText} sticky left-[180px] z-10 text-center whitespace-nowrap`} style={{minWidth: '100px'}}>
                    <input
                      type="text"
                      value={row.extra || ''}
                      onChange={(e) => {
                        const newRows = [...rows];
                        newRows[rowIndex] = { ...newRows[rowIndex], extra: e.target.value };
                        setRows(newRows);
                        // 同时更新 fixedRows
                        const newFixedRows = [...fixedRows];
                        newFixedRows[rowIndex] = { ...newFixedRows[rowIndex], extra: e.target.value };
                        setFixedRows(newFixedRows);
                      }}
                      className={`planning-fixed-cell-editor bg-transparent text-xs w-full focus:outline-none px-1 py-0.5 rounded ${colors.inputText}`}
                      placeholder=""
                    />
                  </td>
                  {(() => {
                    const mergedSet = new Set(row.mergedCells || []);
                    const rendered: React.ReactNode[] = [];
                    let skipUntil = -1;
                    
                    dates.forEach((date, dateIndex) => {
                      if (dateIndex < skipUntil) return;
                      
                      const cellKey = `${rowIndex}|${date.full}`;
                      const isSelected = selectedCells.includes(cellKey);
                      const isEditing = editingCell?.rowIndex === rowIndex && editingCell?.date === date.full;
                      const cellColor = row.dayColors?.[date.full] || '';
                      
                      // 检查任务是否已完成（用于设置文字颜色）
                      let isTaskCompleted = false;
                      const cellContent = row.dayData?.[date.full] || '';
                      if (cellContent && tasks.length > 0) {
                        // 从任务号的角度匹配：任务的"姓名 - 项目"组合是否匹配单元格内容
                        const matchedTask = tasks.find(t => {
                          const taskDate = t.date;
                          const taskPerson = t.person || '';
                          const taskProject = t.project || '';
                          const taskStatus = t.status || '';
                          
                          // 组合任务的"姓名 - 项目"
                          const taskPersonProject = taskPerson && taskProject 
                            ? `${taskPerson}-${taskProject}` 
                            : taskPerson || taskProject;
                          
                          // 检查日期是否匹配，任务是否已完成，单元格内容是否包含"姓名 - 项目"组合
                          // 任务日期格式可能是 "2026-09-02" 或 "2026-09-02 00:00:00"，需要只比较日期部分
                          const taskDateOnly = taskDate.split(' ')[0]; // 提取日期部分
                          const dateMatch = taskDateOnly === date.full;
                          const statusMatch = taskStatus === '已完成';
                          const contentMatch = cellContent.includes(taskPersonProject);
                          
                          // 调试日志
                          if (dateMatch) {
                            console.log('=== 单元格匹配调试 ===');
                            console.log('日期:', date.full);
                            console.log('任务日期:', taskDateOnly);
                            console.log('任务姓名 - 项目:', taskPersonProject);
                            console.log('单元格内容:', cellContent);
                            console.log('日期匹配:', dateMatch);
                            console.log('状态匹配:', statusMatch);
                            console.log('内容匹配:', contentMatch);
                          }
                          
                          return dateMatch && statusMatch && contentMatch;
                        });
                        
                        if (matchedTask) {
                          isTaskCompleted = true;
                          console.log('✓ 找到匹配的任务:', matchedTask.person, matchedTask.project, matchedTask.status);
                        }
                      }
                      
                      // 检查这个单元格是否是合并的起始单元格
                      let colSpan = 1;
                      if (row.mergedCells && row.mergedCells.length > 0) {
                        // 检查这个单元格是否是某个合并区域的第一个单元格
                        // 通过检查前面的单元格是否被合并来判断
                        let isMergeStart = false;
                        for (let i = dateIndex + 1; i < dates.length; i++) {
                          const nextCellKey = `${rowIndex}|${dates[i].full}`;
                          if (mergedSet.has(nextCellKey)) {
                            colSpan++;
                          } else {
                            break;
                          }
                        }
                        // 如果当前单元格后面有被合并的单元格，说明它是合并的起始单元格
                        if (colSpan > 1) {
                          isMergeStart = true;
                          skipUntil = dateIndex + colSpan;
                        }
                      }
                      
                      rendered.push(
                        <td
                          key={date.full}
                          colSpan={colSpan}
                          className={`${rowBg} text-xs px-1 py-0.5 ${colors.cellBorder} ${colors.cellText} ${
                            date.isToday ? colors.todayBg : ''
                          } ${isSelected ? 'ring-2 ring-amber-400 ring-inset' : ''} cursor-pointer ${colors.hoverBg} transition min-h-[14px] text-center`}
                          style={cellColor ? { backgroundColor: cellColor, color: isTaskCompleted ? '#dc2626' : 'white' } : (isTaskCompleted ? { color: '#dc2626', fontWeight: 'bold' } : {})}
                          onClick={() => handleCellClick(rowIndex, date.full)}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={handleCellEdit}
                              onKeyDown={(e) => e.key === 'Enter' && handleCellEdit()}
                              onPaste={(e) => {
                                const pastedText = e.clipboardData?.getData('text') || '';
                                if (!pastedText.trim()) return;
                                
                                e.preventDefault();
                                
                                try {
                                  const lines = pastedText.split(/\r?\n/).filter(l => l.trim());
                                  if (lines.length === 0) return;
                                  
                                  const grid = lines.map(line => line.split('\t').map(cell => cell.trim()));
                                  
                                  const currentEditingCell = editingCellRef.current;
                                  if (!currentEditingCell) return;
                                  
                                  const { rowIndex: currentRowIndex, date: currentDate } = currentEditingCell;
                                  const startDateIndex = dates.findIndex(d => d.full === currentDate);
                                  if (startDateIndex === -1) return;
                                  
                                  const newRows = rowsRef.current.map(row => ({
                                    ...row,
                                    dayData: { ...(row.dayData || {}) },
                                  }));
                                  
                                  for (let r = 0; r < grid.length; r++) {
                                    for (let c = 0; c < grid[r].length; c++) {
                                      const targetRowIndex = currentRowIndex + r;
                                      const targetDateIndex = startDateIndex + c;
                                      
                                      if (targetRowIndex < newRows.length && targetDateIndex >= 0 && targetDateIndex < dates.length) {
                                        const targetDate = dates[targetDateIndex].full;
                                        newRows[targetRowIndex].dayData[targetDate] = grid[r][c];
                                      }
                                    }
                                  }
                                  
                                  setRows(newRows);
                                  // 更新 editValue 为当前单元格的值
                                  const newCellValue = newRows[currentRowIndex].dayData[currentDate] || '';
                                  setEditValue(newCellValue);
                                } catch (error) {
                                  console.error('粘贴失败:', error);
                                }
                              }}
                              autoFocus
                              className="planning-cell-editor h-7 w-full min-w-[72px] rounded border px-2 py-1 text-xs font-medium outline-none"
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : (
                            <div className={`${wrapMode ? 'whitespace-pre-wrap break-words' : 'whitespace-nowrap overflow-hidden text-ellipsis'} min-h-[10px]`}>
                              {row.dayData[date.full] || ''}
                            </div>
                          )}
                        </td>
                      );
                    });
                    
                    return rendered;
                  })()}
                  <td className={`${rowBg} text-xs px-2 py-0.5 ${colors.cellText} text-center whitespace-nowrap`} style={{minWidth: '60px'}}>
                    <button
                      onClick={() => deleteRow(rowIndex)}
                      className="text-red-500 hover:text-red-600 text-xs font-medium transition"
                    >
                      删除
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
