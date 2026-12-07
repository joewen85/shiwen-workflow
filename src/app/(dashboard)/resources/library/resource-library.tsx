
'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ChevronRight, Presentation, Folder, FolderPlus, Image as ImageIcon, Search, Table2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth-context';
import { isLibraryDocument, isPresentation, isSpreadsheet, limits, type Access, type Entry, type Grid } from '@/lib/resource-library';
import { downloadFile, importGrid, imagePreviews } from './files';
import { ImportPreview, TableEditor, type OpenTable } from './table-editor';

const endpoint = '/api/resource-library';
type Crumb = { id: string; name: string };
type Listing = { entries: Entry[]; crumbs: Crumb[]; more: boolean; access: Access; documentUpload?: 'stream' };
type Conflict = 'keep' | 'replace' | 'cancel';
type Form = { action: 'folder' | 'table' | 'copy' | 'edit' | 'tags'; entry?: Entry; grid?: Grid };
const emptyGrid: Grid = { columns: Array.from({ length: 10 }, (_, column) => '列 ' + (column + 1)), rows: [] };
const initialFilters = { q: '', exact: false, all: false, tag: '', creator: '', dateField: 'created_at', from: '', to: '', sort: 'updated_at', asc: false };

class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function tagList(value: string) { return [...new Set(value.split(/[,，]/).map(tag => tag.trim()).filter(Boolean))]; }
function date(value: string) { return new Date(value).toLocaleString('zh-CN', { hour12: false }); }

