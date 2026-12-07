'use client';

import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, Copy, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { checkGrid, formatClipboardGrid, limits, parseClipboardGrid, pasteGrid, type Grid } from '@/lib/resource-library';
import { downloadFile, importGrid } from './files';

export type OpenTable = { id: string; name: string; grid: Grid; updated_at: string };
type Point = { row: number; column: number };
type Selection = { anchor: Point; focus: Point };
const pageSize = 32;

export function ImportPreview({ grid }: { grid: Grid }) {
  return <div className="space-y-2">
    <p className="text-sm text-muted-foreground">{grid.rows.length} 行数据 · {grid.columns.length} 列</p>
    <div className="max-h-56 overflow-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead><tr>{grid.columns.map((value, index) => <th className="border-b px-3 py-2 text-left" key={index}>{value}</th>)}</tr></thead>
        <tbody>{grid.rows.slice(0, 5).map((row, index) => <tr key={index}>{row.map((value, col) =>
          <td className="max-w-48 truncate border-b px-3 py-2" key={col}>{value}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </div>;
}

export function TableEditor({ table, edit, canExport, close, save, exportData }: {
  table: OpenTable;
  edit: boolean;
  canExport: boolean;
  close: () => void;
  save: (grid: Grid, version: string) => Promise<{ updated_at: string }>;
  exportData: (grid: Grid, format: 'xlsx' | 'csv') => Promise<Blob>;
}) {
  const [grid, setGrid] = useState(table.grid);
  const [version, setVersion] = useState(table.updated_at);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [column, setColumn] = useState(0);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<'none' | 'asc' | 'desc'>('none');
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState<Grid | null>(null);
  const [filteredExport, setFilteredExport] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [editing, setEditing] = useState<{ display: Point; sourceRow: number; value: string; initial: string } | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const finishedEdit = useRef(false);
  const hasChanges = dirty || Boolean(editing && editing.value !== editing.initial);

  useEffect(() => {
    if (!hasChanges && !busy) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const guardLink = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (link && !link.hasAttribute('download') && link.getAttribute('href') !== '#' &&
          (busy || !window.confirm('表格仍有未保存的修改。确定离开吗？'))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', guardLink, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', guardLink, true);
    };
  }, [hasChanges, busy]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    const field = filter.trim().toLocaleLowerCase();
    const rows = grid.rows.map((values, index) => ({ values, index })).filter(({ values }) =>
      (!term || values.some(value => value.toLocaleLowerCase().includes(term))) &&
      (!field || values[column]?.toLocaleLowerCase().includes(field)),
    );
    if (sort !== 'none') rows.sort((left, right) => (sort === 'asc' ? 1 : -1) *
      (left.values[column] ?? '').localeCompare(right.values[column] ?? '', 'zh-CN', { numeric: true }));
    return rows;
  }, [grid.rows, search, filter, column, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const hasFilter = Boolean(search.trim() || filter.trim());
  const canEdit = edit && !busy;
  const maxGridRows = Math.min(limits.rows, Math.floor(limits.cells / grid.columns.length));
  const displayCount = !hasFilter && canEdit ? Math.min(maxGridRows, pageCount * pageSize) : filtered.length;
  const first = currentPage * pageSize;
  const last = Math.min(displayCount, first + pageSize);
  const rows = Array.from({ length: Math.max(0, last - first) }, (_, index) => first + index);
  const range = selection ? {
    top: Math.min(selection.anchor.row, selection.focus.row),
    bottom: Math.max(selection.anchor.row, selection.focus.row),
    left: Math.min(selection.anchor.column, selection.focus.column),
    right: Math.max(selection.anchor.column, selection.focus.column),
  } : null;

  function change(next: Grid, validate = true) {
    if (validate) {
      try { checkGrid(next); } catch (problem) { setError((problem as Error).message); return false; }
    }
    setGrid(next);
    setDirty(true);
    setError('');
    setMessage('');
    return true;
  }

  function navigatePage(next: number) {
    setPage(next);
    setSelection(null);
  }

  function pick(point: Point, extend = false) {
    setSelection(current => ({ anchor: extend && current ? current.anchor : point, focus: point }));
  }

  function changeColumn(direction: 'delete' | 'left' | 'right') {
    const other = column + (direction === 'left' ? -1 : 1);
    function reorder(values: string[]) {
      const next = [...values];
      if (direction === 'delete') next.splice(column, 1);
      else [next[column], next[other]] = [next[other], next[column]];
      return next;
    }
    if (change({ columns: reorder(grid.columns), rows: grid.rows.map(reorder) })) {
      setColumn(direction === 'delete' ? Math.max(0, column - 1) : other);
      setSelection(null);
    }
  }

  function attemptClose() {
    if (!busy && (!hasChanges || window.confirm('还有未保存的修改。确定返回表格列表吗？'))) close();
  }

  async function performSave() {
    setBusy(true);
    setError('');
    try {
      const result = await save(checkGrid(grid), version);
      setVersion(result.updated_at);
      setDirty(false);
      setMessage('已保存');
    } catch (problem) { setError((problem as Error).message); }
    finally { setBusy(false); }
  }

  async function performExport(format: 'xlsx' | 'csv') {
    setBusy(true);
    setError('');
    try {
      const data = filteredExport ? { columns: grid.columns, rows: filtered.map(row => row.values) } : grid;
      downloadFile(await exportData(data, format), table.name + '.' + format);
    } catch (problem) { setError((problem as Error).message); }
    finally { setBusy(false); }
  }

  async function showPreview(file?: File) {
    if (!file) return;
    setBusy(true);
    setError('');
    try { setPreview(await importGrid(file)); }
    catch (problem) { setError((problem as Error).message); }
    finally { setBusy(false); }
  }

  function copySelection() {
    if (!range) return null;
    return formatClipboardGrid(Array.from({ length: range.bottom - range.top + 1 }, (_, r) =>
      Array.from({ length: range.right - range.left + 1 }, (_, c) =>
        filtered[range.top + r]?.values[range.left + c] ?? '',
      ),
    ));
  }

  function paste(event: ClipboardEvent<HTMLDivElement>) {
    if (!canEdit || !event.clipboardData.types.includes('text/plain')) return;
    const input = event.clipboardData.getData('text/plain');
    if (editing && !/[\t\r\n]/.test(input)) return;
    const selectedAt = editing?.display ?? { row: range?.top ?? first, column: range?.left ?? 0 };
    try {
      const cells = parseClipboardGrid(input || '""');
      const width = Math.max(...cells.map(row => row.length));
      if (!cells.length || (editing && cells.length === 1 && width === 1)) return;
      event.preventDefault();
      const order = hasFilter || sort !== 'none' ? filtered.map(item => item.index) : undefined;
      if (!change(pasteGrid(grid, cells, selectedAt.row, selectedAt.column, order), false)) return;
      if (editing) {
        finishedEdit.current = true;
        setEditing(null);
        sheet.current?.focus();
      }
      setSelection(order ? null : { anchor: selectedAt, focus: {
        row: selectedAt.row + cells.length - 1,
        column: selectedAt.column + width - 1,
      } });
    } catch (problem) {
      event.preventDefault();
      setError((problem as Error).message);
    }
  }

  function editCell(point: Point, value?: string) {
    if (!canEdit || point.row >= displayCount) return;
    const source = filtered[point.row];
    const initial = source?.values[point.column] ?? '';
    finishedEdit.current = false;
    setEditing({
      display: point, sourceRow: source?.index ?? point.row, initial, value: value ?? initial,
    });

  }

  function finishCell(value: string, keep: boolean) {
    if (!editing || finishedEdit.current) return;
    finishedEdit.current = true;
    setEditing(null);
    if (!keep || value === editing.initial) return;
    try {
      change(pasteGrid(grid, [[value]], editing.sourceRow, editing.display.column), false);
    } catch (problem) { setError((problem as Error).message); }
  }

  function handleSheetKey(event: KeyboardEvent<HTMLDivElement>) {
    if (editing || event.target !== sheet.current || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return;
    const current = selection?.focus ?? { row: first, column: 0 };
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (step && displayCount > 0) {
      event.preventDefault();
      const point = {
        row: Math.min(displayCount - 1, Math.max(0, current.row + step[0])),
        column: Math.min(grid.columns.length - 1, Math.max(0, current.column + step[1])),
      };
      pick(point, event.shiftKey);
      setPage(Math.floor(point.row / pageSize));
      requestAnimationFrame(() => sheet.current?.querySelector('#cell-' + point.row + '-' + point.column)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    } else if (canEdit && displayCount > 0 && (event.key === 'Enter' || event.key === 'F2' || event.key.length === 1) && !event.altKey) {
      event.preventDefault();
      pick(current);
      editCell(current, event.key.length === 1 ? event.key : undefined);
    }
  }

  return <section className="flex min-h-[calc(100dvh-7rem)] min-w-0 flex-col gap-3">
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={attemptClose} disabled={busy}><ArrowLeft /> 表格列表</Button>
      <h1 className="min-w-0 truncate text-lg font-semibold" title={table.name}>{table.name}</h1>
      <span className="text-sm text-muted-foreground" role="status">{busy ? '处理中…' : hasChanges ? '有未保存的修改' : message || '已加载保存的数据'}</span>
      <div className="flex-1" />
      {canExport && <>
        <label className="text-sm"><input type="checkbox" checked={filteredExport} onChange={event => setFilteredExport(event.target.checked)} /> 仅导出筛选结果</label>
        <Button variant="outline" disabled={busy} onClick={() => void performExport('xlsx')}><Download /> 导出 Excel</Button>
        <Button variant="outline" disabled={busy} onClick={() => void performExport('csv')}>导出 CSV</Button>
      </>}
      {edit && <Button disabled={busy || !hasChanges} onClick={() => void performSave()}>保存表格</Button>}
    </div>
    {error && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Input className="w-40" aria-label="搜索单元格" placeholder="搜索单元格" value={search} onChange={event => { setSearch(event.target.value); navigatePage(0); }} />
      <select className="max-w-44 rounded-md border bg-background p-2 text-sm" aria-label="选择列" value={column} onChange={event => { setColumn(Number(event.target.value)); navigatePage(0); }}>
        {grid.columns.map((label, index) => <option value={index} key={index}>{index + 1}. {label}</option>)}
      </select>
      <Input className="w-36" aria-label="筛选选中列" placeholder="筛选选中列" value={filter} onChange={event => { setFilter(event.target.value); navigatePage(0); }} />
      <select className="rounded-md border bg-background p-2 text-sm" aria-label="列排序" value={sort} onChange={event => { setSort(event.target.value as typeof sort); navigatePage(0); }}>
        <option value="none">原始顺序</option><option value="asc">升序</option><option value="desc">降序</option>
      </select>
      <Button variant="outline" disabled={!range} onClick={async () => {
        const value = copySelection();
        if (value === null) return;
        try { await navigator.clipboard.writeText(value); setMessage('已复制选中区域'); }
        catch { sheet.current?.focus(); setMessage('按 Ctrl+C 复制选中区域'); }
      }}><Copy /> 复制选区</Button>
      {edit && <>
        <Button variant="outline" disabled={!canEdit} onClick={() => {
          if (change({ ...grid, rows: [...grid.rows, grid.columns.map(() => '')] }) && !hasFilter && sort === 'none') {
            navigatePage(Math.floor(grid.rows.length / pageSize));
          }
        }}>加行</Button>
        <Button variant="outline" disabled={!canEdit} onClick={() => change({
          columns: [...grid.columns, '列 ' + (grid.columns.length + 1)], rows: grid.rows.map(row => [...row, '']),
        })}>加列</Button>
        <Button variant="outline" disabled={!canEdit || column === 0} onClick={() => changeColumn('left')}>列左移</Button>
        <Button variant="outline" disabled={!canEdit || column >= grid.columns.length - 1} onClick={() => changeColumn('right')}>列右移</Button>
        <Button variant="outline" disabled={!canEdit || grid.columns.length <= 1} onClick={() => changeColumn('delete')}>删选中列</Button>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm focus-within:ring-2"><Upload className="size-4" /> 导入并追加
          <input type="file" className="sr-only" disabled={!canEdit} accept=".xlsx,.csv" onChange={event => {
            void showPreview(event.target.files?.[0]); event.target.value = '';
          }} />
        </label>
      </>}
    </div>
    {preview && <section className="space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium">导入预览 · 第一行作为列名，追加时按列位置对应</p>
      <ImportPreview grid={preview} />
      <Button disabled={!canEdit} onClick={() => {
        try {
          const appended = pasteGrid(grid, preview.rows, grid.rows.length, 0);
          appended.columns = Array.from({ length: Math.max(appended.columns.length, preview.columns.length) },
            (_, index) => grid.columns[index] ?? preview.columns[index] ?? appended.columns[index]);
          appended.rows = appended.rows.map(row => appended.columns.map((_, index) => row[index] ?? ''));
          if (change(appended)) { setPreview(null); setSelection(null); }
        } catch (problem) { setError((problem as Error).message); }
      }}>追加到当前表</Button> <Button variant="outline" onClick={() => setPreview(null)}>取消导入</Button>
    </section>}
    <div ref={sheet} tabIndex={0} role="region" aria-label="表格工作区" onKeyDown={handleSheetKey} onPaste={paste}
      onCopy={event => {
        if (editing || event.target !== sheet.current) return;
        const value = copySelection();
        if (value === null) return;
        event.preventDefault();
        event.clipboardData.setData('text/plain', value);
        setMessage('已复制选中区域');
      }}
      className="relative min-h-[380px] w-full flex-1 overflow-auto rounded-xl border border-slate-700 bg-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 md:max-h-[calc(100dvh-18rem)]">
      <table role="grid" className="w-full table-fixed border-separate border-spacing-0 text-sm" style={{ minWidth: 56 + 128 * grid.columns.length }}>
        <colgroup><col className="w-14" />{grid.columns.map((_, index) => <col key={index} />)}</colgroup>
        <thead className="sticky top-0 z-10 bg-slate-800 text-slate-100"><tr>
          <th className="border-b border-r border-slate-700 p-2 text-xs font-medium">行</th>
          {grid.columns.map((label, index) => <th key={index} className="border-b border-r border-slate-700 p-1">
            <Input aria-label={'列名 ' + (index + 1)} className="h-8 w-full border-transparent bg-transparent" readOnly={!canEdit} value={label} maxLength={limits.cellLength}
              onChange={event => change({ ...grid, columns: grid.columns.map((value, col) => col === index ? event.target.value : value) }, false)} />
          </th>)}
        </tr></thead>
        <tbody>{rows.map(row => {
          const source = filtered[row];
          return <tr key={row} className="h-8">
            <th scope="row" className="border-b border-r border-slate-700 bg-slate-800 px-2 text-xs font-normal text-slate-300">
              {row + 1} {canEdit && source && <button type="button" className="hover:text-red-400" aria-label={'删除第 ' + (row + 1) + ' 行'}
                onClick={() => { if (change({ ...grid, rows: grid.rows.filter((_, index) => index !== source.index) })) setSelection(null); }}>×</button>}
            </th>
            {grid.columns.map((_, col) => {
              const value = source?.values[col] ?? '';
              const chosen = Boolean(range && row >= range.top && row <= range.bottom && col >= range.left && col <= range.right);
              const focused = selection?.focus.row === row && selection.focus.column === col;
              const activeEditor = editing?.display.row === row && editing.display.column === col;
              return <td id={'cell-' + row + '-' + col} role="gridcell" aria-selected={chosen} key={col} title={value || undefined}
                className={'relative h-8 select-none border-b border-r border-slate-700 px-2 align-middle ' +
                  (focused ? 'bg-blue-900/60 ring-2 ring-inset ring-blue-400' : chosen ? 'bg-blue-900/45' : 'bg-slate-950/40')}
                onPointerDown={event => {
                  if (event.button !== 0 || activeEditor) return;
                  event.preventDefault();
                  pick({ row, column: col }, event.shiftKey);
                  sheet.current?.focus({ preventScroll: true });
                }}
                onPointerEnter={event => { if (event.buttons & 1 && !editing) pick({ row, column: col }, true); }}
                onDoubleClick={() => editCell({ row, column: col })}>
                {activeEditor ? <textarea autoFocus aria-label={(row + 1) + ' 行 ' + (col + 1) + ' 列'}
                  className="absolute inset-0 z-[1] min-h-8 w-full resize-none rounded-sm border border-blue-400 bg-slate-950 px-2 py-1 text-slate-100 outline-none"
                  value={editing.value} maxLength={limits.cellLength}
                  onChange={event => setEditing({ ...editing, value: event.target.value })}
                  onBlur={event => finishCell(event.target.value, true)}
                  onKeyDown={event => {
                    if (event.nativeEvent.isComposing) return;
                    if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
                      event.preventDefault();
                      finishCell(event.currentTarget.value, event.key !== 'Escape');
                      sheet.current?.focus();
                    }
                  }} /> : <span className="block truncate whitespace-pre">{value}</span>}
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table>
      {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{hasFilter ? '暂无符合条件的单元格' : '这张表格暂无数据'}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Button variant="outline" disabled={currentPage === 0} onClick={() => navigatePage(currentPage - 1)}>上一页</Button>
      <span>第 {currentPage + 1} / {pageCount} 页 · {filtered.length} 行</span>
      <Button variant="outline" disabled={currentPage + 1 >= pageCount} onClick={() => navigatePage(currentPage + 1)}>下一页</Button>
      <span className="ml-auto">{range ? '已选 ' + (range.bottom - range.top + 1) + ' 行 × ' + (range.right - range.left + 1) + ' 列' : '拖动选区或按住 Shift 选择多格'}</span>
    </div>
  </section>;
}
