'use client';

import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';

interface WorkPlanRow {
  id?: string;
  platform: string;
  shop: string;
  extras?: string[]; // 动态列数据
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
  productId?: string;
  products?: Array<{ id: string; brand: string; platform: string; productName: string }>;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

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

export default function PlanningTable({ title, apiPath, year, month, onYearMonthChange, colorScheme = 'green', productId = '', products = [] }: PlanningTableProps) {
  const { session } = useAuth();
  const [dates, setDates] = useState(generateMonthDates(year, month));
  
  // 默认生成 10 行空行
  const generateRowsFromProducts = () => {
    return Array.from({ length: 10 }, () => ({
      platform: '',
      shop: '',
      extras: ['', '', ''], // 默认 3 个动态列
      dayData: {},
      dayColors: {},
      mergedCells: [],
    }));
  };
  
  const [rows, setRows] = useState<WorkPlanRow[]>(generateRowsFromProducts());
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; date: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [selectedCells, setSelectedCells] = useState<string[]>([]); // 日期列选中
  const [selectedFixedCells, setSelectedFixedCells] = useState<string[]>([]); // 前三列选中
  const tableRef = useRef<HTMLTableElement>(null);
  const [columnWidths, setColumnWidths] = useState<number[]>([80, 80, ...new Array(3).fill(80)]); // 品牌、平台、维度列默认宽度

  const [mergeMode, setMergeMode] = useState(false);
  const [cancelMergeMode, setCancelMergeMode] = useState(false);
  const [colorMode, setColorMode] = useState(false); // 新增：染色模式
  const [selectedColor, setSelectedColor] = useState(''); // 新增：选中的颜色
  const [colorLabels, setColorLabels] = useState(['昕', '麦', '馒头', '深灰', '浅灰', '灰白']); // 颜色按钮文字
  const [editingLabelIndex, setEditingLabelIndex] = useState<number | null>(null); // 正在编辑的颜色按钮索引
  const [editingLabelText, setEditingLabelText] = useState(''); // 正在编辑的文字
  const [rowLabel1, setRowLabel1] = useState('维度 1');
  const [rowLabel2, setRowLabel2] = useState('维度 2');
  const [columnLabels, setColumnLabels] = useState(['维度 1', '维度 2', '维度 3']); // 动态列标签
  const [fixedRows, setFixedRows] = useState<{ platform: string; shop: string; extras: string[] }[]>(generateRowsFromProducts().map(r => ({ platform: r.platform, shop: r.shop, extras: r.extras || [] }))); // 固定行数据（前五列）
  const rowsRef = useRef(rows); // 使用 ref 保存最新的 rows 数据
  rowsRef.current = rows; // 每次渲染时更新 ref

  // 当 productId 变化时，重新加载数据
  useEffect(() => {
    setDates(generateMonthDates(year, month));
    loadData(year, month);
  }, [year, month, productId]);

  const loadData = async (y: number, m: number) => {
    if (!session) return;
    setLoading(true);
    try {
      const res = await fetch(`${apiPath}?year=${y}&month=${m}&productId=${productId}`, {
        headers: { 'x-session': session.access_token },
      });
      const data = await res.json();
      const currentRows = rowsRef.current; // 使用 ref 获取最新的 rows
      const currentFixedRows = fixedRows; // 保存当前的 fixedRows
      
      if (data.success && data.data && data.data.length > 0) {
        console.log('=== 加载数据 ===');
        console.log('dataCount:', data.data.length);
        console.log('firstServerItem:', data.data[0]);
        
        // 从第一条服务器数据中读取 column_labels
        const firstServerItem = data.data[0];
        console.log('serverColumnLabels:', firstServerItem.column_labels);
        console.log('serverColumnLabelsType:', typeof firstServerItem.column_labels);
        console.log('serverColumnLabelsLength:', firstServerItem.column_labels?.length);
        
        if (firstServerItem.column_labels && Array.isArray(firstServerItem.column_labels) && firstServerItem.column_labels.length > 0) {
          console.log('设置 columnLabels:', firstServerItem.column_labels);
          setColumnLabels(firstServerItem.column_labels);
          
          // 同步更新 columnWidths，确保与 columnLabels 数量一致
          const newColumnWidths = [120, 150]; // 品牌、平台列宽
          for (let i = 0; i < firstServerItem.column_labels.length; i++) {
            newColumnWidths.push(80); // 维度列默认宽度
          }
          console.log('设置 columnWidths:', newColumnWidths);
          setColumnWidths(newColumnWidths);
        } else {
          console.log('服务器没有 column_labels，保持当前值');
        }
        
        // 保留当前所有行的前三列数据，包括服务器没有返回的行
        const maxRows = Math.max(data.data.length, currentRows.length);
        const loadedRows: WorkPlanRow[] = [];
        
        for (let i = 0; i < maxRows; i++) {
          const serverItem = data.data[i];
          if (serverItem) {
            // 服务器有数据，使用服务器的日期数据和维度列数据
            loadedRows.push({
              id: serverItem.id,
              platform: currentRows[i]?.platform || currentFixedRows[i]?.platform || serverItem.platform || '',
              shop: currentRows[i]?.shop || currentFixedRows[i]?.shop || serverItem.shop || '',
              extras: serverItem.extras || currentRows[i]?.extras || currentFixedRows[i]?.extras || [],
              dayData: serverItem.day_data || {},
              dayColors: serverItem.day_colors || {},
              mergedCells: serverItem.merged_cells || [],
            });
          } else {
            // 服务器没有数据，但当前有行，保留维度列数据，清空日期数据
            loadedRows.push({
              platform: currentRows[i]?.platform || currentFixedRows[i]?.platform || '',
              shop: currentRows[i]?.shop || currentFixedRows[i]?.shop || '',
              extras: currentRows[i]?.extras || currentFixedRows[i]?.extras || [],
              dayData: {},
              dayColors: {},
              mergedCells: [],
            });
          }
        }
        
        setRows(loadedRows);
        // 更新 fixedRows
        const newFixedRows = loadedRows.map(row => ({
          platform: row.platform,
          shop: row.shop,
          extras: row.extras || [],
        }));
        setFixedRows(newFixedRows);
      } else {
        // 如果没有数据，保留当前所有行的前三列数据
        if (currentRows.length > 0) {
          const emptyRows: WorkPlanRow[] = currentRows.map(row => ({
            platform: row.platform,
            shop: row.shop,
            extras: row.extras || [],
            dayData: {},
            dayColors: {},
            mergedCells: [],
          }));
          setRows(emptyRows);
        } else if (currentFixedRows.length > 0) {
          const emptyRows: WorkPlanRow[] = currentFixedRows.map(fixed => ({
            platform: fixed.platform,
            shop: fixed.shop,
            extras: fixed.extras || [],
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
        extras: row.extras || [],
      }));
      setFixedRows(newFixedRows);
      
      console.log('=== 保存数据 ===');
      console.log('year:', year);
      console.log('month:', month);
      console.log('productId:', productId);
      console.log('rowsCount:', rows.length);
      console.log('columnLabels:', columnLabels);
      console.log('columnLabelsType:', typeof columnLabels);
      console.log('columnLabelsLength:', columnLabels?.length);
      console.log('firstRow:', rows[0]);
      
      const requestBody = { year, month, productId, rows, columnLabels };
      console.log('=== 发送的请求体 ===');
      console.log('requestBody:', JSON.stringify(requestBody, null, 2));
      console.log('requestBody.columnLabels:', requestBody.columnLabels);
      
      const res = await fetch(apiPath, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify(requestBody),
      });
      const data = await res.json();
      console.log('=== 保存响应 ===');
      console.log('status:', res.status);
      console.log('success:', data.success);
      console.log('error:', data.error);
      console.log('message:', data.message);
      
      if (data.success) {
        alert('保存成功');
      } else {
        alert('保存失败：' + (data.error || '未知错误'));
      }
    } catch (error) {
      console.error(`保存${title}失败:`, error);
      alert('保存失败：' + (error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const addRow = () => {
    const newRow = { platform: '', shop: '', extras: new Array(columnLabels.length).fill(''), dayData: {}, dayColors: {}, mergedCells: [] };
    setRows([...rows, newRow]);
    // 同时更新 fixedRows
    setFixedRows([...fixedRows, { platform: '', shop: '', extras: new Array(columnLabels.length).fill('') }]);
  };

  // 在指定位置插入行
  const insertRow = (index: number) => {
    const newRow = { platform: '', shop: '', extras: new Array(columnLabels.length).fill(''), dayData: {}, dayColors: {}, mergedCells: [] };
    const newRows = [...rows];
    newRows.splice(index, 0, newRow);
    setRows(newRows);
    const newFixedRows = [...fixedRows];
    newFixedRows.splice(index, 0, { platform: '', shop: '', extras: new Array(columnLabels.length).fill('') });
    setFixedRows(newFixedRows);
  };

  const deleteRow = (index: number) => {
    if (confirm('确定删除这行吗？')) {
      const newRows = rows.filter((_, i) => i !== index);
      setRows(newRows);
      const newFixedRows = fixedRows.filter((_, i) => i !== index);
      setFixedRows(newFixedRows);
    }
  };

  // 在指定位置插入列
  const insertColumn = (colIndex: number) => {
    const newLabels = [...columnLabels];
    newLabels.splice(colIndex, 0, `维度${newLabels.length + 1}`);
    setColumnLabels(newLabels);
    // 添加新的列宽
    const newWidths = [...columnWidths];
    newWidths.splice(colIndex + 2, 0, 80); // 维度列从索引 2 开始，默认宽度 80px
    setColumnWidths(newWidths);
    // 为每行添加新的空列
    const newRows = rows.map(row => {
      const newExtras = [...(row.extras || [])];
      newExtras.splice(colIndex, 0, '');
      return { ...row, extras: newExtras };
    });
    setRows(newRows);
    const newFixedRows = fixedRows.map(row => {
      const newExtras = [...(row.extras || [])];
      newExtras.splice(colIndex, 0, '');
      return { ...row, extras: newExtras };
    });
    setFixedRows(newFixedRows);
  };

  // 删除列
  const deleteColumn = (colIndex: number) => {
    console.log('=== 删除列 ===');
    console.log('colIndex:', colIndex);
    console.log('columnLabels:', columnLabels);
    console.log('columnLabels[colIndex]:', columnLabels[colIndex]);
    
    if (columnLabels.length <= 1) {
      alert('至少保留一列');
      return;
    }
    if (confirm(`确定删除"${columnLabels[colIndex]}"列吗？`)) {
      console.log('用户确认删除');
      const newLabels = columnLabels.filter((_, i) => i !== colIndex);
      console.log('newLabels:', newLabels);
      setColumnLabels(newLabels);
      
      // 删除对应的列宽
      const newWidths = [...columnWidths];
      newWidths.splice(colIndex + 2, 1); // 维度列从索引 2 开始
      console.log('newWidths:', newWidths);
      setColumnWidths(newWidths);
      
      // 为每行删除指定列
      const newRows = rows.map(row => {
        const newExtras = (row.extras || []).filter((_, i) => i !== colIndex);
        console.log('row extras before:', row.extras, 'after:', newExtras);
        return { ...row, extras: newExtras };
      });
      setRows(newRows);
      
      const newFixedRows = fixedRows.map(row => {
        const newExtras = (row.extras || []).filter((_, i) => i !== colIndex);
        return { ...row, extras: newExtras };
      });
      setFixedRows(newFixedRows);
      
      console.log('删除完成');
    } else {
      console.log('用户取消删除');
    }
  };

  // 列宽拖拽相关
  const [resizingColumn, setResizingColumn] = useState<number | null>(null);
  const [resizeStartX, setResizeStartX] = useState(0);
  const [resizeStartWidth, setResizeStartWidth] = useState(0);

  const handleResizeStart = (colIndex: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setResizingColumn(colIndex);
    setResizeStartX(e.clientX);
    setResizeStartWidth(columnWidths[colIndex] || 80);
  };

  useEffect(() => {
    const handleResizeMove = (e: MouseEvent) => {
      if (resizingColumn === null) return;
      const deltaX = e.clientX - resizeStartX;
      const newWidth = Math.max(50, resizeStartWidth + deltaX); // 最小宽度 50px
      const newWidths = [...columnWidths];
      newWidths[resizingColumn] = newWidth;
      setColumnWidths(newWidths);
    };

    const handleResizeEnd = () => {
      setResizingColumn(null);
    };

    if (resizingColumn !== null) {
      document.addEventListener('mousemove', handleResizeMove);
      document.addEventListener('mouseup', handleResizeEnd);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleResizeMove);
      document.removeEventListener('mouseup', handleResizeEnd);
      if (resizingColumn === null) {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };
  }, [resizingColumn, resizeStartX, resizeStartWidth, columnWidths]);

  const handleCellClick = (rowIndex: number, date: string) => {
    // 染色模式：点击单元格应用颜色
    if (colorMode && selectedColor) {
      const newRows = [...rows];
      newRows[rowIndex].dayColors[date] = selectedColor;
      setRows(newRows);
      return;
    }
    
    // 合并模式或取消合并模式：选择单元格
    if (mergeMode || cancelMergeMode) {
      const cellKey = `${rowIndex}|${date}`;
      if (selectedCells.includes(cellKey)) {
        setSelectedCells(selectedCells.filter(c => c !== cellKey));
      } else {
        setSelectedCells([...selectedCells, cellKey]);
      }
    } else {
      setEditingCell({ rowIndex, date });
      setEditValue(rows[rowIndex].dayData[date] || '');
    }
  };

  const handleCellEdit = () => {
    if (!editingCell) return;
    const newRows = [...rows];
    newRows[editingCell.rowIndex].dayData[editingCell.date] = editValue;
    setRows(newRows);
    setEditingCell(null);
    setEditValue('');
  };

  // 处理前三列的点击（合并模式下选中）
  const handleFixedColumnClick = (rowIndex: number, colIndex: number) => {
    if (!mergeMode) return;
    const cellKey = `${rowIndex}-${colIndex}`;
    if (selectedFixedCells.includes(cellKey)) {
      setSelectedFixedCells(selectedFixedCells.filter(c => c !== cellKey));
    } else {
      setSelectedFixedCells([...selectedFixedCells, cellKey]);
    }
  };

  // 处理前三列的粘贴事件
  const handlePaste = (e: React.ClipboardEvent, rowIndex: number, date: string) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text');
    if (!pasteData) return;

    // 解析 Excel 复制的数据：行用 \n 分隔，列用 \t 分隔
    const rows_data = pasteData.trim().split('\n');
    const newRows = [...rows];
    
    // 从当前单元格开始填充
    const startRowIndex = rowIndex;
    const startColIndex = dates.findIndex(d => d.full === date);
    
    if (startColIndex === -1) return;

    rows_data.forEach((rowData, rowOffset) => {
      const cells = rowData.split('\t');
      const targetRowIndex = startRowIndex + rowOffset;
      
      // 如果超出当前行数，自动添加新行
      if (targetRowIndex >= newRows.length) {
        newRows.push({ platform: '', shop: '', extras: new Array(columnLabels.length).fill(''), dayData: {}, dayColors: {}, mergedCells: [] });
      }
      
      cells.forEach((cellValue, colOffset) => {
        const targetColIndex = startColIndex + colOffset;
        if (targetColIndex < dates.length) {
          const targetDate = dates[targetColIndex].full;
          newRows[targetRowIndex].dayData[targetDate] = cellValue.trim();
        }
      });
    });

    setRows(newRows);
    setEditingCell(null);
    setEditValue('');
  };

  // 处理前三列的粘贴事件
  const handleFixedColumnPaste = (e: React.ClipboardEvent, rowIndex: number, colIndex: number) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text');
    if (!pasteData) return;

    // 解析 Excel 复制的数据：行用 \n 分隔，列用 \t 分隔
    const rows_data = pasteData.trim().split('\n');
    const newRows = [...rows];
    const newFixedRows = [...fixedRows];
    
    const startRowIndex = rowIndex;
    const startColIndex = colIndex; // 0=platform, 1=shop, 2=extra, 3=extra2, 4=extra3

    rows_data.forEach((rowData, rowOffset) => {
      const cells = rowData.split('\t');
      const targetRowIndex = startRowIndex + rowOffset;
      
      // 如果超出当前行数，自动添加新行
      if (targetRowIndex >= newRows.length) {
        newRows.push({ platform: '', shop: '', extras: new Array(columnLabels.length).fill(''), dayData: {}, dayColors: {}, mergedCells: [] });
        newFixedRows.push({ platform: '', shop: '', extras: new Array(columnLabels.length).fill('') });
      }
      
      cells.forEach((cellValue, colOffset) => {
        const targetColIndex = startColIndex + colOffset;
        const trimmedValue = cellValue.trim();
        
        if (targetColIndex === 0 && targetRowIndex < newRows.length) {
          newRows[targetRowIndex].platform = trimmedValue;
          newFixedRows[targetRowIndex].platform = trimmedValue;
        } else if (targetColIndex === 1 && targetRowIndex < newRows.length) {
          newRows[targetRowIndex].shop = trimmedValue;
          newFixedRows[targetRowIndex].shop = trimmedValue;
        } else if (targetColIndex >= 2 && targetRowIndex < newRows.length) {
          // 维度列（colIndex 2+ 对应 extras 数组的索引 0+）
          const extrasIndex = targetColIndex - 2;
          const newExtras = [...(newRows[targetRowIndex].extras || [])];
          while (newExtras.length <= extrasIndex) newExtras.push('');
          newExtras[extrasIndex] = trimmedValue;
          newRows[targetRowIndex] = { ...newRows[targetRowIndex], extras: newExtras };
          const newFixedExtras = [...(newFixedRows[targetRowIndex].extras || [])];
          while (newFixedExtras.length <= extrasIndex) newFixedExtras.push('');
          newFixedExtras[extrasIndex] = trimmedValue;
          newFixedRows[targetRowIndex] = { ...newFixedRows[targetRowIndex], extras: newFixedExtras };
        }
      });
    });

    setRows(newRows);
    setFixedRows(newFixedRows);
  };

  const handleMerge = () => {
    // 处理固定列的合并
    if (selectedFixedCells.length >= 2) {
      const newRows = [...rows];
      const newFixedRows = [...fixedRows];
      const firstCell = selectedFixedCells[0];
      const [firstRow, firstCol] = firstCell.split('-').map(Number);
      
      // 获取合并的值
      const mergedValue = selectedFixedCells
        .map(cell => {
          const [r, c] = cell.split('-').map(Number);
          if (c === 0) return newRows[r].platform || '';
          if (c === 1) return newRows[r].shop || '';
          if (c >= 2) {
            const extrasIndex = c - 2;
            return newRows[r].extras?.[extrasIndex] || '';
          }
          return '';
        })
        .filter(v => v)
        .join('\n');
      
      // 设置第一个单元格的值
      if (firstCol === 0) {
        newRows[firstRow].platform = mergedValue;
        newFixedRows[firstRow].platform = mergedValue;
      } else if (firstCol === 1) {
        newRows[firstRow].shop = mergedValue;
        newFixedRows[firstRow].shop = mergedValue;
      } else if (firstCol >= 2) {
        const extrasIndex = firstCol - 2;
        const newExtras = [...(newRows[firstRow].extras || [])];
        while (newExtras.length <= extrasIndex) newExtras.push('');
        newExtras[extrasIndex] = mergedValue;
        newRows[firstRow] = { ...newRows[firstRow], extras: newExtras };
        const newFixedExtras = [...(newFixedRows[firstRow].extras || [])];
        while (newFixedExtras.length <= extrasIndex) newFixedExtras.push('');
        newFixedExtras[extrasIndex] = mergedValue;
        newFixedRows[firstRow] = { ...newFixedRows[firstRow], extras: newFixedExtras };
      }
      
      // 清空其他单元格的值
      selectedFixedCells.slice(1).forEach(cell => {
        const [r, c] = cell.split('-').map(Number);
        if (c === 0) {
          newRows[r].platform = '';
          newFixedRows[r].platform = '';
        } else if (c === 1) {
          newRows[r].shop = '';
          newFixedRows[r].shop = '';
        } else if (c >= 2) {
          const extrasIndex = c - 2;
          const newExtras = [...(newRows[r].extras || [])];
          while (newExtras.length <= extrasIndex) newExtras.push('');
          newExtras[extrasIndex] = '';
          newRows[r] = { ...newRows[r], extras: newExtras };
          const newFixedExtras = [...(newFixedRows[r].extras || [])];
          while (newFixedExtras.length <= extrasIndex) newFixedExtras.push('');
          newFixedExtras[extrasIndex] = '';
          newFixedRows[r] = { ...newFixedRows[r], extras: newFixedExtras };
        }
      });
      
      setRows(newRows);
      setFixedRows(newFixedRows);
      setSelectedFixedCells([]);
      setMergeMode(false);
      return;
    }
    
    // 处理日期列的合并
    if (selectedCells.length < 2) {
      alert('请至少选择两个单元格');
      return;
    }
    const newRows = [...rows];
    const firstCell = selectedCells[0];
    const [firstRow, firstDate] = firstCell.split('|');
    const mergedValue = selectedCells
      .map(cell => {
        const [r, d] = cell.split('|');
        return newRows[parseInt(r)].dayData[d] || '';
      })
      .filter(v => v)
      .join('\n');
    
    newRows[parseInt(firstRow)].dayData[firstDate] = mergedValue;
    newRows[parseInt(firstRow)].mergedCells = [...(newRows[parseInt(firstRow)].mergedCells || []), ...selectedCells.slice(1)];
    
    selectedCells.slice(1).forEach(cell => {
      const [r, d] = cell.split('|');
      if (parseInt(r) === parseInt(firstRow)) {
        delete newRows[parseInt(firstRow)].dayData[d];
      }
    });
    
    setRows(newRows);
    setSelectedCells([]);
    setMergeMode(false);
  };

  const handleCancelMerge = () => {
    // 如果没有选中单元格，提示用户先选择
    if (selectedCells.length === 0) {
      alert('请先点击选择要取消合并的单元格，然后再点击"取消合并"按钮');
      return;
    }
    
    const newRows = [...rows];
    let hasUnmerged = false;
    
    selectedCells.forEach(cell => {
      const [rowStr, date] = cell.split('|');
      const rowIndex = parseInt(rowStr);
      const row = newRows[rowIndex];
      
      if (!row) return;
      
      const mergedCells = row.mergedCells || [];
      
      // 检查这个单元格是否是起始单元格（有 mergedCells 列表）
      if (mergedCells.length > 0) {
        const originalValue = row.dayData[date] || '';
        const values = originalValue.split('\n');
        
        // 恢复起始单元格
        row.dayData[date] = values[0] || '';
        
        // 恢复其他被合并的单元格
        mergedCells.forEach((mc, index) => {
          const [mr, md] = mc.split('|');
          if (parseInt(mr) === rowIndex) {
            row.dayData[md] = values[index + 1] || '';
          }
        });
        
        // 清空合并列表
        row.mergedCells = [];
        hasUnmerged = true;
      }
    });
    
    if (!hasUnmerged) {
      alert('选中的单元格没有合并');
      return;
    }
    
    setRows(newRows);
    setSelectedCells([]);
    setCancelMergeMode(false);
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
      inputBg: 'focus:bg-gray-100',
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
    <div className={`bg-gray-100 rounded-lg shadow-sm border border-gray-200 overflow-hidden ${colors.sectionBorder}`}>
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
                onClick={mergeMode ? handleMerge : handleCancelMerge}
                className="px-2 py-1 text-xs rounded bg-amber-500 hover:bg-amber-600 text-white transition"
              >
                {mergeMode ? '合并' : '取消合并'}
              </button>
              <button
                onClick={() => { setMergeMode(false); setCancelMergeMode(false); setSelectedCells([]); }}
                className="px-2 py-1 text-xs rounded bg-gray-500 hover:bg-gray-600 text-white transition"
              >
                取消
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => { setMergeMode(true); setCancelMergeMode(false); }}
                className="px-2 py-1 text-xs rounded bg-amber-500 hover:bg-amber-600 text-white transition"
              >
                合并模式
              </button>
              <button
                onClick={() => { setCancelMergeMode(true); setMergeMode(false); }}
                className="px-2 py-1 text-xs rounded bg-gray-500 hover:bg-gray-600 text-white transition"
              >
                取消合并
              </button>
            </>
          )}
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className={`px-3 py-1 text-xs rounded ${colors.accentBg} ${colors.accentBgHover} text-white transition disabled:opacity-50`}
          >
            {saving ? '保存中...' : '保存'}
          </button>
          <div className="h-4 w-px bg-white/20 mx-1"></div>
          {/* 颜色按钮 - 仅在设计安排板块显示 */}
          {title === '设计安排' && (
            <>
              {[
                { color: '#d97706', textColor: 'white', ringColor: 'ring-white' },
                { color: '#ca8a04', textColor: 'white', ringColor: 'ring-white' },
                { color: '#0d9488', textColor: 'white', ringColor: 'ring-white' },
                { color: '#4b5563', textColor: 'white', ringColor: 'ring-white' },
                { color: '#d1d5db', textColor: 'black', ringColor: 'ring-white' },
                { color: '#e5e7eb', textColor: 'black', ringColor: 'ring-gray-400' },
              ].map((item, idx) => (
                editingLabelIndex === idx ? (
                  <input
                    key={idx}
                    type="text"
                    value={editingLabelText}
                    onChange={(e) => setEditingLabelText(e.target.value)}
                    onBlur={() => {
                      const newLabels = [...colorLabels];
                      newLabels[idx] = editingLabelText || colorLabels[idx];
                      setColorLabels(newLabels);
                      setEditingLabelIndex(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const newLabels = [...colorLabels];
                        newLabels[idx] = editingLabelText || colorLabels[idx];
                        setColorLabels(newLabels);
                        setEditingLabelIndex(null);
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
          )}
        </div>
      </div>

      {/* 表格 */}
      <div className="overflow-x-auto">
        <table className="border-collapse text-xs" style={{ width: "max-content" }} ref={tableRef}>
          <thead>
            <tr>
              <th className={`${colors.headerBg} ${colors.headerText} ${colors.stickyBorder} border-b text-xs font-medium px-2 py-1.5 sticky left-0 z-20 whitespace-nowrap relative text-center`} style={{ width: `${columnWidths[0]}px`, minWidth: `${columnWidths[0]}px` }}>
                <input
                  type="text"
                  value={rowLabel1}
                  onChange={(e) => setRowLabel1(e.target.value)}
                  className="bg-transparent text-xs font-medium w-full focus:outline-none px-1 py-0.5 rounded bg-white/10 text-white placeholder-white/50 text-center"
                  placeholder="品牌"
                />
                {/* 拖拽手柄 */}
                <div
                  onMouseDown={(e) => handleResizeStart(0, e)}
                  className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize bg-blue-400/30 hover:bg-blue-400/70 transition-colors"
                  style={{ zIndex: 40, pointerEvents: 'auto' }}
                />
              </th>
              <th className={`${colors.headerBg} ${colors.headerText} ${colors.stickyBorder} border-b text-xs font-medium px-2 py-1.5 sticky z-20 whitespace-nowrap relative text-center`} style={{ left: `${columnWidths[0]}px`, width: `${columnWidths[1]}px`, minWidth: `${columnWidths[1]}px` }}>
                <input
                  type="text"
                  value={rowLabel2}
                  onChange={(e) => setRowLabel2(e.target.value)}
                  className="bg-transparent text-xs font-medium w-full focus:outline-none px-1 py-0.5 rounded bg-white/10 text-white placeholder-white/50 text-center"
                  placeholder="平台"
                />
                {/* 拖拽手柄 */}
                <div
                  onMouseDown={(e) => handleResizeStart(1, e)}
                  className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize bg-blue-400/30 hover:bg-blue-400/70 transition-colors"
                  style={{ zIndex: 40, pointerEvents: 'auto' }}
                />
              </th>
              {columnLabels.map((label, colIndex) => {
                const width = columnWidths[colIndex + 2] || 80; // 维度列从索引 2 开始
                const left = columnWidths[0] + columnWidths[1] + columnWidths.slice(2, colIndex + 2).reduce((a, b) => a + b, 0);
                return (
                  <th
                    key={colIndex}
                    className={`${colors.headerBg} ${colors.headerText} ${colors.stickyBorder} border-b text-xs font-medium px-2 py-1.5 sticky z-20 group relative text-center`}
                    style={{ left: `${left}px`, width: `${width}px`, minWidth: `${width}px` }}
                  >
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={label}
                        onChange={(e) => {
                          const newLabels = [...columnLabels];
                          newLabels[colIndex] = e.target.value;
                          setColumnLabels(newLabels);
                        }}
                        className="bg-transparent text-xs font-medium w-full focus:outline-none px-1 py-0.5 rounded bg-white/10 text-white placeholder-white/50"
                        placeholder={`维度${colIndex + 1}`}
                      />
                      <button
                        onClick={() => insertColumn(colIndex)}
                        className="opacity-0 group-hover:opacity-100 text-white/60 hover:text-white text-xs px-1"
                        title="插入列"
                      >
                        +
                      </button>
                      {columnLabels.length > 1 && (
                        <button
                          onClick={() => deleteColumn(colIndex)}
                          className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 text-xs px-1"
                          title="删除列"
                        >
                          ×
                        </button>
                      )}
                    </div>
                    {/* 拖拽手柄 */}
                    <div
                      onMouseDown={(e) => handleResizeStart(colIndex + 2, e)}
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize bg-blue-400/30 hover:bg-blue-400/70 transition-colors"
                      style={{ zIndex: 40, pointerEvents: 'auto' }}
                    />
                  </th>
                );
              })}
              {dates.map((date, dateIndex) => (
                <th
                  key={date.full}
                  className={`${colors.headerBg} ${colors.headerText} border-b border-r border-white/10 text-[10px] font-medium px-0.5 py-1 min-w-[36px] sticky z-10 text-center ${
                    date.isToday ? 'bg-white/20' : ''
                  }`}
                  style={{ left: `${columnWidths[0] + columnWidths[1] + columnWidths.slice(2).reduce((a, b) => a + b, 0) + dateIndex * 36}px` }}
                >
                  <div className="flex flex-col items-center">
                    <span className="font-semibold text-[11px]">{date.day}</span>
                    <span className={`text-[9px] ${date.isWeekend ? 'text-yellow-300' : 'text-white/60'}`}>
                      周{date.weekday}
                    </span>
                    {date.holiday && (
                      <span className={`text-[8px] ${colors.holidayText} font-medium`}>
                        {date.holiday}
                      </span>
                    )}
                  </div>
                </th>
              ))}
              <th className={`${colors.headerBg} ${colors.headerText} border-b text-xs font-medium px-2 py-1.5 min-w-[40px] text-center`}>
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
                  <td className={`${stickyBg} text-xs px-2 py-1.5 ${colors.stickyBorder} ${colors.cellText} sticky left-0 z-10 font-medium text-center ${selectedFixedCells.includes(`${rowIndex}-0`) ? 'ring-2 ring-amber-400' : ''}`} style={{ width: `${columnWidths[0]}px`, minWidth: `${columnWidths[0]}px` }}>
                    <input
                      type="text"
                      value={row.platform}
                      onChange={(e) => {
                        if (mergeMode) return; // 合并模式下不允许编辑
                        const newRows = [...rows];
                        newRows[rowIndex] = { ...newRows[rowIndex], platform: e.target.value };
                        setRows(newRows);
                        // 同时更新 fixedRows
                        const newFixedRows = [...fixedRows];
                        newFixedRows[rowIndex] = { ...newFixedRows[rowIndex], platform: e.target.value };
                        setFixedRows(newFixedRows);
                      }}
                      onClick={() => handleFixedColumnClick(rowIndex, 0)}
                      onPaste={(e) => handleFixedColumnPaste(e, rowIndex, 0)}
                      className={`bg-transparent text-[10px] w-full focus:outline-none px-1 py-0.5 rounded ${colors.inputBg} ${colors.inputText} font-medium`}
                      placeholder=""
                      disabled={mergeMode}
                    />
                  </td>
                  <td className={`${stickyBg} text-xs px-2 py-1.5 ${colors.stickyBorder} ${colors.cellText} sticky z-10 text-center ${selectedFixedCells.includes(`${rowIndex}-1`) ? 'ring-2 ring-amber-400' : ''}`} style={{ left: `${columnWidths[0]}px`, width: `${columnWidths[1]}px`, minWidth: `${columnWidths[1]}px` }}>
                    <input
                      type="text"
                      value={row.shop}
                      onChange={(e) => {
                        if (mergeMode) return; // 合并模式下不允许编辑
                        const newRows = [...rows];
                        newRows[rowIndex] = { ...newRows[rowIndex], shop: e.target.value };
                        setRows(newRows);
                        // 同时更新 fixedRows
                        const newFixedRows = [...fixedRows];
                        newFixedRows[rowIndex] = { ...newFixedRows[rowIndex], shop: e.target.value };
                        setFixedRows(newFixedRows);
                      }}
                      onClick={() => handleFixedColumnClick(rowIndex, 1)}
                      onPaste={(e) => handleFixedColumnPaste(e, rowIndex, 1)}
                      className={`bg-transparent text-[10px] w-full focus:outline-none px-1 py-0.5 rounded ${colors.inputBg} ${colors.inputText}`}
                      placeholder=""
                      disabled={mergeMode}
                    />
                  </td>

                  {columnLabels.map((label, colIndex) => {
                    const width = columnWidths[colIndex + 2] || 80;
                    const left = columnWidths[0] + columnWidths[1] + columnWidths.slice(2, colIndex + 2).reduce((a, b) => a + b, 0);
                    return (
                      <td key={colIndex} className={`${stickyBg} text-xs px-1 py-1 ${colors.stickyBorder} ${colors.cellText} sticky z-10 text-center ${selectedFixedCells.includes(`${rowIndex}-${colIndex + 2}`) ? 'ring-2 ring-amber-400' : ''}`} style={{ left: `${left}px`, width: `${width}px`, minWidth: `${width}px` }}>
                        <textarea
                          value={row.extras?.[colIndex] || ''}
                          onChange={(e) => {
                            if (mergeMode) return;
                            const newRows = [...rows];
                            const newExtras = [...(newRows[rowIndex].extras || [])];
                            newExtras[colIndex] = e.target.value;
                            newRows[rowIndex] = { ...newRows[rowIndex], extras: newExtras };
                            setRows(newRows);
                            const newFixedRows = [...fixedRows];
                            const newFixedExtras = [...(newFixedRows[rowIndex].extras || [])];
                            newFixedExtras[colIndex] = e.target.value;
                            newFixedRows[rowIndex] = { ...newFixedRows[rowIndex], extras: newFixedExtras };
                            setFixedRows(newFixedRows);
                          }}
                          onClick={() => handleFixedColumnClick(rowIndex, colIndex + 2)}
                          onPaste={(e) => handleFixedColumnPaste(e, rowIndex, colIndex + 2)}
                          className={`bg-transparent text-[10px] w-full focus:outline-none px-1 py-0.5 rounded resize-none overflow-hidden whitespace-normal ${colors.inputBg} ${colors.inputText}`}
                          placeholder=""
                          disabled={mergeMode}
                          rows={1}
                          style={{ minHeight: '24px', maxHeight: '120px' }}
                          onInput={(e) => {
                            const target = e.target as HTMLTextAreaElement;
                            target.style.height = 'auto';
                            target.style.height = Math.min(target.scrollHeight, 120) + 'px';
                          }}
                        />
                      </td>
                    );
                  })}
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
                      
                      // 检查这个单元格是否是合并的起始单元格
                      let colSpan = 1;
                      if (row.mergedCells && row.mergedCells.length > 0) {
                        for (let i = dateIndex + 1; i < dates.length; i++) {
                          const nextCellKey = `${rowIndex}|${dates[i].full}`;
                          if (mergedSet.has(nextCellKey)) {
                            colSpan++;
                          } else {
                            break;
                          }
                        }
                        if (colSpan > 1) {
                          skipUntil = dateIndex + colSpan;
                        }
                      }
                      
                      rendered.push(
                        <td
                          key={date.full}
                          colSpan={colSpan}
                          className={`${rowBg} text-[10px] px-0.5 py-1 ${colors.cellBorder} ${colors.cellText} ${
                            date.isToday ? colors.todayBg : ''
                          } ${isSelected ? 'ring-2 ring-amber-400 ring-inset' : ''} cursor-pointer ${colors.hoverBg} transition min-h-[24px] sticky z-10 text-center`}
                          style={{ 
                            left: `${columnWidths[0] + columnWidths[1] + columnWidths.slice(2).reduce((a, b) => a + b, 0) + dateIndex * 36}px`,
                            ...(cellColor ? { backgroundColor: cellColor, color: 'white' } : {})
                          }}
                          onClick={() => handleCellClick(rowIndex, date.full)}
                          onPaste={(e) => handlePaste(e, rowIndex, date.full)}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={handleCellEdit}
                              onKeyDown={(e) => e.key === 'Enter' && handleCellEdit()}
                              autoFocus
                              className="w-full h-full bg-transparent outline-none text-[10px]"
                            />
                          ) : (
                            <div className="whitespace-pre-wrap break-words min-h-[16px]">
                              {row.dayData[date.full] || ''}
                            </div>
                          )}
                        </td>
                      );
                    });
                    
                    return rendered;
                  })()}
                  <td className={`${rowBg} text-xs px-2 py-1.5 ${colors.cellText} text-center`}>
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