export default function ResourceLibrary({ kind }: { kind: 'image' | 'table' }) {
  const { session, isLoading: authLoading } = useAuth();
  const token = session?.access_token;
  const [parent, setParent] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [listing, setListing] = useState<Listing | null>(null);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [formName, setFormName] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formNote, setFormNote] = useState('');
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);
  const [opened, setOpened] = useState<OpenTable | null>(null);
  const [moving, setMoving] = useState<string[] | null>(null);
  const [moveFolder, setMoveFolder] = useState<string | null>(null);
  const [moveListing, setMoveListing] = useState<Listing | null>(null);
  const [movePage, setMovePage] = useState(0);
  const [pendingConflict, setPendingConflict] = useState<{ name: string; replace: boolean } | null>(null);
  const resolveConflict = useRef<((choice: Conflict) => void) | null>(null);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const tableInput = useRef<HTMLInputElement>(null);
  const access = listing?.access;
  const entries = listing?.entries ?? [];

  const request = useCallback(async (path = '', init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (!token) throw new RequestError('请先登录', 401);
    headers.set('x-session', token);
    const response = await fetch(endpoint + path, { ...init, headers, cache: 'no-store' });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new RequestError(body?.error || '操作失败，请重试', response.status);
    }
    return response;
  }, [token]);

  const post = useCallback((data: object) => request('', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  }), [request]);

  function openFolder(folder: string | null) {
    setParent(folder);
    setDraft(value => ({ ...value, all: false, q: '' }));
    setFilters(value => ({ ...value, all: false, q: '' }));
    setPage(0);
  }

  function refresh(message?: string) {
    setSelected([]);
    setRevision(value => value + 1);
    if (message) setNotice(message);
  }

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ kind, page: String(page), sort: filters.sort, dateField: filters.dateField });
    if (parent && !trash) params.set('parent', parent);
    if (trash) params.set('trash', '1');
    if (filters.q) params.set('q', filters.q);
    if (filters.exact) params.set('exact', '1');
    if (filters.all) params.set('all', '1');
    if (filters.tag) params.set('tag', filters.tag);
    if (filters.creator) params.set('creator', filters.creator);
    if (filters.asc) params.set('asc', '1');
    if (filters.from) params.set('from', new Date(filters.from + 'T00:00:00').toISOString());
    if (filters.to) {
      const next = new Date(filters.to + 'T00:00:00');
      next.setDate(next.getDate() + 1);
      params.set('to', next.toISOString());
    }
    setLoading(true);
    setSelected([]);
    request('?' + params, { signal: controller.signal }).then(response => response.json()).then((data: Listing) => {
      setListing(data);
      if (!data.entries.length && page > 0) setPage(page - 1);
    }).catch(problem => {
      if (!controller.signal.aborted) {
        if (problem.status === 404 && parent) { setParent(null); setPage(0); }
        else { setListing(null); setError(problem.message); }
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, token, kind, parent, trash, page, filters, revision]);

  useEffect(() => {
    if (!moving) return;
    const controller = new AbortController();
    setMoveListing(null);
    const params = new URLSearchParams({ folders: '1', page: String(movePage), sort: 'name', asc: '1' });
    if (moveFolder) params.set('parent', moveFolder);
    request('?' + params, { signal: controller.signal }).then(response => response.json())
      .then(setMoveListing).catch(problem => { if (!controller.signal.aborted) setError(problem.message); });
    return () => controller.abort();
  }, [moving, moveFolder, movePage, request]);

  function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    void task().catch(problem => setError(problem.message)).finally(() => setBusy(false));
  }

  function askConflict(name: string, replace: boolean) {
    setPendingConflict({ name, replace });
    return new Promise<Conflict>(resolve => { resolveConflict.current = resolve; });
  }

  function answerConflict(choice: Conflict) {
    resolveConflict.current?.(choice);
    resolveConflict.current = null;
    setPendingConflict(null);
  }

  function startForm(next: Form, name?: string) {
    setError('');
    setFormName(name ?? next.entry?.name ?? '');
    setFormTags(next.entry?.tags.join('，') ?? '');
    setFormNote(next.entry?.note ?? '');
    setForm(next);
  }

  function submitForm() {
    if (!form) return;
    run(async () => {
      if (form.action === 'tags') await post({ action: 'tags', ids: selected, tags: tagList(formTags) });
      else if (form.action === 'edit') await post({
        action: 'edit', ids: [form.entry?.id], name: formName, tags: tagList(formTags), note: formNote,
      });
      else if (form.action === 'copy') await post({ action: 'copy', ids: [form.entry?.id], name: formName, parent_id: parent });
      else {
        const grid = form.action === 'table' ? form.grid ?? emptyGrid : undefined;
        const response = await post({
          action: 'create', kind: form.action, parent_id: parent, name: formName, grid,
        });
        if (grid) {
          const created = await response.json();
          setOpened({ ...created, name: formName.trim(), grid });
        }
      }
      setForm(null);
      refresh('已保存');
    });
  }

  function uploadFiles(files: File[]) {
    if (!files.length || !access?.create || kind !== 'image' || trash || busy || loading || filters.all) return;
    if (files.length > limits.uploadCount) { setError('一次最多上传 10 个文件'); return; }
    run(async () => {
      let saved = 0;
      const failures: string[] = [];
      for (const file of files) {
        try {
          const slides = /\.pptx?$/i.test(file.name);
          const spreadsheet = /\.(xlsx|xls|csv)$/i.test(file.name);
          const stream = (slides || spreadsheet) && listing?.documentUpload === 'stream';
          if (spreadsheet && !stream) throw new Error('当前存储暂不支持上传表格原件');
          const maxDocument = stream ? limits.nasDocument : limits.presentation;
          if ((slides || spreadsheet) && file.size > maxDocument) {
            throw new Error('原文件不能超过 ' + (maxDocument / 1024 / 1024) + ' MB');
          }
          const renditions = slides || spreadsheet ? null : await imagePreviews(file);
          let name = (file.name || '粘贴的图片').slice(0, 150);
          let strategy: Conflict | 'error' = 'error';
          for (;;) {
            const body = new FormData();
            body.set('file', file);
            if (renditions) {
              body.set('thumbnail', renditions.thumbnail, 'thumbnail.jpg');
              body.set('preview', renditions.preview, 'preview.jpg');
            }
            body.set('name', name);
            if (parent) body.set('parent_id', parent);
            if (strategy !== 'error') body.set('conflict', strategy);
            try {
              if (stream) {
                const params = new URLSearchParams({ upload: spreadsheet ? 'spreadsheet' : 'presentation', name, filename: file.name });
                if (parent) params.set('parent', parent);
                if (strategy !== 'error') params.set('conflict', strategy);
                await request('?' + params, {
                  method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
                });
              } else {
                await request(slides ? '?upload=presentation' : '', { method: 'POST', body });
              }
              saved++;
              break;
            }
            catch (problem) {
              if (!(problem instanceof RequestError) || problem.status !== 409) throw problem;
              const choice = await askConflict(name, Boolean(access.edit && access.delete));
              if (choice === 'cancel') {
                const rename = window.prompt('输入新名称以重试；取消则跳过这个文件。', name);
                if (!rename?.trim() || rename.trim() === name) break;
                name = rename.trim();
                strategy = 'error';
              } else strategy = choice;
            }
          }
        } catch (problem) { failures.push(file.name + ' · ' + (problem as Error).message); }
      }
      if (saved) refresh('已保存 ' + saved + ' 个文件');
      if (failures.length) setError(failures.join('\n'));
    });
  }

  function openEntry(entry: Entry) {
    if (entry.kind === 'folder') { openFolder(entry.id); return; }
    if (isLibraryDocument(entry.media_type)) {
      if (access?.download) downloadEntry(entry);
      return;
    }
    run(async () => {
      const data = await (await request('?id=' + entry.id)).json();
      if (entry.kind === 'image') setPreview({ name: entry.name, url: data.url });
      else setOpened({ id: entry.id, ...data });
    });
  }

  function downloadEntry(entry: Entry) {
    run(async () => {
      const { url } = await (await request('?id=' + entry.id + '&download=1')).json();
      const link = document.createElement('a');
      link.href = url;
      link.rel = 'noopener';
      link.click();
    });
  }

  function beginMove(ids: string[]) {
    setMoveFolder(null);
    setMovePage(0);
    setMoveListing(null);
    setMoving(ids);
  }

  function submitMove() {
    if (!moving) return;
    run(async () => {
      let strategy: Conflict | 'error' = 'error';
      for (;;) {
        try { await post({ action: 'move', ids: moving, parent_id: moveFolder, conflict: strategy }); break; }
        catch (problem) {
          if (!(problem instanceof RequestError) || problem.status !== 409) throw problem;
          const choice = await askConflict('目标文件夹有同名资料', Boolean(access?.delete && moving.every(id =>
            entries.find(entry => entry.id === id)?.kind === 'image')));
          if (choice === 'cancel') {
            if (moving.length === 1) {
              const source = entries.find(entry => entry.id === moving[0]);
              const name = window.prompt('输入新名称并移动；取消则返回。', source?.name);
              if (name?.trim() && source) {
                await post({ action: 'move', ids: moving, parent_id: moveFolder, name });
                break;
              }
            }
            return;
          }
          strategy = choice;
        }
      }
      setMoving(null);
      refresh('已移动资料');
    });
  }

  const filesSelected = selected.length > 0 && selected.every(id => entries.some(entry => entry.id === id && entry.kind === 'image'));
  const canAdd = access?.create && !trash && !filters.all && !loading && !busy;
  const buttonStyle = 'rounded-md border bg-background px-3 py-2 text-sm';

  if (opened) return <TableEditor key={opened.id} table={opened} edit={Boolean(access?.edit)} canExport={Boolean(access?.download)}
    close={() => { setOpened(null); refresh(); }}
    save={async (grid, version) => (await post({ action: 'save', ids: [opened.id], grid, version })).json()}
    exportData={async (grid, format) => (await post({ action: 'export', ids: [opened.id], grid, format })).blob()}
  />;

  return <main className="mx-auto max-w-[1600px] space-y-5 p-4 md:p-6"
    onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
    onDrop={event => {
      if (event.dataTransfer.files.length) {
        event.preventDefault();
        if (!canAdd || kind !== 'image') return;
        uploadFiles(Array.from(event.dataTransfer.files));
      }
    }}
    onPaste={event => {
      const files = Array.from(event.clipboardData.files).filter(file => file.type.startsWith('image/'));
      if (!files.length || !canAdd || kind !== 'image' || (event.target instanceof HTMLElement &&
          event.target.closest('input,textarea,[contenteditable]'))) return;
      event.preventDefault(); uploadFiles(files);
    }}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2">
        {access?.delete && <Button variant={trash ? 'default' : 'outline'} onClick={() => { setTrash(!trash); setPage(0); }}><Archive /> 回收站</Button>}
      </div>
      {canAdd && <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => startForm({ action: 'folder' })}><FolderPlus /> 新建文件夹</Button>
        {kind === 'image' ? <Button onClick={() => fileInput.current?.click()}><Upload /> 上传文件</Button> : <>
          <Button variant="outline" onClick={() => tableInput.current?.click()}><Upload /> 导入表格</Button>
          <Button onClick={() => startForm({ action: 'table' })}><Table2 /> 新建表格</Button>
        </>}
      </div>}
      <input ref={fileInput} type="file" multiple hidden accept={'.ppt,.pptx,image/png,image/jpeg,image/gif,image/webp' + (listing?.documentUpload === 'stream' ? ',.xlsx,.xls,.csv' : '')} onChange={event => {
        uploadFiles(Array.from(event.target.files ?? [])); event.target.value = '';
      }} />
      <input ref={tableInput} type="file" hidden accept=".xlsx,.csv" onChange={event => {
        const file = event.target.files?.[0];
        if (file) run(async () => startForm({ action: 'table', grid: await importGrid(file) }, file.name.replace(/\.[^.]+$/, '')));
        event.target.value = '';
      }} />
    </div>
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      {!trash && <nav className="mb-4 flex flex-wrap items-center gap-1 text-sm" aria-label="当前文件夹">
        <button className="font-medium hover:underline" onClick={() => openFolder(null)}>资料库</button>
        {listing?.crumbs.map(crumb => <span key={crumb.id} className="flex items-center gap-1">
          <ChevronRight className="size-4 text-muted-foreground" />
          <button className="hover:underline" onClick={() => openFolder(crumb.id)}>{crumb.name}</button>
        </span>)}
      </nav>}
      <form className="flex flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); setFilters({ ...draft }); setPage(0); }}>
        <Input className="w-52" aria-label="资料名称" placeholder="搜索资料名称" value={draft.q} maxLength={150} onChange={event => setDraft({ ...draft, q: event.target.value })} />
        <select aria-label="名称匹配方式" className={buttonStyle} value={draft.exact ? 'exact' : 'fuzzy'} onChange={event => setDraft({ ...draft, exact: event.target.value === 'exact' })}>
          <option value="fuzzy">模糊查询</option><option value="exact">精确查询</option>
        </select>
        {!trash && <select aria-label="搜索范围" className={buttonStyle} value={draft.all ? 'all' : 'folder'} onChange={event => setDraft({ ...draft, all: event.target.value === 'all' })}>
          <option value="folder">当前文件夹</option><option value="all">全部文件夹</option>
        </select>}
        <Input className="w-28" aria-label="按标签筛选" placeholder="标签" value={draft.tag} onChange={event => setDraft({ ...draft, tag: event.target.value })} />
        <Input className="w-28" aria-label="按录入人筛选" placeholder="录入人" value={draft.creator} onChange={event => setDraft({ ...draft, creator: event.target.value })} />
        <select aria-label="日期筛选类型" className={buttonStyle} value={draft.dateField} onChange={event => setDraft({ ...draft, dateField: event.target.value })}>
          <option value="created_at">创建日期</option><option value="updated_at">更新日期</option>
        </select>
        <Input className="w-36" type="date" aria-label="开始日期" value={draft.from} max={draft.to || undefined} onChange={event => setDraft({ ...draft, from: event.target.value })} />
        <Input className="w-36" type="date" aria-label="结束日期" value={draft.to} min={draft.from || undefined} onChange={event => setDraft({ ...draft, to: event.target.value })} />
        <select aria-label="排序字段" className={buttonStyle} value={draft.sort} onChange={event => setDraft({ ...draft, sort: event.target.value })}>
          <option value="updated_at">按更新时间</option><option value="created_at">按创建时间</option><option value="name">按名称</option>
        </select>
        <select aria-label="排序方向" className={buttonStyle} value={draft.asc ? 'asc' : 'desc'} onChange={event => setDraft({ ...draft, asc: event.target.value === 'asc' })}>
          <option value="desc">降序</option><option value="asc">升序</option>
        </select>
        <Button type="submit"><Search /> 查询</Button>
        <Button type="button" variant="ghost" onClick={() => { setDraft(initialFilters); setFilters(initialFilters); setPage(0); }}>重置</Button>
      </form>
    </div>
    {error && <p role="alert" className="whitespace-pre-line rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border px-3 py-2 text-sm">{notice}</p>}
    {selected.length > 0 && !loading && <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
      <span className="mr-2 text-sm">已选择 {selected.length} 项</span>
      {trash ? <Button variant="outline" disabled={busy} onClick={() => run(async () => {
        await post({ action: 'restore', ids: selected }); refresh('已恢复资料');
      })}>恢复</Button> : <>
        {access?.edit && <><Button variant="outline" disabled={busy} onClick={() => beginMove(selected)}>移动</Button>
          <Button variant="outline" disabled={busy} onClick={() => startForm({ action: 'tags' })}>添加标签</Button></>}
        {access?.delete && <Button variant="outline" disabled={busy} onClick={() => setDeleteIds(selected)}>移入回收站</Button>}
        {access?.download && filesSelected && <Button variant="outline" disabled={busy || selected.length > limits.zipCount} onClick={() => run(async () => {
          const response = await post({ action: 'zip', ids: selected });
          downloadFile(await response.blob(), '资料库文件.zip');
        })}>打包下载（最多 10 个）</Button>}
      </>}
    </div>}
    <section className="overflow-x-auto rounded-xl border bg-card shadow-sm">
      <table className="w-full min-w-[960px] text-left text-sm">
        <thead className="bg-muted/50 text-muted-foreground"><tr>
          <th className="p-3"><input type="checkbox" aria-label="选择当前页" disabled={!entries.length || loading}
            checked={entries.length > 0 && selected.length === entries.length} onChange={event => setSelected(event.target.checked ? entries.map(entry => entry.id) : [])} /></th>
          {['名称', '文件夹', '标签 / 备注', '录入人', '创建时间', '最后修改人', '更新时间', '操作'].map(label => <th key={label} className="whitespace-nowrap p-3 font-medium">{label}</th>)}
        </tr></thead>
        <tbody>
          {!loading && entries.map(entry => <tr key={entry.id} className="border-t">
            <td className="p-3"><input type="checkbox" aria-label={'选择 ' + entry.name} checked={selected.includes(entry.id)}
              onChange={event => setSelected(current => event.target.checked ? [...current, entry.id] : current.filter(id => id !== entry.id))} /></td>
            <td className="p-3"><button type="button" disabled={busy || trash || (isLibraryDocument(entry.media_type) && !access?.download)} className="flex max-w-64 items-center gap-2 text-left hover:underline"
              onClick={() => openEntry(entry)}>
              {entry.kind === 'folder' ? <Folder className="size-5 shrink-0 text-amber-600" /> :
                entry.kind === 'table' ? <Table2 className="size-5 shrink-0 text-emerald-700" /> :
                isSpreadsheet(entry.media_type) ? <Table2 className="size-5 shrink-0 text-emerald-400" /> :
                isPresentation(entry.media_type) ? <Presentation className="size-5 shrink-0 text-orange-500" /> :
                entry.thumbnail ? <Image unoptimized width={48} height={48} className="size-12 shrink-0 rounded border object-cover" src={entry.thumbnail} alt="" /> :
                <ImageIcon className="size-5 shrink-0 text-muted-foreground" />}
              <span className="truncate" title={entry.name}>{entry.name}</span>
            </button></td>
            <td className="p-3">{entry.parent?.name ?? (entry.parent_id ? '原文件夹' : '资料库')}</td>
            <td className="max-w-52 p-3"><div className="flex flex-wrap gap-1">{entry.tags.map(tag =>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs" key={tag}>{tag}</span>)}</div>
              {entry.note && <p title={entry.note} className="truncate text-xs text-muted-foreground">{entry.note}</p>}
            </td>
            <td className="p-3">{entry.creator}</td><td className="whitespace-nowrap p-3">{date(entry.created_at)}</td>
            <td className="p-3">{entry.modifier}</td><td className="whitespace-nowrap p-3">{date(entry.updated_at)}</td>
            <td className="p-3"><div className="flex flex-wrap gap-1">
              {trash ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => {
                await post({ action: 'restore', ids: [entry.id] }); refresh('已恢复资料');
              })}>恢复</Button> : <>
                {access?.edit && <Button size="sm" variant="ghost" disabled={busy} onClick={() => startForm({ action: 'edit', entry })}>编辑资料</Button>}
                {entry.kind === 'image' && access?.download && <Button size="sm" variant="ghost" disabled={busy} onClick={() => downloadEntry(entry)}>下载</Button>}
                {entry.kind === 'table' && access?.create && !filters.all && <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => startForm({ action: 'copy', entry }, (entry.name + ' 副本').slice(0, 150))}>复制</Button>}
                {access?.delete && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDeleteIds([entry.id])}>删除</Button>}
              </>}
            </div></td>
          </tr>)}
          {(loading || !entries.length) && <tr><td colSpan={9} className="p-12 text-center text-muted-foreground">
            {authLoading || (loading && token) ? '正在加载资料…' : !token ? '请先登录' :
              kind === 'image' && !trash && !filters.all && access?.create ? (listing?.documentUpload === 'stream' ? '暂无文件。可以上传图片、PPT 或表格原件。' : '暂无文件。可以上传图片或 PPT。') : '暂无符合条件的资料'}
          </td></tr>}
        </tbody>
      </table>
    </section>
    <div className="flex items-center justify-end gap-2">
      <Button variant="outline" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>上一页</Button>
      <span className="text-sm text-muted-foreground">第 {page + 1} 页</span>
      <Button variant="outline" disabled={!listing?.more || loading} onClick={() => setPage(page + 1)}>下一页</Button>
    </div>
    {form && <Dialog open onOpenChange={open => { if (!open && !busy) setForm(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{({ folder: '新建文件夹', table: form.grid ? '导入为新表格' : '新建表格', copy: '复制表格', edit: '编辑资料', tags: '批量添加标签' })[form.action]}</DialogTitle>
          <DialogDescription>{form.grid ? '预览首个工作表。第一行作为列名。' : '保存后可在资料库中查看。'}</DialogDescription></DialogHeader>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {form.grid && <ImportPreview grid={form.grid} />}
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); submitForm(); }}>
          {form.action !== 'tags' && <label className="block text-sm">名称<Input value={formName} onChange={event => setFormName(event.target.value)} maxLength={150} required /></label>}
          {(form.action === 'edit' || form.action === 'tags') && <label className="block text-sm">标签（逗号分隔）
            <Input value={formTags} onChange={event => setFormTags(event.target.value)} />
          </label>}
          {form.action === 'edit' && <label className="block text-sm">备注<textarea className="mt-1 w-full rounded-md border p-2" maxLength={2000}
            value={formNote} onChange={event => setFormNote(event.target.value)} /></label>}
          <Button disabled={busy} type="submit">保存</Button>
        </form>
      </DialogContent>
    </Dialog>}
    {preview && <Dialog open onOpenChange={open => { if (!open) setPreview(null); }}>
      <DialogContent className="sm:max-w-4xl"><DialogHeader><DialogTitle>{preview.name}</DialogTitle>
        <DialogDescription>图片预览</DialogDescription></DialogHeader>
        <div className="relative h-[65vh]"><Image unoptimized fill className="object-contain" src={preview.url} alt={preview.name} /></div>
      </DialogContent>
    </Dialog>}
    {moving && <Dialog open onOpenChange={open => { if (!open && !busy) setMoving(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>选择目标文件夹</DialogTitle><DialogDescription>移动 {moving.length} 项资料。</DialogDescription></DialogHeader>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-1 text-sm">
          <Button variant="ghost" disabled={busy} onClick={() => { setMoveFolder(null); setMovePage(0); }}>资料库</Button>
          {moveListing?.crumbs.map(crumb => <Button key={crumb.id} variant="ghost" disabled={busy}
            onClick={() => { setMoveFolder(crumb.id); setMovePage(0); }}>/ {crumb.name}</Button>)}
        </div>
        <div className="max-h-56 overflow-auto rounded-lg border p-2">
          {moveListing?.entries.map(entry => <Button key={entry.id} className="w-full justify-start" variant="ghost" disabled={busy || moving.includes(entry.id)}
            onClick={() => { setMoveFolder(entry.id); setMovePage(0); }}><Folder /> {entry.name}</Button>)}
          {!moveListing?.entries.length && <p className="p-2 text-sm text-muted-foreground">{moveListing ? '无子文件夹' : '正在加载…'}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" disabled={busy || movePage === 0} onClick={() => setMovePage(movePage - 1)}>上一页</Button>
          <Button variant="outline" disabled={busy || !moveListing?.more} onClick={() => setMovePage(movePage + 1)}>下一页</Button>
          <Button disabled={busy || !moveListing} onClick={submitMove}>移动到这里</Button>
        </div>
      </DialogContent>
    </Dialog>}
    {pendingConflict && <Dialog open onOpenChange={open => { if (!open) answerConflict('cancel'); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>同名冲突</DialogTitle><DialogDescription>{pendingConflict.name}</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => answerConflict('keep')}>保留两份</Button>
          <Button variant="outline" onClick={() => answerConflict('cancel')}>重命名或取消</Button>
          {pendingConflict.replace && <Button variant="destructive" onClick={() => answerConflict('replace')}>替换并将旧文件移入回收站</Button>}
        </div>
      </DialogContent>
    </Dialog>}
    {deleteIds && <Dialog open onOpenChange={open => { if (!open && !busy) setDeleteIds(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>移入回收站</DialogTitle><DialogDescription>
          将 {deleteIds.length} 项资料移入回收站。选中的文件夹及其所有子文件夹、文件和表格都会一并移入回收站。
        </DialogDescription></DialogHeader>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button variant="destructive" disabled={busy} onClick={() => run(async () => {
          await post({ action: 'trash', ids: deleteIds }); setDeleteIds(null); refresh('已移入回收站');
        })}>确认移入回收站</Button>
      </DialogContent>
    </Dialog>}
  </main>;
}

