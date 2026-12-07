'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { ContentSyncSnapshot } from '@/lib/selected-shop-content-sync';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ChevronLeft, ChevronRight, Save, Download, Upload, Merge, SplitSquareHorizontal as Unmerge, Palette, Loader2, Check, CheckCircle2, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Trash2, TextCursorInput, User, Calendar, Eye, EyeOff, Plus, Edit, Store, RefreshCw, Copy, Scissors, ClipboardPaste, PersonStanding } from 'lucide-react';
import { getSupabaseBrowserClientWithRetry } from '@/lib/supabase-browser';
import { useAuth } from '@/lib/auth-context';
import { PersonBadgeList, splitPersonNames } from '@/components/ui/person-badge';
import { TaxonomyBadge } from '@/components/ui/taxonomy-badge';

// ============ 类型 ============
type FixedColumn = { key: string; label: string; width: number };
type RowData = Record<string, string>;
type CellKey = string; // `${rowIndex}:${colIndex}`
type MergeInfo = { row: number; col: number; rowSpan: number; colSpan: number };
type Shop = { id: string; brand: string; platform: string; shop_name: string; owner: string; product_tags?: string[] };
type ProfileOption = { id: string; display_name?: string | null; username?: string | null };
type BasicDataOption = { id: string; name: string };
type ApiResult = { success?: boolean; error?: string; data?: Shop[] };

