import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAccountPermissions } from '@/storage/database/account-access';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { limits, presentationTypes, spreadsheetTypes, type Grid } from '@/lib/resource-library';

export const uuid = z.uuid();
export const title = z.string().trim().min(1).max(150).regex(/^[^\u0000-\u001f\u007f]+$/);
const tags = z.array(z.string().trim().min(1).max(40)).max(30);
const gridSchema = z.object({
  columns: z.array(z.string().max(limits.cellLength)).min(1).max(limits.columns),
  rows: z.array(z.array(z.string().max(limits.cellLength)).max(limits.columns)).max(limits.rows),
});
export const folder = uuid.nullable();
export const conflict = z.enum(['error', 'keep', 'replace']).optional();
const ids = z.array(uuid).min(1).max(24).transform(values => [...new Set(values)]);
export const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), kind: z.enum(['folder', 'table']), name: title, parent_id: folder, grid: gridSchema.optional() }),
  z.object({ action: z.literal('copy'), ids: z.tuple([uuid]), name: title, parent_id: folder }),
  z.object({ action: z.literal('move'), ids, parent_id: folder, conflict, name: title.optional() }),
  z.object({ action: z.literal('tags'), ids, tags }),
  z.object({ action: z.literal('trash'), ids }),
  z.object({ action: z.literal('restore'), ids }),
  z.object({ action: z.literal('edit'), ids: z.tuple([uuid]), name: title, tags, note: z.string().max(2000) }),
  z.object({ action: z.literal('save'), ids: z.tuple([uuid]), grid: gridSchema, version: z.iso.datetime({ offset: true }) }),
  z.object({ action: z.literal('zip'), ids: z.array(uuid).min(1).max(limits.zipCount) }),
  z.object({ action: z.literal('export'), ids: z.tuple([uuid]), grid: gridSchema, format: z.enum(['xlsx', 'csv']) }),
]);
export const permission = {
  create: 'create', copy: 'create', move: 'edit', tags: 'edit', edit: 'edit', save: 'edit',
  trash: 'delete', restore: 'delete', zip: 'download', export: 'download',
} as const;

export class LibraryError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function fail(error: unknown) {
  if (error instanceof LibraryError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof z.ZodError || error instanceof SyntaxError) {
    return NextResponse.json({ error: '请求内容或格式不正确，请检查后重试' }, { status: 400 });
  }
  console.error('资料库操作失败', error);
  return NextResponse.json({ error: '资料库暂时不可用，请稍后重试' }, { status: 500 });
}

export async function authorize(request: NextRequest) {
  const token = request.headers.get('x-session');
  if (!token) throw new LibraryError('请先登录', 401);
  const { data: { user }, error: authError } = await getSupabaseClient(token).auth.getUser();
  if (authError || !user) throw new LibraryError('登录已失效，请重新登录', 401);
  const db = getSupabaseClient();
  const codes = await getAccountPermissions(db, user.id);
  function requireGrant(action: string) {
    if (!codes.has('resource_library:' + action)) throw new LibraryError('当前账号无此操作权限', 403);
  }
  requireGrant('view');
  return { db, actor: user.id, requireGrant, access: {
    create: codes.has('resource_library:create'), edit: codes.has('resource_library:edit'),
    download: codes.has('resource_library:download'), delete: codes.has('resource_library:delete'),
  } };
}

export type Auth = Awaited<ReturnType<typeof authorize>>;

export async function boundedBody(request: NextRequest, max: number) {
  if (Number(request.headers.get('content-length')) > max) throw new LibraryError('请求内容超过大小上限', 413);
  const reader = request.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        throw new LibraryError('请求内容超过大小上限', 413);
      }
      parts.push(value);
    }
  }
  return Buffer.concat(parts, size);
}

export function mediaType(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) return 'image/gif';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  throw new LibraryError('仅支持 PNG、JPEG、WebP 和 GIF 图片', 415);
}

export function fileName(name: string, type: string) {
  const base = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^[. ]+|[. ]+$/g, '') || '文件';
  const ext = type === presentationTypes.pptx ? 'pptx' : type === presentationTypes.ppt ? 'ppt'
    : type === spreadsheetTypes.xlsx ? 'xlsx' : type === spreadsheetTypes.xls ? 'xls'
    : type === spreadsheetTypes.csv ? 'csv' : type === 'image/jpeg' ? 'jpg' : type.split('/')[1];
  if (type === 'image/jpeg' && /\.jpeg$/i.test(base)) return base;
  return base.toLowerCase().endsWith('.' + ext) ? base : base + '.' + ext;
}

export async function exportGrid(grid: Grid, format: 'xlsx' | 'csv') {
  const XLSX = await import('xlsx');
  const values = [grid.columns, ...grid.rows];
  const safe = format === 'csv'
    ? values.map(row => row.map(cell => /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(cell) ? "'" + cell : cell))
    : values;
  const sheet = XLSX.utils.aoa_to_sheet(safe);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, '表格');
  const content = format === 'csv' ? Buffer.from('\uFEFF' + XLSX.utils.sheet_to_csv(sheet))
    : XLSX.write(book, { bookType: 'xlsx', type: 'buffer', compression: true }) as Buffer;
  return new Response(new Uint8Array(content), {
    headers: { 'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' :
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Cache-Control': 'no-store' },
  });
}