// ============ 日期工具 ============
function getDaysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}
function getWeekdayCN(year: number, month: number, day: number) {
  const week = ['日', '一', '二', '三', '四', '五', '六'];
  return '星期' + week[new Date(year, month - 1, day).getDay()];
}
function dateFullStr(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function dateShort(year: number, month: number, day: number) {
  return `${month}/${day}`;
}

// ============ 默认数据结构 ============
const DEFAULT_FIXED_COLUMNS: FixedColumn[] = [
  { key: 'post', label: '岗位', width: 90 },
  { key: 'dimension', label: '工作维度', width: 100 },
  { key: 'statement', label: '陈述', width: 120 },
  { key: 'content', label: '工作内容概述', width: 260 },
  { key: 'col_left', label: '新增', width: 100 },
  { key: 'owner', label: '负责人', width: 90 },
];

const DEFAULT_ROWS: RowData[] = [
  { post: '跑楼', dimension: '跑楼', statement: '层级', content: '登记' },
  { post: '跑楼', dimension: '跑楼', statement: '小二群信息', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '品牌方群信息', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '微信群信息', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '站内信', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '推广费检查', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '邮件', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '缺货检查', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '退货检查', content: '回复及增加到工作任务' },
  { post: '跑楼', dimension: '跑楼', statement: '罚款', content: '通知及增加到工作任务' },
  { post: '审单', dimension: '审单', statement: '常规审单', content: '发货马上超时' },
  { post: '打单', dimension: '打单', statement: '常规操作', content: '1.打单 2.分单 3.反审 4.停发处理 5.其他快递 6.同步失败处理' },
  { post: '打单', dimension: '找人代发', statement: '找人代发订单', content: '1.找人代发操作 2.上传单号' },
  { post: '售前', dimension: '接待', statement: '日常/活动接待', content: '1.昨天晚上的无人接待是否正常滚入' },
  { post: '售前', dimension: '接待', statement: '回复优化', content: '1.查看回复时长及转化率等相关数据记录问题' },
  { post: '售前', dimension: '催单', statement: '催单', content: '1.拍下催单 2.连带催单' },
  { post: '售后', dimension: '揽收', statement: '揽收', content: '1.提交揽收 2.揽收监控' },
  { post: '售后', dimension: '退款', statement: '平台操作查漏处理（及时准确性）', content: '1.仅退款 2.退货退款 3.退差价 4.补发 5.极速退款' },
  { post: '售后', dimension: '拦截', statement: '拦截操作及查漏', content: '1.补发/拦截/滞留等ERP登记 2.拦截快递通知' },
  { post: '售后', dimension: '退件', statement: '退件处理', content: '1.根据产品实际情况ERP登记 2.查阅是否到货' },
  { post: '售后', dimension: '中差评', statement: '中差评查漏及处理', content: '1.中差评工单登记或查找 2.中差评删除/追平等处理' },
  { post: '增值服务', dimension: '发票', statement: '发票处理', content: '1.临期发票监控及操作 2.发票表格登记 3.上传发票' },
  { post: '数据下载', dimension: '店铺诊断', statement: '基础销售', content: '销售额/退款金额/实际销售额/退款比例/访客数/转化率/客单价' },
  { post: '数据下载', dimension: '店铺诊断', statement: '回头客', content: '老买家金额/新买家金额/老买家金额占比/老买家数/新买家数/老买家占比' },
  { post: '数据下载', dimension: '店铺诊断', statement: '推广费', content: '推广费/推广费比例/实际推广费/实际比例/付费成交金额/付费成交金额比例' },
  { post: '数据下载', dimension: '店铺诊断', statement: '品类结构', content: '访客数/销售金额' },
];

const PALETTE = ['#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f1f5f9'];

// 冻结前 6 列（固定列：岗位/工作维度/陈述/工作内容概述/新增/负责人）
const FROZEN_COUNT = 6;

// 日期单元格只保留两种状态：√ = 已完成，空值 = 未进行。
const COMPLETE_MARK = '√';
const STATUS_COLORS: Record<string, string> = {
  done: '#064e3b',
};

function normalizeDayStatus(
  value: unknown,
  legacy?: { year: number; month: number; fixedColumnCount: number }
): Record<CellKey, string> {
  if (!value || typeof value !== 'object') return {};
  const normalized: Record<CellKey, string> = {};
  for (const [key, status] of Object.entries(value as Record<CellKey, unknown>)) {
    if (status !== 'done' && status !== COMPLETE_MARK) continue;
    const dated = /^(\d+):(\d{4}-\d{2}-\d{2})$/.exec(key);
    if (dated) {
      normalized[key] = 'done';
      continue;
    }
    const positioned = /^(\d+):(\d+)$/.exec(key);
    if (!positioned || !legacy) continue;
    const day = Number(positioned[2]) - legacy.fixedColumnCount + 1;
    if (day < 1 || day > getDaysInMonth(legacy.year, legacy.month)) continue;
    normalized[`${positioned[1]}:${dateFullStr(legacy.year, legacy.month, day)}`] = 'done';
  }
  return normalized;
}

function toGraySurface(color: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) return '#334155';
  const value = Number.parseInt(match[1], 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  const luminance = red * 0.299 + green * 0.587 + blue * 0.114;
  if (luminance >= 225) return '#f1f5f9';
  if (luminance >= 185) return '#cbd5e1';
  if (luminance >= 140) return '#94a3b8';
  if (luminance >= 95) return '#64748b';
  if (luminance >= 55) return '#475569';
  return '#1e293b';
}

function textColorForSurface(color: string) {
  const value = Number.parseInt(color.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return red * 0.299 + green * 0.587 + blue * 0.114 >= 155 ? '#0f172a' : '#f1f5f9';
}

export default function WorkContentTablePage() {
  const { session } = useAuth();
  const [startDate, setStartDate] = useState('2026-09-01');
  const [columns, setColumns] = useState<FixedColumn[]>(DEFAULT_FIXED_COLUMNS);
  const [rows, setRows] = useState<RowData[]>(DEFAULT_ROWS);
  const [dayData, setDayData] = useState<Record<CellKey, string>>({});
  const [dayColors, setDayColors] = useState<Record<CellKey, string>>({});
  const [dayStatus, setDayStatus] = useState<Record<CellKey, string>>({});
  const [tableOwner, setTableOwner] = useState('');
  const [mergedCells, setMergedCells] = useState<MergeInfo[]>([]);
  const [colWidths, setColWidths] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedTip, setSavedTip] = useState(false);
  const [syncSnapshot, setSyncSnapshot] = useState<ContentSyncSnapshot | null>(null);
  const [syncShops, setSyncShops] = useState<Shop[]>([]);
  const [syncTargets, setSyncTargets] = useState<Set<string>>(new Set());
  const [syncSearch, setSyncSearch] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const syncInFlight = useRef(false);
  const [syncResults, setSyncResults] = useState<{ shopId: string; shopName: string; success: boolean; error?: string }[]>([]);
  const [selectStart, setSelectStart] = useState<{ row: number; col: number } | null>(null);
  const [selectEnd, setSelectEnd] = useState<{ row: number; col: number } | null>(null);
  const [editingCell, setEditingCell] = useState<{ row: number; col: number } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [activeColor, setActiveColor] = useState('#64748b');
  const [tableName, setTableName] = useState('请先选择店铺');
  const [inputMode, setInputMode] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const isMouseDownRef = useRef(false);
  // 剪贴板：复制/粘贴的（行-列）二维文本数组
  const [clipboardData, setClipboardData] = useState<string[][] | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; row: number; col: number } | null>(null);

  // 从 startDate 生成日期列表（显示30天）
  const dates = useMemo(() => {
    const [y, m, d] = startDate.split('-').map(Number);
    const result = [];
    const current = new Date(y, m - 1, d);
    for (let i = 0; i < 30; i++) {
      result.push({
        year: current.getFullYear(),
        month: current.getMonth() + 1,
        day: current.getDate(),
      });
      current.setDate(current.getDate() + 1);
    }
    return result;
  }, [startDate]);

  const dayStatusKeyForCell = useCallback((row: number, col: number) => {
    const date = dates[col - columns.length];
    return date ? `${row}:${dateFullStr(date.year, date.month, date.day)}` : `${row}:${col}`;
  }, [columns.length, dates]);

  const totalCols = columns.length + dates.length;

  // 固定列累加左偏移（用于冻结列 sticky）
  const colOffsets = useMemo(() => {
    const arr: number[] = [0];
    for (let i = 0; i < columns.length; i++) {
      arr.push(arr[i] + (colWidths[columns[i].key] || columns[i].width));
    }
    return arr;
  }, [columns, colWidths]);

  // 列宽合并：通过 colWidths 覆盖默认宽度
  const effectiveWidth = useCallback(
    (colKey: string, defaultWidth: number) => colWidths[colKey] || defaultWidth,
    [colWidths]
  );
  const fixedColKey = (colIndex: number) => columns[colIndex]?.key || '';

  const [currentShopId, setCurrentShopId] = useState<string | null>(null);
  const [currentShop, setCurrentShop] = useState<Shop | null>(null);

  // 加载数据
  const loadData = useCallback(
    async (y: number, m: number) => {
      setLoading(true);
      try {
        if (!currentShopId) {
          setColumns(DEFAULT_FIXED_COLUMNS);
          setRows(DEFAULT_ROWS);
          setDayData({});
          setDayColors({});
          setDayStatus({});
          setMergedCells([]);
          setColWidths({});
          return;
        }
        const token = session?.access_token || '';

        const url = `/api/work-content-tables?year=${y}&month=${m}&shopId=${encodeURIComponent(currentShopId)}`;
        const res = await fetch(url, { headers: { 'x-session': token } });
        const json = await res.json();
        if (res.ok && json.data) {
          const d = json.data;
          setColumns(d.fixed_columns?.length ? d.fixed_columns : DEFAULT_FIXED_COLUMNS);
          setRows(d.rows_data?.length ? d.rows_data : DEFAULT_ROWS);
          setDayData(d.day_data || {});
          setDayColors(d.day_colors || {});
          setDayStatus(normalizeDayStatus(d.day_status, {
            year: Number(d.year || y),
            month: Number(d.month || m),
            fixedColumnCount: Array.isArray(d.fixed_columns) && d.fixed_columns.length ? d.fixed_columns.length : DEFAULT_FIXED_COLUMNS.length,
          }));
          setMergedCells(d.merged_cells || []);
          setColWidths(d.col_widths || {});
        } else if (res.ok) {
          // 新店铺尚无内容时必须回到独立空模板，不能残留上一家店的数据。
          setColumns(DEFAULT_FIXED_COLUMNS);
          setRows(DEFAULT_ROWS);
          setDayData({});
          setDayColors({});
          setDayStatus({});
          setMergedCells([]);
          setColWidths({});
        } else {
          throw new Error(json.error || '加载工作表失败');
        }
      } catch (e) {
        console.error('加载表格失败', e);
      } finally {
        setLoading(false);
      }
    },
    [currentShopId, session?.access_token]
  );

  useEffect(() => {
    const [y, m] = startDate.split('-').map(Number);
    loadData(y, m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, currentShopId, tableName]);

  // 保存
  const handleSave = async () => {
    if (!currentShopId || !currentShop) {
      alert('请先从店铺列表选择一个店铺，再保存工作表');
      return;
    }
    setSaving(true);
    setSavedTip(false);
    try {
      const token = session?.access_token || '';
      
      const body: Record<string, unknown> = {
        tableName: currentShop.shop_name,
        year: Number(startDate.split('-')[0]),
        month: Number(startDate.split('-')[1]),
        fixedColumns: columns,
        rowsData: rows,
        dayData,
        dayColors,
        dayStatus: normalizeDayStatus(dayStatus, {
          year: Number(startDate.split('-')[0]),
          month: Number(startDate.split('-')[1]),
          fixedColumnCount: columns.length,
        }),
        mergedCells,
        colWidths,
        tableOwner: currentShop.owner || '',
        shopId: currentShopId,
      };
      const res = await fetch('/api/work-content-tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session': token },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (json.success) {
        setSavedTip(true);
        setTimeout(() => setSavedTip(false), 2000);
      } else {
        alert('保存失败: ' + (json.error || '未知错误'));
      }
    } catch (e: unknown) {
      alert('保存失败: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setSaving(false);
    }
  };

  // ====== 选中区域 ======
  const selection = useMemo(() => {
    if (!selectStart || !selectEnd) return null;
    const r1 = Math.min(selectStart.row, selectEnd.row);
    const r2 = Math.max(selectStart.row, selectEnd.row);
    const c1 = Math.min(selectStart.col, selectEnd.col);
    const c2 = Math.max(selectStart.col, selectEnd.col);
    return { r1, r2, c1, c2 };
  }, [selectStart, selectEnd]);

  const openShopContentSync = async () => {
    if (!currentShopId || loading || saving || syncInFlight.current) return;
    if (!selection) {
      setInputMode(false);
      setSelectMode(true);
      alert('已进入选择模式，请先拖选需要同步的内容，再点击同步到店铺');
      return;
    }
    if (selection.c2 >= columns.length) return alert('只支持同步内容列，不同步右侧的每日完成记录');
    if (selection.r2 - selection.r1 > 199 || selection.c2 - selection.c1 > 19) return alert('每次最多选择 200 行、20 列');
    const snapshotRows = rows.map(row => ({ ...row }));
    if (editingCell && editingCell.col < columns.length) snapshotRows[editingCell.row][columns[editingCell.col].key] = editValue;
    setSyncSnapshot({ fixedColumns: columns.map(column => ({ ...column })), rowsData: snapshotRows, selection: { ...selection } });
    setSyncTargets(new Set());
    setSyncSearch('');
    setSyncResults([]);
    setSyncShops([]);
    setSyncBusy(true);
    syncInFlight.current = true;
    try {
      // Fetch the full list, independently of the shop-manager filters.
      const res = await fetch('/api/shops', { headers: { 'x-session': session?.access_token || '' } });
      const json = await res.json();
      if (!res.ok || !json.success || !Array.isArray(json.data)) throw new Error(json.error || '加载店铺失败');
      setSyncShops(json.data.filter((shop: Shop) => shop.id !== currentShopId));
    } catch (error) {
      setSyncSnapshot(null);
      alert(error instanceof Error ? error.message : '加载店铺失败');
    } finally {
      syncInFlight.current = false;
      setSyncBusy(false);
    }
  };

  const syncSelectedShopContent = async () => {
    if (!syncSnapshot || !syncTargets.size || syncInFlight.current) return;
    if (syncTargets.size > 50) return alert('每次最多同步 50 个店铺');
    syncInFlight.current = true;
    setSyncBusy(true);
    setSyncResults([]);
    try {
      const res = await fetch('/api/work-content-tables/sync', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
        body: JSON.stringify({ sourceShopId: currentShopId, year: Number(startDate.split('-')[0]), month: Number(startDate.split('-')[1]),
          snapshot: syncSnapshot, targetShopIds: [...syncTargets] }),
      });
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.results)) throw new Error(json.error || '同步失败');
      setSyncResults(json.results);
      // Keep only unsuccessful shops checked, so retry never repeats successful targets.
      setSyncTargets(new Set(json.results.filter((result: { success: boolean }) => !result.success).map((result: { shopId: string }) => result.shopId)));
    } catch (error) {
      alert('同步结果未确认：' + (error instanceof Error ? error.message : '网络异常') + '。请检查目标店铺后再重试。');
    } finally {
      syncInFlight.current = false;
      setSyncBusy(false);
    }
  };

  // 合并选中单元格
  const handleMerge = () => {
    if (!selection || !isSelectionMergeable()) return;
    const { r1, r2, c1, c2 } = selection;
    setMergedCells((prev) => [...prev, { row: r1, col: c1, rowSpan: r2 - r1 + 1, colSpan: c2 - c1 + 1 }]);
    setSelectEnd(null);
    setSelectStart(null);
  };

  // 检查选中区域是否可合并（区域内无已有合并，且不跨已有合并边界）
  const isSelectionMergeable = () => {
    if (!selection) return false;
    const { r1, r2, c1, c2 } = selection;
    for (const m of mergedCells) {
      const mEndRow = m.row + m.rowSpan - 1;
      const mEndCol = m.col + m.colSpan - 1;
      // 选中区域与已有合并有交集且不相等，则不可
      const overlap = !(r2 < m.row || r1 > mEndRow || c2 < m.col || c1 > mEndCol);
      if (overlap) return false;
    }
    return true;
  };

  // 查找包含 (row,col) 的合并
  const findMergeAt = (row: number, col: number) => mergedCells.find((m) => row >= m.row && row < m.row + m.rowSpan && col >= m.col && col < m.col + m.colSpan);

  // 取消合并：取消第一个覆盖选中起点的合并，若选中区域有多个，逐个取消
  const handleUnmerge = () => {
    if (!selection) return;
    const { r1, r2, c1, c2 } = selection;
    const covered = mergedCells.filter((m) => {
      const mEndRow = m.row + m.rowSpan - 1;
      const mEndCol = m.col + m.colSpan - 1;
      return !(mEndRow < r1 || m.row > r2 || mEndCol < c1 || m.col > c2);
    });
    if (covered.length === 0) return;
    const coveredIds = new Set(covered.map((m) => `${m.row}:${m.col}:${m.rowSpan}:${m.colSpan}`));
    setMergedCells((prev) => prev.filter((m) => !coveredIds.has(`${m.row}:${m.col}:${m.rowSpan}:${m.colSpan}`)));
    setSelectEnd(null);
    setSelectStart(null);
  };

  // ====== 编辑单元格 ======
  const isCellVisibleOrMergedStart = (row: number, col: number) => {
    const m = findMergeAt(row, col);
    return !m || (m.row === row && m.col === col);
  };

  const beginEdit = (row: number, col: number) => {
    const dayKey = dayStatusKeyForCell(row, col);
    const val = col < columns.length
      ? rows[row]?.[columns[col].key] || ''
      : dayStatus[dayKey] === 'done' ? COMPLETE_MARK : '';
    setEditingCell({ row, col });
    setEditValue(val);
  };

  const commitEdit = () => {
    if (!editingCell) return;
    const { row, col } = editingCell;
    if (col < columns.length) {
      const key = columns[col].key;
      setRows((prev) => {
        const next = [...prev];
        next[row] = { ...next[row], [key]: editValue };
        return next;
      });
    } else {
      const dayKey = dayStatusKeyForCell(row, col);
      const normalized = editValue.trim();
      if (normalized && normalized !== COMPLETE_MARK) {
        alert(`日期状态只允许输入“${COMPLETE_MARK}”或留空`);
        setEditValue(dayStatus[dayKey] === 'done' ? COMPLETE_MARK : '');
        return;
      }
      setDayStatus((prev) => {
        const next = { ...prev };
        if (normalized === COMPLETE_MARK) next[dayKey] = 'done';
        else delete next[dayKey];
        return next;
      });
    }
    setEditingCell(null);
  };

  // ====== 复制/粘贴 ======
  const getCellValue = (row: number, col: number): string => {
    if (col < columns.length) return rows[row]?.[columns[col].key] || '';
    return dayStatus[dayStatusKeyForCell(row, col)] === 'done' ? COMPLETE_MARK : '';
  };

  const setCellValue = (row: number, col: number, val: string) => {
    if (col < columns.length) {
      const key = columns[col].key;
      setRows((prev) => {
        if (!prev[row]) return prev;
        const next = [...prev];
        next[row] = { ...next[row], [key]: val };
        return next;
      });
    } else {
      const dayKey = dayStatusKeyForCell(row, col);
      const normalized = val.trim();
      setDayStatus((prev) => {
        const next = { ...prev };
        if (normalized === COMPLETE_MARK) next[dayKey] = 'done';
        else delete next[dayKey];
        return next;
      });
    }
  };

  const writeClipboardText = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // HTTP 或浏览器权限限制时使用兼容方案。
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  };

  // 复制选中区域（Ctrl+C / 右键-复制）
  const handleCopy = () => {
    if (!selection) return;
    const { r1, r2, c1, c2 } = selection;
    const grid: string[][] = [];
    for (let r = r1; r <= r2; r++) {
      const rowArr: string[] = [];
      for (let c = c1; c <= c2; c++) {
        rowArr.push(getCellValue(r, c));
      }
      grid.push(rowArr);
    }
    setClipboardData(grid);
    void writeClipboardText(grid.map((line) => line.join('\t')).join('\n'));
  };

  // 复制为 TSV 文本到系统剪贴板
  const handleCopyToSystem = async () => {
    if (!selection) return;
    const { r1, r2, c1, c2 } = selection;
    const lines: string[] = [];
    for (let r = r1; r <= r2; r++) {
      const cells: string[] = [];
      for (let c = c1; c <= c2; c++) {
        cells.push(getCellValue(r, c));
      }
      lines.push(cells.join('\t'));
    }
    await writeClipboardText(lines.join('\n'));
  };

  // 粘贴到选中区域起点（Ctrl+V / 右键-粘贴）
  const handlePaste = (data: string[][] | string | null) => {
    if (!data || !selection) return;
    const { r1, c1 } = selection;
    const grid: string[][] = typeof data === 'string'
      ? data.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'))
      : data;
    if (!grid || grid.length === 0) return;
    const invalidStatus = grid.some((line, dr) => line.some((value, dc) => {
      const r = r1 + dr;
      const c = c1 + dc;
      return r < rows.length
        && c < totalCols
        && c >= columns.length
        && value.trim() !== ''
        && value.trim() !== COMPLETE_MARK;
    }));
    if (invalidStatus) {
      alert(`日期状态只允许粘贴“${COMPLETE_MARK}”或空值，本次粘贴未执行`);
      return;
    }
    for (let dr = 0; dr < grid.length; dr++) {
      for (let dc = 0; dc < grid[dr].length; dc++) {
        const r = r1 + dr;
        const c = c1 + dc;
        if (r < rows.length && c < totalCols) {
          setCellValue(r, c, grid[dr][dc]);
        }
      }
    }
  };

  // 从系统剪贴板读取并粘贴
  const handlePasteFromSystem = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) handlePaste(text);
    } catch {
      /* not permitted, ignore */
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (syncSnapshot) return;
      const active = document.activeElement?.tagName;
      if (active === 'INPUT' || active === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
      } else if (e.key === 'Escape') {
        setCtxMenu(null);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (syncSnapshot) return;
      const active = document.activeElement?.tagName;
      if (active === 'INPUT' || active === 'TEXTAREA' || editingCell || !selection) return;
      const text = e.clipboardData?.getData('text/plain');
      if (text === undefined || text === '') return;
      e.preventDefault();
      handlePaste(text);
    };
    const onMouseUp = () => {
      isMouseDownRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('mouseup', onMouseUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, rows, dayData, dayStatus, columns, totalCols, syncSnapshot]);

  // 右键菜单快捷操作
  const handleCtxAction = (action: 'copy' | 'paste' | 'cut') => {
    if (!ctxMenu) return;
    const { row, col } = ctxMenu;
    if (action === 'copy') {
      if (!selection) {
        setSelectStart({ row, col });
        setSelectEnd({ row, col });
        setTimeout(() => {
          setClipboardData([[getCellValue(row, col)]]);
        }, 0);
      } else {
        handleCopy();
      }
    } else if (action === 'cut') {
      if (!selection) {
        handleCopy();
      } else {
        handleCopy();
      }
      const { r1, r2, c1, c2 } = selection || { r1: row, r2: row, c1: col, c2: col };
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          setCellValue(r, c, '');
        }
      }
    } else if (action === 'paste') {
      if (clipboardData) {
        setSelectStart({ row, col });
        setSelectEnd({ row, col });
        setTimeout(() => handlePaste(clipboardData), 0);
      }
    }
    setCtxMenu(null);
  };

  // ====== 底色上色 ======
  const handleColor = (color: string) => {
    setActiveColor(color);
    if (selection) {
      const { r1, r2, c1, c2 } = selection;
      const updates: Record<CellKey, string> = {};
      // 只给每个合并的起始格和普通格上色
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const key = `${r}:${c}`;
          updates[key] = color;
        }
      }
      setDayColors((prev) => ({ ...prev, ...updates }));
    }
  };

  // ====== 插入/删除行 ======
  const handleInsertRow = (position: 'above' | 'below') => {
    const at = selection
      ? (position === 'above' ? selection.r1 : selection.r2 + 1)
      : (position === 'above' ? 0 : rows.length);
    setRows((prev) => {
      const next = [...prev];
      next.splice(at, 0, {});
      return next;
    });
    const shiftRow = (obj: Record<CellKey, string>) => {
      const next: Record<CellKey, string> = {};
      for (const [k, v] of Object.entries(obj)) {
        const [r, c] = k.split(':').map(Number);
        next[`${r >= at ? r + 1 : r}:${c}`] = v;
      }
      return next;
    };
    setDayData((prev) => shiftRow(prev));
    setDayColors((prev) => shiftRow(prev));
    setDayStatus((prev) => Object.fromEntries(Object.entries(prev).map(([key, value]) => {
      const separator = key.indexOf(':');
      const row = Number(key.slice(0, separator));
      const suffix = key.slice(separator + 1);
      return [`${row >= at ? row + 1 : row}:${suffix}`, value];
    })));
    setMergedCells((prev) => prev.map((m) => (m.row >= at ? { ...m, row: m.row + 1 } : m)));
  };

  const handleDeleteRow = () => {
    if (!selection) return;
    const { r1, r2 } = selection;
    const start = r1;
    const count = r2 - r1 + 1;
    setRows((prev) => prev.filter((_, i) => i < start || i >= start + count));
    const remapRow = (obj: Record<CellKey, string>) => {
      const next: Record<CellKey, string> = {};
      for (const [k, v] of Object.entries(obj)) {
        const [r, c] = k.split(':').map(Number);
        if (r >= start && r < start + count) continue;
        next[`${r >= start + count ? r - count : r}:${c}`] = v;
      }
      return next;
    };
    setDayData((prev) => remapRow(prev));
    setDayColors((prev) => remapRow(prev));
    setDayStatus((prev) => {
      const next: Record<CellKey, string> = {};
      for (const [key, value] of Object.entries(prev)) {
        const separator = key.indexOf(':');
        const row = Number(key.slice(0, separator));
        if (row >= start && row < start + count) continue;
        const suffix = key.slice(separator + 1);
        next[`${row >= start + count ? row - count : row}:${suffix}`] = value;
      }
      return next;
    });
    setMergedCells((prev) =>
      prev
        .filter((m) => !(m.row >= start && m.row < start + count))
        .map((m) => (m.row >= start + count ? { ...m, row: m.row - count } : m))
    );
  };

  // ====== 插入/删除列（仅固定列区域） ======
  const customColCounter = useRef(0);
  const handleInsertColumn = (position: 'left' | 'right') => {
    const selectedCol = selection
      ? (selection.c1 < columns.length ? selection.c1 : columns.length - 1)
      : columns.length - 1;
    const at = selection
      ? (position === 'left' ? selectedCol : Math.min(selectedCol + 1, columns.length))
      : (position === 'left' ? 0 : columns.length);
    customColCounter.current += 1;
    const key = `custom_${customColCounter.current}`;
    const newCol: FixedColumn = { key, label: `新列${customColCounter.current}`, width: 100 };
    setColumns((prev) => {
      const next = [...prev];
      next.splice(at, 0, newCol);
      return next;
    });
    const remapCol = (obj: Record<CellKey, string>) => {
      const next: Record<CellKey, string> = {};
      for (const [k, v] of Object.entries(obj)) {
        const [r, c] = k.split(':').map(Number);
        next[`${r}:${c >= at ? c + 1 : c}`] = v;
      }
      return next;
    };
    setDayData((prev) => remapCol(prev));
    setDayColors((prev) => remapCol(prev));
    setMergedCells((prev) => prev.map((m) => (m.col >= at ? { ...m, col: m.col + 1 } : m)));
  };

  // ====== 在负责人列左侧插入一列 ======
  const handleInsertColumnBeforeOwner = () => {
    const ownerIdx = columns.findIndex((c) => c.key === 'owner');
    const at = ownerIdx >= 0 ? ownerIdx : columns.length; // 找不到则追加到末尾前
    customColCounter.current += 1;
    const key = `custom_${customColCounter.current}`;
    const newCol: FixedColumn = { key, label: `新列${customColCounter.current}`, width: 100 };
    setColumns((prev) => {
      const next = [...prev];
      next.splice(at, 0, newCol);
      return next;
    });
    const remapCol = (obj: Record<CellKey, string>) => {
      const next: Record<CellKey, string> = {};
      for (const [k, v] of Object.entries(obj)) {
        const [r, c] = k.split(':').map(Number);
        next[`${r}:${c >= at ? c + 1 : c}`] = v;
      }
      return next;
    };
    setDayData((prev) => remapCol(prev));
    setDayColors((prev) => remapCol(prev));
    setMergedCells((prev) => prev.map((m) => (m.col >= at ? { ...m, col: m.col + 1 } : m)));
  };

  const handleDeleteColumn = () => {
    if (!selection) return;
    const at = selection.c1;
    if (at >= columns.length) return; // 日期列不可删除
    setColumns((prev) => {
      const next = [...prev];
      next.splice(at, 1);
      return next;
    });
    const remapCol = (obj: Record<CellKey, string>) => {
      const next: Record<CellKey, string> = {};
      for (const [k, v] of Object.entries(obj)) {
        const [r, c] = k.split(':').map(Number);
        if (c === at) continue;
        next[`${r}:${c > at ? c - 1 : c}`] = v;
      }
      return next;
    };
    setDayData((prev) => remapCol(prev));
    setDayColors((prev) => remapCol(prev));
    setMergedCells((prev) =>
      prev
        .filter((m) => !(m.col <= at && m.col + m.colSpan - 1 >= at))
        .map((m) => (m.col > at ? { ...m, col: m.col - 1 } : m))
    );
  };

  // ====== 导出 CSV ======
  const handleExport = () => {
    const header = [...columns.map((c) => c.label), ...dates.map((d) => `${dateShort(d.year, d.month, d.day)}(${getWeekdayCN(d.year, d.month, d.day)})`)];
    const lines: string[][] = [header];
    for (let r = 0; r < rows.length; r++) {
      const line: string[] = [];
      for (let c = 0; c < columns.length; c++) {
        line.push(rows[r]?.[columns[c].key] || '');
      }
      for (let d = 0; d < dates.length; d++) {
        const col = columns.length + d;
        line.push(dayStatus[dayStatusKeyForCell(r, col)] === 'done' ? COMPLETE_MARK : '');
      }
      lines.push(line);
    }
    const csv = lines.map((l) => l.map((cell) => `"${(cell || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tableName}_${startDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ====== 导入 CSV ======
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = (ev.target?.result as string) || '';
      const parsed = parseCSV(text.replace(/^\ufeff/, ''));
      if (parsed.length < 2) return;
      const header = parsed[0];
      const newCols: FixedColumn[] = [];
      const newRows: RowData[] = [];
      const newDayData: Record<CellKey, string> = {};
      const fixedLabels = DEFAULT_FIXED_COLUMNS.map((c) => c.label);
      header.forEach((label, idx) => {
        if (fixedLabels.includes(label)) {
          const src = DEFAULT_FIXED_COLUMNS.find((c) => c.label === label)!;
          newCols.push({ key: src.key, label: src.label, width: src.width });
        }
      });
      // 日期列
      const dateColCount = header.length - newCols.length;
      for (let r = 1; r < parsed.length; r++) {
        const line = parsed[r];
        const row: RowData = {};
        let ci = 0;
        for (let c = 0; c < newCols.length && c < line.length; c++) {
          row[newCols[c].key] = line[c];
          ci = c;
        }
        newRows.push(row);
        // 日期数据
        for (let d = 0; d < dateColCount; d++) {
          const colIdx = newCols.length + d;
          const val = line[colIdx] || '';
          if (val) newDayData[`${r - 1}:${colIdx}`] = val;
        }
      }
      setColumns(newCols.length ? newCols : DEFAULT_FIXED_COLUMNS);
      setRows(newRows);
      setDayData(newDayData);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  function parseCSV(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cur);
        cur = '';
      } else if (ch === '\n') {
        row.push(cur);
        rows.push(row);
        row = [];
        cur = '';
      } else if (ch === '\r') {
        // skip
      } else {
        cur += ch;
      }
    }
    if (cur.length > 0 || row.length > 0) {
      row.push(cur);
      rows.push(row);
    }
    return rows;
  }

  // ====== 单元格渲染辅助 ======
  const getCellStyle = (row: number, col: number) => {
    const colorKey = `${row}:${col}`;
    let bg = dayColors[colorKey] ? toGraySurface(dayColors[colorKey]) : '';
    const isDate = col >= columns.length;
    if (isDate && !dayColors[colorKey]) {
      const st = dayStatus[dayStatusKeyForCell(row, col)] === 'done' ? 'done' : '';
      bg = st ? STATUS_COLORS[st] : '';
    }
    const colWidth = col < columns.length ? effectiveWidth(columns[col].key, columns[col].width) : 90;
    const isFrozen = col < FROZEN_COUNT && col < columns.length;
    const surface = bg || (row % 2 === 0 ? '#1e293b' : '#0f172a');
    return {
      backgroundColor: surface,
      color: textColorForSurface(surface),
      minWidth: colWidth,
      maxWidth: colWidth,
      width: colWidth,
      ...(isFrozen
        ? { position: 'sticky' as const, left: colOffsets[col], zIndex: 10, boxShadow: 'inset -1px 0 0 #475569' }
        : {}),
    };
  };

  const isInSelection = (row: number, col: number) => {
    if (!selection) return false;
    const { r1, r2, c1, c2 } = selection;
    return row >= r1 && row <= r2 && col >= c1 && col <= c2;
  };

  // ====== 店铺管理 ======
  const [shops, setShops] = useState<Shop[]>([]);
  const [shopsLoading, setShopsLoading] = useState(false);
  const [shopFilter, setShopFilter] = useState({ brand: '全部', platform: '全部', owner: '全部', shopName: '全部' });
  const [selectedShops, setSelectedShops] = useState<Set<string>>(new Set());
  const [showShopList, setShowShopList] = useState(false);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const [shopsSavedTip, setShopsSavedTip] = useState(false);
  const [shopSaving, setShopSaving] = useState(false);
  const [deletedTip, setDeletedTip] = useState('');
  const [shopError, setShopError] = useState('');
  const [profiles, setProfiles] = useState<ProfileOption[]>([]);
  const [basicBrands, setBasicBrands] = useState<BasicDataOption[]>([]);
  const [basicPlatforms, setBasicPlatforms] = useState<BasicDataOption[]>([]);
  const [basicShopNames, setBasicShopNames] = useState<BasicDataOption[]>([]);
  const [basicProductTags, setBasicProductTags] = useState<BasicDataOption[]>([]);

  const loadProfiles = useCallback(async () => {
    try {
      const token = session?.access_token || '';
      const res = await fetch('/api/profiles', {
        headers: { 'x-session': token },
      });
      const json = await res.json();
      if (json.success && json.data) {
        setProfiles(json.data);
      }
    } catch (e) {
      console.error('加载人员列表失败', e);
    }
  }, [session?.access_token]);

  const loadBasicData = useCallback(async () => {
    try {
      const token = session?.access_token || '';
      const headers = { 'x-session': token };
      const [workDataRes, shopNamesRes, productTagsRes] = await Promise.all([
        fetch('/api/work-data', { headers }),
        fetch('/api/shop-names', { headers }),
        fetch('/api/product-tags', { headers, cache: 'no-store' }),
      ]);
      const [workData, shopNames, productTags] = await Promise.all([workDataRes.json(), shopNamesRes.json(), productTagsRes.json()]);
      if (workDataRes.ok) {
        setBasicBrands(workData.brands || []);
        setBasicPlatforms(workData.platforms || []);
      }
      if (shopNamesRes.ok && shopNames.success) setBasicShopNames(shopNames.data || []);
      if (productTagsRes.ok && productTags.success) setBasicProductTags(productTags.data || []);
    } catch (error) {
      console.error('加载店铺基础资料失败', error);
    }
  }, [session?.access_token]);

  const loadShops = useCallback(async () => {
    setShopsLoading(true);
    try {
      const token = session?.access_token || '';
      
      const params = new URLSearchParams();
      if (shopFilter.brand !== '全部') params.set('brand', shopFilter.brand);
      if (shopFilter.platform !== '全部') params.set('platform', shopFilter.platform);
      if (shopFilter.owner !== '全部') params.set('owner', shopFilter.owner);
      if (shopFilter.shopName !== '全部') params.set('shopName', shopFilter.shopName);
      
      const res = await fetch(`/api/shops?${params.toString()}`, {
        headers: { 'x-session': token },
      });
      const json = await res.json() as ApiResult;
      if (json.success) {
        setShops(json.data || []);
        setShopError('');
      } else {
        setShopError(json.error || '店铺列表加载失败');
      }
    } catch (e) {
      console.error('加载店铺失败:', e);
      setShopError(e instanceof Error ? e.message : '店铺列表加载失败');
    } finally {
      setShopsLoading(false);
    }
  }, [shopFilter, session?.access_token]);

  useEffect(() => { loadShops(); }, [loadShops]);
  useEffect(() => {
    loadProfiles();
    loadBasicData();
  }, [loadProfiles, loadBasicData]);

  // 页面加载后恢复上次选中的店铺（刷新后勾选不丢失）
  useEffect(() => {
    if (shops.length === 0 || currentShopId) return;
    const savedId = localStorage.getItem('wctCurrentShopId');
    const shop = shops.find((s) => s.id === savedId) || shops[0];
    if (shop) {
      setCurrentShopId(shop.id);
      setCurrentShop(shop);
      setTableName(shop.shop_name);
      setTableOwner(shop.owner || '');
    }
    // 依赖 currentShopId 防止重复恢复
  }, [shops, currentShopId]);

  // 按品牌分组
  const shopsByBrand = useMemo(() => {
    const groups: Record<string, Shop[]> = {};
    shops.forEach((shop) => {
      if (!groups[shop.brand]) groups[shop.brand] = [];
      groups[shop.brand].push(shop);
    });
    return groups;
  }, [shops]);

  const allBrands = useMemo(() => ['全部', ...new Set(shops.map((s) => s.brand))], [shops]);
  const allPlatforms = useMemo(() => ['全部', ...new Set(shops.map((s) => s.platform))], [shops]);
  const allOwners = useMemo(() => ['全部', ...new Set(shops.map((s) => s.owner).filter(Boolean))], [shops]);
  const allShopNames = useMemo(() => ['全部', ...new Set(shops.map((s) => s.shop_name).filter(Boolean))], [shops]);

  const toggleSelectShop = (id: string) => {
    setSelectedShops((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // 切换当前编辑的店铺表格
  const switchToShop = (shop: Shop) => {
    setCurrentShopId(shop.id);
    setCurrentShop(shop);
    setTableName(shop.shop_name);
    setTableOwner(shop.owner || '');
    localStorage.setItem('wctCurrentShopId', shop.id);
  };

  const toggleSelectAll = () => {
    if (selectedShops.size === shops.length) {
      setSelectedShops(new Set());
    } else {
      setSelectedShops(new Set(shops.map((s) => s.id)));
    }
  };

  const handleDeleteShops = async () => {
    if (selectedShops.size === 0) return;
    if (!confirm(`确定删除选中的 ${selectedShops.size} 个店铺？`)) return;
    try {
      const token = session?.access_token || '';
      const ids = Array.from(selectedShops);
      // 用 query 传 ids，避免网关剥离 DELETE body
      const res = await fetch('/api/shops?ids=' + encodeURIComponent(ids.join(',')), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'x-session': token },
        body: JSON.stringify({ ids }),
      });
      const text = await res.text();
      let json: ApiResult = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = { success: res.ok, error: `响应解析失败 (HTTP ${res.status})：${text.slice(0, 200)}` };
      }
      if (json.success) {
        if (currentShopId && selectedShops.has(currentShopId)) {
          setCurrentShopId(null);
          setCurrentShop(null);
          localStorage.removeItem('wctCurrentShopId');
        }
        setSelectedShops(new Set());
        loadShops();
        setDeletedTip('删除成功');
        setTimeout(() => setDeletedTip(''), 2000);
      } else {
        alert('删除失败：' + (json.error || '未知错误'));
      }
    } catch (e) {
      alert('删除失败：' + (e instanceof Error ? e.message : String(e)));
    }
  };

  const handleDeleteOneShop = async (shopId: string) => {
    if (!confirm('确定要删除这个店铺吗？关联的工作内容表格也会被删除。')) return;
    const token = session?.access_token || '';
    try {
      const res = await fetch('/api/shops?ids=' + encodeURIComponent(shopId), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'x-session': token },
      });
      const text = await res.text();
      let json: ApiResult = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = { success: res.ok, error: `响应解析失败 (HTTP ${res.status})：${text.slice(0, 200)}` };
      }
      if (json.success) {
        setShops((prev) => prev.filter((s) => s.id !== shopId));
        const newSelected = new Set(selectedShops);
        newSelected.delete(shopId);
        setSelectedShops(newSelected);
        if (currentShopId === shopId) {
          setCurrentShopId(null);
          setCurrentShop(null);
          localStorage.removeItem('wctCurrentShopId');
        }
        setDeletedTip('删除成功');
        setTimeout(() => setDeletedTip(''), 2000);
        loadShops();
      } else {
        alert('删除失败：' + (json.error || '未知错误'));
      }
    } catch (e) {
      alert('删除失败：' + (e instanceof Error ? e.message : String(e)));
    }
  };

  const handleSaveShop = async (shop: Shop) => {
    if (shopSaving) return;

    try {
      const brand = String(shop.brand || '').trim();
      const platform = String(shop.platform || '').trim();
      const shopName = String(shop.shop_name || '').trim();
      const owner = String(shop.owner || '').trim();
      if (!brand || !platform || !shopName || !owner) {
        setShopError('品牌、平台、店铺名称和执行人均为必填项');
        return;
      }
      if (!session?.access_token) {
        setShopError('登录已失效，请重新登录后再新增店铺');
        return;
      }

      setShopSaving(true);
      setShopError('');
      const token = session?.access_token || '';
      const payload = {
        ...shop,
        id: shop.id || undefined,
        brand,
        platform,
        shop_name: shopName,
        owner,
        product_tags: Array.from(new Set(shop.product_tags || [])),
      };
      const res = await fetch('/api/shops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session': token },
        body: JSON.stringify({ shops: [payload] }),
      });
      const responseText = await res.text();
      let json: ApiResult | null = null;
      try {
        json = responseText ? JSON.parse(responseText) as ApiResult : null;
      } catch {
        json = null;
      }
      if (res.ok && json?.success) {
        const savedShop = json.data?.[0];
        if (!savedShop) {
          alert('店铺已提交，但服务器没有返回店铺资料，请点击“同步列表”');
          return;
        }
        setEditingShop(null);
        setCurrentShopId(savedShop.id);
        setCurrentShop(savedShop);
        setTableName(savedShop.shop_name);
        setTableOwner(savedShop.owner || '');
        localStorage.setItem('wctCurrentShopId', savedShop.id);
        await loadShops();
      } else {
        const message = json?.error
          || (responseText && !responseText.trimStart().startsWith('<') ? responseText.slice(0, 200) : '')
          || `保存店铺失败（HTTP ${res.status}）`;
        setShopError(message);
      }
    } catch (e) {
      setShopError('保存店铺失败：' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setShopSaving(false);
    }
  };

  const handleSaveShops = async () => {
    await loadShops();
    setShopsSavedTip(true);
    setTimeout(() => setShopsSavedTip(false), 2000);
  };

  const brandColors: Record<string, string> = {
    '汇奇花初': 'bg-slate-800 border-slate-600',
    '幻途星': 'bg-slate-700 border-slate-500',
    'BICYCLE': 'bg-slate-800 border-slate-600',
    'COPAG': 'bg-slate-700 border-slate-500',
    'BEE': 'bg-slate-800 border-slate-600',
  };

  const getBrandColor = (brand: string) => brandColors[brand] || 'bg-slate-800 border-slate-600';

  return (
    <div className="ops-page daily-patrol-workspace flex h-full flex-col gap-4">
      {/* 店铺管理 */}
      <section className="ops-section daily-shop-panel p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="ops-kicker">店铺执行中心</div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white"><Store className="h-5 w-5 text-blue-400" />店铺工作表</h2>
            <p className="mt-1 text-xs text-slate-400">选择店铺后，自动加载该店铺的独立表格和执行人</p>
          </div>
          <div className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs text-slate-300">共 {shops.length} 个店铺</div>
        </div>

        {/* 筛选栏 */}
        <div className="ops-filter-panel mb-3 flex flex-wrap items-center gap-2 p-3">
          <span className="mr-1 text-xs font-medium uppercase tracking-wide text-slate-500">筛选</span>
          <select
            value={shopFilter.shopName}
            onChange={(e) => setShopFilter({ ...shopFilter, shopName: e.target.value })}
            className="h-9 px-3 rounded-md border border-slate-700 bg-slate-800 text-slate-200 text-sm"
          >
            {allShopNames.map((s) => (
              <option key={s} value={s}>{s === '全部' ? '所有店铺' : s}</option>
            ))}
          </select>
          <select
            value={shopFilter.brand}
            onChange={(e) => setShopFilter({ ...shopFilter, brand: e.target.value })}
            className="h-9 px-3 rounded-md border border-slate-700 bg-slate-800 text-slate-200 text-sm"
          >
            {allBrands.map((b) => (
              <option key={b} value={b}>{b === '全部' ? '全部品牌' : b}</option>
            ))}
          </select>
          <select
            value={shopFilter.platform}
            onChange={(e) => setShopFilter({ ...shopFilter, platform: e.target.value })}
            className="h-9 px-3 rounded-md border border-slate-700 bg-slate-800 text-slate-200 text-sm"
          >
            {allPlatforms.map((p) => (
              <option key={p} value={p}>{p === '全部' ? '全部平台' : p}</option>
            ))}
          </select>
          <select
            value={shopFilter.owner}
            onChange={(e) => setShopFilter({ ...shopFilter, owner: e.target.value })}
            className="h-9 px-3 rounded-md border border-slate-700 bg-slate-800 text-slate-200 text-sm min-w-[120px]"
          >
            {allOwners.map((o) => (
              <option key={o} value={o}>{o === '全部' ? '全部执行人' : o}</option>
            ))}
          </select>
        </div>

        {/* 操作按钮 */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setShopError('');
              setEditingShop({ id: '', brand: '', platform: '', shop_name: '', owner: '', product_tags: [] });
            }}
            className="bg-blue-600 text-white hover:bg-blue-500"
          >
            <Plus className="h-4 w-4 mr-1" /> 新增店铺
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowShopList(!showShopList)}
          >
            {showShopList ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}
            {showShopList ? '隐藏店铺列表' : '显示店铺列表'}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={handleDeleteShops}
            disabled={selectedShops.size === 0}
          >
            <Trash2 className="h-4 w-4 mr-1" /> 删除选中 ({selectedShops.size})
          </Button>
          <Button size="sm" variant="outline" onClick={handleSaveShops} disabled={shopsLoading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${shopsLoading ? 'animate-spin' : ''}`} /> 同步列表
          </Button>
          {shopsSavedTip && <span className="text-xs text-green-400 ml-1">已保存</span>}
          {deletedTip && <span className="text-xs ml-3 text-green-400">{deletedTip}</span>}
        </div>
        {shopError && (
          <div className="mb-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{shopError}</div>
        )}

        {/* 店铺列表 */}
        {showShopList && (
          <div className="w-full xl:w-3/4 xl:max-w-[1280px]">
            <div className="flex items-center gap-2 mb-2 text-sm">
              <span className="text-slate-300">店铺列表：</span>
              <button onClick={toggleSelectAll} className="text-blue-400 hover:underline">
                {selectedShops.size === shops.length ? '取消全选' : '全选'}
              </button>
              <span className="text-slate-400">已选 {selectedShops.size}/{shops.length}</span>
            </div>

            <div className="grid max-h-[240px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3" style={{ color: '#ffffff' }}>
              {Object.entries(shopsByBrand).map(([brand, brandShops]) => (
                <div key={brand} className={`self-start rounded-lg border p-2 ${getBrandColor(brand)}`}>
                  <div className="mb-1.5 flex items-center gap-1">
                    <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white">{brand}</span>
                    <span className="text-[10px] text-white/50">{brandShops.length} 家</span>
                  </div>
                  <div className="space-y-1">
                    {brandShops.map((shop) => (
                      <div
                        key={shop.id}
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-xs transition-colors ${
                          currentShopId === shop.id ? 'border-blue-400 bg-blue-500/20 ring-1 ring-blue-400/40' : 'border-white/5 bg-slate-950/20 hover:bg-white/10'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedShops.has(shop.id)}
                          onChange={() => toggleSelectShop(shop.id)}
                          className="h-3.5 w-3.5 rounded"
                          style={{ borderColor: 'rgba(255,255,255,0.5)' }}
                        />
                        <button
                          onClick={() => switchToShop(shop)}
                          className="min-w-0 flex-1 text-left transition-colors"
                          title="点击切换到此店铺的工作表格"
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#fde047'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = '#fff'; }}
                        >
                          <span className="block truncate text-[11px] font-medium text-white">{shop.shop_name}</span>
                          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
                            <TaxonomyBadge type="platform" value={shop.platform} compact />
                            {(shop.product_tags || []).map(tag => (
                              <span key={tag} className="rounded-full border border-cyan-400/45 bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-medium text-cyan-200">{tag}</span>
                            ))}
                            <PersonBadgeList names={splitPersonNames(shop.owner)} compact emptyText="未设置执行人" />
                          </span>
                        </button>
                        <button
                          onClick={() => setEditingShop(shop)}
                          className="transition-colors"
                          style={{ color: 'rgba(255,255,255,0.6)' }}
                          title="编辑"
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
                        >
                          <Edit className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => handleDeleteOneShop(shop.id)}
                          className="transition-colors"
                          style={{ color: 'rgba(255,255,255,0.6)' }}
                          title="删除"
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#f87171'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 编辑店铺弹窗 */}
        {editingShop && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm" onClick={() => setEditingShop(null)}>
            <div className="w-[420px] rounded-2xl border border-slate-700 bg-[#0f172a] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-lg font-semibold mb-4 text-white">{editingShop.id ? '编辑店铺' : '新增店铺'}</h3>
              <div className="space-y-3">
                {shopError && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                    {shopError}
                  </div>
                )}
                <div>
                  <Label className="text-slate-200">品牌</Label>
                  <select
                    value={editingShop.brand}
                    onChange={(e) => setEditingShop({ ...editingShop, brand: e.target.value })}
                    className="h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 text-sm text-white outline-none focus:border-blue-400"
                  >
                    <option value="" disabled>请选择基础资料中的品牌</option>
                    {editingShop.brand && !basicBrands.some((item) => item.name === editingShop.brand) && <option value={editingShop.brand}>{editingShop.brand}</option>}
                    {basicBrands.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label className="text-slate-200">平台</Label>
                  <select
                    value={editingShop.platform}
                    onChange={(e) => setEditingShop({ ...editingShop, platform: e.target.value })}
                    className="h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 text-sm text-white outline-none focus:border-blue-400"
                  >
                    <option value="" disabled>请选择基础资料中的平台</option>
                    {editingShop.platform && !basicPlatforms.some((item) => item.name === editingShop.platform) && <option value={editingShop.platform}>{editingShop.platform}</option>}
                    {basicPlatforms.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label className="text-slate-200">店铺名称</Label>
                  <select
                    value={editingShop.shop_name}
                    onChange={(e) => setEditingShop({ ...editingShop, shop_name: e.target.value })}
                    className="h-10 w-full rounded-md border border-slate-600 bg-slate-800 px-3 text-sm text-white outline-none focus:border-blue-400"
                  >
                    <option value="" disabled>请选择基础资料中的店铺名称</option>
                    {editingShop.shop_name && !basicShopNames.some((item) => item.name === editingShop.shop_name) && <option value={editingShop.shop_name}>{editingShop.shop_name}</option>}
                    {basicShopNames.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                  </select>
                  {basicShopNames.length === 0 && <p className="mt-1 text-xs text-amber-300">请先到“基础资料 → 店铺”添加店铺名称</p>}
                </div>
                <div>
                  <Label className="text-slate-200">产品标签（可多选）</Label>
                  <div className="mt-1.5 flex max-h-28 flex-wrap gap-2 overflow-y-auto rounded-lg border border-slate-600 bg-slate-800 p-2">
                    {basicProductTags.map(item => {
                      const selected = (editingShop.product_tags || []).includes(item.name);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setEditingShop({
                            ...editingShop,
                            product_tags: selected
                              ? (editingShop.product_tags || []).filter(tag => tag !== item.name)
                              : [...(editingShop.product_tags || []), item.name],
                          })}
                          className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${selected ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100' : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-cyan-500/60'}`}
                        >
                          {selected && <Check className="mr-1 inline h-3 w-3" />}{item.name}
                        </button>
                      );
                    })}
                    {basicProductTags.length === 0 && <span className="text-xs text-amber-300">请先到“基础资料 → 产品”添加产品标签</span>}
                  </div>
                </div>
                <div>
                  <Label className="text-slate-200">执行人</Label>
                  <Select
                    value={editingShop.owner || ''}
                    onValueChange={(v) => setEditingShop({ ...editingShop, owner: v })}
                  >
                    <SelectTrigger className="w-full bg-slate-800 border-slate-600 text-white">
                      <SelectValue placeholder="请选择执行人" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-800 border-slate-600 text-white max-h-72">
                      {profiles.length === 0 ? (
                        <SelectItem value="" disabled>暂无人员</SelectItem>
                      ) : (
                        profiles.map((p) => {
                          const label = p.display_name || p.username;
                          return label ? <SelectItem key={p.id} value={label}>{label}</SelectItem> : null;
                        })
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <Button variant="outline" className="bg-slate-800 border-slate-600 text-white hover:bg-slate-700" onClick={() => setEditingShop(null)}>取消</Button>
                <Button
                  type="button"
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                  onClick={() => handleSaveShop(editingShop)}
                  disabled={shopSaving}
                >
                  {shopSaving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                  {shopSaving ? '保存中' : '保存'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 工作内容表格 */}
      <div className="flex min-h-0 flex-1 flex-col">
        {/* 顶部工具栏 */}
      <div className="daily-sheet-toolbar mb-3 space-y-3 rounded-xl border border-slate-700/80 bg-slate-900/80 p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
        {/* 保存按钮（前面） */}
        <Button size="sm" className="h-9" onClick={handleSave} disabled={saving || syncBusy}>
          {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
          保存
        </Button>
        <Button size="sm" variant="outline" className="h-9" disabled={!currentShopId || loading || saving || syncBusy} onClick={openShopContentSync}>
          <RefreshCw className="h-4 w-4 mr-1" /> 同步到店铺
        </Button>
        {savedTip && (
          <span className="flex items-center text-green-600 text-sm">
            <CheckCircle2 className="h-4 w-4 mr-1" /> 已保存
          </span>
        )}

        {/* 当前店铺标识 */}
        {currentShop ? (
          <div className="flex h-9 items-center gap-2 rounded-md border border-blue-500/50 bg-blue-500/15 px-3 text-sm text-blue-200">
            <Store className="h-4 w-4" />
            <span className="text-slate-400">当前工作表</span>
            <strong className="font-semibold text-white">{currentShop.shop_name}</strong>
          </div>
        ) : (
          <div className="flex h-9 items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 text-sm text-amber-300">
            <Store className="h-4 w-4" />请先从上方选择店铺
          </div>
        )}
        {/* 负责人显示 */}
        <div
          className="flex items-center gap-1.5 border rounded-md bg-slate-800 border-slate-700 px-2 h-9 min-w-[150px] cursor-text"
          title="执行人由所选店铺自动同步"
        >
          <User className="h-4 w-4 shrink-0 text-slate-400" />
          <PersonBadgeList names={splitPersonNames(tableOwner)} compact emptyText="执行人" className="max-w-[260px]" />
        </div>
        <div className="flex items-center gap-1 border rounded-md bg-slate-800 border-slate-700 px-2 h-9">
          <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-7 border-none shadow-none focus-visible:ring-0 px-1 text-sm bg-transparent text-slate-200 [color-scheme:dark]"
            title="选择起始日期，表格将从该日期开始显示30天"
          />
        </div>

        </div>
        <div className="daily-tool-groups border-t border-slate-700/70 pt-3">
          <div className="daily-tool-group daily-tool-group-edit">
            <span className="daily-tool-label">编辑</span>
            <Button
              variant="outline"
              size="sm"
              className={`h-9 border-cyan-500/40 text-cyan-100 hover:bg-cyan-500/20 ${inputMode ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-950/30 hover:bg-cyan-400' : 'bg-cyan-500/10'}`}
              onClick={() => {
                setSelectMode(false);
                setInputMode(true);
              }}
              title="切换到输入文字模式：点击单元格直接编辑。再次点击其它功能可退出。"
            >
              <TextCursorInput className="h-4 w-4 mr-1" /> 输入文字
            </Button>
            <Button variant="outline" size="sm" className="h-9" onClick={() => { setInputMode(false); setSelectMode(true); }}>
              <Check className="h-4 w-4 mr-1" /> 选中内容
            </Button>
          </div>

          <div className="daily-tool-group daily-tool-group-cell">
            <span className="daily-tool-label">单元格</span>
            <Button variant="outline" size="sm" className="h-9 border-violet-500/40 bg-violet-500/10 text-violet-100 hover:bg-violet-500/20" onClick={() => { setInputMode(false); setSelectMode(true); handleMerge(); }} disabled={!!selection && !isSelectionMergeable()}>
              <Merge className="h-4 w-4 mr-1 text-violet-300" /> 合并
            </Button>
            <Button variant="outline" size="sm" className="h-9 border-amber-500/40 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20" onClick={() => { setInputMode(false); setSelectMode(true); handleUnmerge(); }} disabled={false} title="取消选中所覆盖的合并项">
              <Unmerge className="h-4 w-4 mr-1 text-amber-300" /> 取消合并
            </Button>
          </div>

          <div className="daily-tool-group daily-tool-group-row">
            <span className="daily-tool-label">行</span>
            <Button variant="outline" size="sm" className="h-9 border-emerald-500/40 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20" onClick={() => { setInputMode(false); setSelectMode(true); handleInsertRow('above'); }} title="在选中行上方插入新行（需先拖选一行）">
              <ArrowUp className="h-4 w-4 mr-1 text-emerald-300" /> 插入行
            </Button>
            <Button variant="outline" size="sm" className="h-9 border-emerald-500/40 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20" onClick={() => { setInputMode(false); setSelectMode(true); handleInsertRow('below'); }} title="在选中行下方追加新行（需先拖选一行）">
              <ArrowDown className="h-4 w-4 mr-1 text-emerald-300" /> 追加行
            </Button>
          </div>

          <div className="daily-tool-group daily-tool-group-column">
            <span className="daily-tool-label">列</span>
            <Button variant="outline" size="sm" className="h-9 border-blue-500/40 bg-blue-500/10 text-blue-100 hover:bg-blue-500/20" onClick={() => { setInputMode(false); setSelectMode(true); handleInsertColumn('left'); }} title="在选中列左侧插入新列（需先选中一列）">
              <ArrowLeft className="h-4 w-4 mr-1 text-blue-300" /> 插入列
            </Button>
            <Button variant="outline" size="sm" className="h-9 border-blue-500/40 bg-blue-500/10 text-blue-100 hover:bg-blue-500/20" onClick={() => { setInputMode(false); setSelectMode(true); handleInsertColumnBeforeOwner(); }} title="在负责人列左侧插入一列">
              <PersonStanding className="h-4 w-4 mr-1 text-blue-300" /> 负责人前插列
            </Button>
            <Button variant="outline" size="sm" className="h-9 border-blue-500/40 bg-blue-500/10 text-blue-100 hover:bg-blue-500/20" onClick={() => { setInputMode(false); setSelectMode(true); handleInsertColumn('right'); }} title="在选中列右侧追加新列（未选中时追加到最右）">
              <ArrowRight className="h-4 w-4 mr-1 text-blue-300" /> 追加列
            </Button>
          </div>

          <div className="daily-tool-group daily-tool-group-color">
            <span className="daily-tool-label">底色</span>
            <div className="flex h-9 items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2">
              <Palette className="h-4 w-4 text-rose-300" />
              <div className="flex max-w-[300px] flex-wrap gap-1">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    className={`h-4 w-4 rounded-sm border border-white/25 transition-transform hover:scale-125 ${activeColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => { setInputMode(false); setSelectMode(true); handleColor(c); }}
                    title={c}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="daily-tool-group daily-tool-group-file">
            <span className="daily-tool-label">文件</span>
            <Button variant="outline" size="sm" className="h-9 border-slate-500/40 bg-slate-500/10 text-slate-100 hover:bg-slate-500/20" onClick={handleExport}>
              <Download className="h-4 w-4 mr-1 text-slate-300" /> 导出
            </Button>
            <label className="cursor-pointer">
              <Button variant="outline" size="sm" className="h-9 border-slate-500/40 bg-slate-500/10 text-slate-100 hover:bg-slate-500/20" onClick={() => {}}>
                <Upload className="h-4 w-4 mr-1 text-slate-300" /> 导入
              </Button>
              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleImport} />
            </label>
          </div>
        </div>
      </div>

      {/* 表格主体 */}
      <div className="daily-sheet-grid relative flex-1 overflow-auto rounded-xl border border-slate-700 bg-slate-900 shadow-xl shadow-slate-950/20">
        {loading ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin mr-2" /> 加载中...
          </div>
        ) : (
          <table className="border-collapse text-slate-200" style={{ tableLayout: 'fixed' }}>
            <thead>
              <tr className="bg-slate-800 text-white">
                {columns.map((c, ci) => (
                  <th
                    key={`h-${c.key}`}
                    className="border-r border-slate-600 px-3 py-3 text-left text-xs font-semibold whitespace-nowrap"
                    style={{
                      minWidth: effectiveWidth(c.key, c.width),
                      width: effectiveWidth(c.key, c.width),
                      ...(ci < FROZEN_COUNT ? { position: 'sticky' as const, left: colOffsets[ci], zIndex: 30, backgroundColor: '#0f172a', color: '#ffffff' } : {}),
                    }}
                  >
                    <input
                      value={c.label}
                      onChange={(event) => {
                        const label = event.target.value;
                        setColumns((current) => current.map((column, index) => index === ci ? { ...column, label } : column));
                      }}
                      onClick={(event) => event.stopPropagation()}
                      className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold text-white outline-none transition hover:border-white/20 hover:bg-white/5 focus:border-blue-400/70 focus:bg-slate-900/60"
                      aria-label={`编辑表头：${c.label || '未命名'}`}
                      title="点击即可修改表头，修改后请点保存"
                    />
                  </th>
                ))}
                {dates.map((d, di) => {
                  const dayStr = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
                  const weekday = getWeekdayCN(d.year, d.month, d.day);
                  return (
                    <th key={`h-${dayStr}`} className="border-r border-slate-600 bg-slate-800 px-1 py-3 text-xs font-medium whitespace-nowrap" style={{ minWidth: 88, width: 88 }}>
                      <div className="font-semibold">{dateShort(d.year, d.month, d.day)}</div>
                      <div className="text-[10px] font-normal opacity-80">{weekday}</div>
                      <button
                        type="button"
                        className="mt-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                        onClick={async (event) => {
                          event.stopPropagation();
                          await writeClipboardText(COMPLETE_MARK);
                        }}
                        title="点击复制完成符号"
                      >
                        {COMPLETE_MARK} 复制
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => {
                const rowCells = [];
                for (let ci = 0; ci < totalCols; ci++) {
                  const merge = findMergeAt(ri, ci);
                  // 如果当前格是合并的非起始格，跳过
                  if (merge && (merge.row !== ri || merge.col !== ci)) {
                    continue;
                  }
                  const isDateCell = ci >= columns.length;
                  const cellValue = isDateCell
                    ? dayStatus[dayStatusKeyForCell(ri, ci)] === 'done' ? COMPLETE_MARK : ''
                    : row[columns[ci].key] || '';
                  const isEditing = editingCell?.row === ri && editingCell?.col === ci;
                  const isSelected = isInSelection(ri, ci);
                  const rowSpan = merge?.rowSpan || 1;
                  const colSpan = merge?.colSpan || 1;
                  // 合并后可视列跨度
                  rowCells.push(
                    <td
                      key={`${ri}-${ci}`}
                      rowSpan={rowSpan}
                      colSpan={colSpan}
                      tabIndex={isDateCell ? 0 : undefined}
                      className={`relative border border-slate-700 text-xs align-top select-none cursor-cell ${isDateCell ? 'text-center' : ''} ${isSelected ? 'ring-2 ring-inset ring-slate-300' : ''} ${inputMode ? 'cursor-text' : ''}`}
                      style={getCellStyle(ri, ci)}
                      onClick={() => {
                        if (inputMode) {
                          beginEdit(ri, ci);
                          return;
                        }
                        if (selectMode || isDateCell) {
                          setSelectStart({ row: ri, col: ci });
                          setSelectEnd({ row: ri, col: ci });
                        }
                        setEditingCell(null);
                      }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (inputMode || (!selectMode && !isDateCell)) return;
                        e.currentTarget.focus();
                        isMouseDownRef.current = true;
                        setSelectStart({ row: ri, col: ci });
                        setSelectEnd({ row: ri, col: ci });
                        setEditingCell(null);
                      }}
                      onMouseEnter={() => {
                        if ((selectMode || isDateCell) && isMouseDownRef.current) {
                          setSelectEnd({ row: ri, col: ci });
                        }
                      }}
                      onDoubleClick={() => {
                        beginEdit(ri, ci);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        // 右键选中该单元格为起点/终点
                        if (!selectMode) {
                          setSelectStart({ row: ri, col: ci });
                          setSelectEnd({ row: ri, col: ci });
                        }
                        setCtxMenu({ x: e.clientX, y: e.clientY, row: ri, col: ci });
                      }}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={editValue}
                          onChange={(e) => {
                            const nextValue = e.target.value;
                            if (!isDateCell || nextValue.trim() === '' || nextValue.trim() === COMPLETE_MARK) {
                              setEditValue(nextValue);
                            }
                          }}
                          onBlur={commitEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              commitEdit();
                            }
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                          className="h-full min-h-[30px] w-full resize-none rounded-sm border border-blue-500/70 bg-[#fffdf7] px-2 py-1 text-xs font-medium leading-tight text-slate-950 caret-red-700 shadow-inner outline-none selection:bg-blue-600 selection:text-white focus:ring-2 focus:ring-blue-500/30"
                          rows={Math.max(1, (editValue.split('\n').length))}
                        />
                      ) : (
                        <div className={`min-h-10 px-2.5 py-2 whitespace-pre-wrap break-words leading-5 ${isDateCell && cellValue === COMPLETE_MARK ? 'text-xl font-black text-emerald-300' : ''}`}>
                          {cellValue || '\u00a0'}
                        </div>
                      )}
                    </td>
                  );
                }
                // 行末尾删除按钮
                rowCells.push(
                  <td key={`${ri}-delete`} className="sticky right-0 z-20 border border-slate-700 bg-slate-800 px-1 py-1 text-center align-middle transition-colors group-hover:bg-slate-700" style={{ minWidth: 44, width: 44 }}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectStart({ row: ri, col: 0 });
                        setSelectEnd({ row: ri, col: totalCols - 1 });
                        handleDeleteRow();
                      }}
                      className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all opacity-60 hover:opacity-100"
                      title="删除此行"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                );
                return <tr key={ri} className={`${ri % 2 === 0 ? 'bg-slate-800' : 'bg-slate-900'} group transition-colors`}>{rowCells}</tr>;
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-700 bg-slate-800 text-white">
                {columns.map((c, ci) => (
                  <td key={`col-del-${c.key}`} className="border-r border-slate-600 px-1 py-2 text-center" style={{ minWidth: effectiveWidth(c.key, c.width), width: effectiveWidth(c.key, c.width) }}>
                    <button
                      onClick={() => {
                        setSelectStart({ row: 0, col: ci });
                        setSelectEnd({ row: 0, col: ci });
                        handleDeleteColumn();
                      }}
                      className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-white/20 text-white/80 hover:text-white transition-all mx-auto opacity-70 hover:opacity-100"
                      title={`删除「${c.label}」列`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                ))}
                {dates.map((d, di) => (
                  <td key={`col-del-date-${di}`} className="border-r border-slate-600 bg-slate-800 px-1 py-2" style={{ minWidth: 88, width: 88 }} />
                ))}
                <td className="border-r border-slate-600 bg-slate-800 px-1 py-2" style={{ minWidth: 44, width: 44 }} />
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* 右键菜单 */}
      {ctxMenu && (
        <>
          <div
            className="fixed inset-0 z-[9999]"
            onMouseDown={() => setCtxMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxMenu(null);
            }}
          />
          <div
            className="fixed z-[10000] w-40 rounded-md border border-border bg-white shadow-lg py-1 text-xs"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
          >
            <button
              onClick={() => handleCtxAction('copy')}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2"
            >
              <Copy className="h-3.5 w-3.5" /> 复制 (Ctrl+C)
            </button>
            <button
              onClick={() => handleCtxAction('cut')}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2"
            >
              <Scissors className="h-3.5 w-3.5" /> 剪切
            </button>
            <button
              onClick={() => handleCtxAction('paste')}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2"
            >
              <ClipboardPaste className="h-3.5 w-3.5" /> 粘贴 (Ctrl+V)
            </button>
          </div>
        </>
      )}

      {/* 底部提示 */}
      <Dialog open={!!syncSnapshot} onOpenChange={(open) => { if (!open && !syncInFlight.current) setSyncSnapshot(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto" showCloseButton={!syncBusy}>
          <DialogHeader>
            <DialogTitle>同步选中内容到店铺</DialogTitle>
            <DialogDescription>只覆盖同月工作表中对应行列的选中内容。其他内容、每日完成记录、店铺执行人、颜色和合并结构不变。结构不对应的店铺会跳过，不会自动创建或替换整表。当前店铺的修改仍需点击保存。</DialogDescription>
          </DialogHeader>
          {syncSnapshot && <div className="text-sm text-slate-300">来源：{currentShop?.shop_name} · {startDate.slice(0, 7)} · 第 {syncSnapshot.selection.r1 + 1}–{syncSnapshot.selection.r2 + 1} 行 · {syncSnapshot.fixedColumns.slice(syncSnapshot.selection.c1, syncSnapshot.selection.c2 + 1).map(column => column.label || column.key).join('、')}
            <div className="mt-2 max-h-28 overflow-auto rounded border border-slate-700 p-2 text-xs whitespace-pre-wrap">
              {syncSnapshot.rowsData.slice(syncSnapshot.selection.r1, syncSnapshot.selection.r2 + 1).map((row, index) => <div key={index}>{syncSnapshot.fixedColumns.slice(syncSnapshot.selection.c1, syncSnapshot.selection.c2 + 1).map(column => row[column.key] || '（空白，将清空对应内容）').join(' | ')}</div>)}
            </div>
          </div>}
          <Input aria-label="搜索同步店铺" placeholder="搜索店铺、品牌、平台或执行人" value={syncSearch} disabled={syncBusy} onChange={event => setSyncSearch(event.target.value)} />
          <div className="max-h-56 overflow-auto space-y-2 rounded border border-slate-700 p-3">
            {syncBusy && !syncShops.length ? <div>正在加载店铺…</div> : syncShops.filter(shop => [shop.shop_name, shop.brand, shop.platform, shop.owner, ...(shop.product_tags || [])].join(' ').toLowerCase().includes(syncSearch.trim().toLowerCase())).map(shop => <label key={shop.id} className="flex items-center gap-3 text-sm cursor-pointer">
              <input type="checkbox" checked={syncTargets.has(shop.id)} disabled={syncBusy} onChange={event => setSyncTargets(previous => { const next = new Set(previous); if (event.target.checked) next.add(shop.id); else next.delete(shop.id); return next; })} />
              <span>{shop.shop_name} · {shop.brand} · {shop.platform}{shop.product_tags?.length ? ` · ${shop.product_tags.join('、')}` : ''} · {shop.owner || '未分配执行人'}</span>
            </label>)}
            {!syncBusy && !syncShops.length && <div className="text-sm text-slate-400">没有其他可同步店铺</div>}
          </div>
          {!!syncResults.length && <div role="status" className="max-h-40 overflow-auto space-y-1 text-sm">{syncResults.map(result => <div key={result.shopId} className={result.success ? 'text-green-400' : 'text-amber-300'}>{result.shopName}：{result.success ? '同步成功' : result.error || '同步失败'}</div>)}</div>}
          <DialogFooter>
            <Button variant="outline" disabled={syncBusy} onClick={() => setSyncSnapshot(null)}>关闭</Button>
            <Button disabled={syncBusy || !syncTargets.size} onClick={syncSelectedShopContent}>{syncBusy ? '处理中…' : `确认同步（${syncTargets.size} 个店铺）`}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="mt-2 text-xs text-muted-foreground">
        提示：默认点击单元格不触发选中。需操作时，先点一个功能按钮【合并/取消合并/上色/插入行列】进入「选择模式」，再点击/拖选单元格产生选区；点【输入文字】进入「编辑模式」直接点击改写内容；双击任意单元格也可随时编辑。支持【Ctrl+C / Ctrl+V】复制粘贴选中区域，也可右键单元格选择复制/剪切/粘贴来移动内容。前 6 列（岗位/工作维度/陈述/工作内容概述/新增/负责人）横向滚动时保持冻结不动；日期列只接受“√”或空值，√ 表示已完成、空值表示未进行；每个日期抬头都可复制 √。每行末尾有删除行按钮，表格底部有删除列按钮。
      </div>
      </div>
    </div>
  );
}
