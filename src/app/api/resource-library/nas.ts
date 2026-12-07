import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkGrid, isLibraryDocument, isSpreadsheet, limits } from '@/lib/resource-library';
import { activeEntry, changeEntry, listEntries, storageDirectory } from './local-store';
import { attachmentFileMediaType } from './presentation';
import {
  authorize, bodySchema, boundedBody, conflict, exportGrid, fail, fileName, folder,
  LibraryError, mediaType, permission, title, uuid, type Auth,
} from './shared';
import { zipImages } from './zip';

const signingKey = randomBytes(32);
let runningUploads = 0;
const maxUploads = 2;
const rendition = z.enum(['original', 'preview', 'thumbnail']);
type Rendition = z.infer<typeof rendition>;

function location(key: string, variant?: Rendition) {
  const directory = join(storageDirectory(), 'objects', uuid.parse(key));
  return variant ? join(directory, variant) : directory;
}

function signature(id: string, variant: Rendition, expires: number) {
  return createHmac('sha256', signingKey).update([id, variant, expires].join(':')).digest();
}

function signedUrl(id: string, variant: Rendition) {
  const expires = Math.floor(Date.now() / 1000) + (variant === 'thumbnail' ? 300 : 90);
  const query = new URLSearchParams({ asset: id, rendition: variant, expires: String(expires),
    signature: signature(id, variant, expires).toString('base64url') });
  return '/api/resource-library?' + query;
}

async function sendAsset(params: URLSearchParams) {
  const id = uuid.parse(params.get('asset'));
  const variant = rendition.parse(params.get('rendition'));
  const expires = z.coerce.number().int().positive().safe().parse(params.get('expires'));
  const signed = params.get('signature') ?? '';
  if (expires < Date.now() / 1000 || !/^[\w-]{43}$/.test(signed) ||
      !timingSafeEqual(Buffer.from(signed, 'base64url'), signature(id, variant, expires))) {
    throw new LibraryError('文件链接已过期，请重新打开', 403);
  }
  const entry = activeEntry(id);
  if (!entry?.object_key || !entry.media_type || (variant !== 'original' && isLibraryDocument(entry.media_type))) {
    throw new LibraryError('文件不存在', 404);
  }
  const file = location(entry.object_key, variant);
  const metadata = await stat(file).catch(() => null);
  if (!metadata?.isFile()) throw new LibraryError('文件不存在', 404);
  const headers: Record<string, string> = {
    'Content-Type': variant === 'original' ? entry.media_type : 'image/jpeg',
    'Content-Length': String(metadata.size), 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  };
  if (variant === 'original') {
    const name = fileName(entry.name, entry.media_type);
    headers['Content-Disposition'] = "attachment; filename*=UTF-8''" +
      encodeURIComponent(name).replace(/['()*]/g, character => '%' + character.charCodeAt(0).toString(16));
  }
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>, { headers });
}

function requireWriteEnabled() {
  if (process.env.RESOURCE_LIBRARY_REQUIRE_ACTIVATION === '1' &&
      !existsSync(join(storageDirectory(), 'write-enabled'))) {
    throw new LibraryError('资料库正在切换，请稍后写入', 503);
  }
}

async function actor(auth: Auth) {
  const { data, error } = await auth.db.from('profiles').select('display_name,username,is_active').eq('id', auth.actor).maybeSingle();
  if (error) throw error;
  if (!data?.is_active) throw new LibraryError('账号不可用', 403);
  return { id: auth.actor, name: data.display_name || data.username || '已注册用户' };
}

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    if (params.has('asset')) return await sendAsset(params);
    const auth = await authorize(request);
    if (params.has('id')) {
      const entry = activeEntry(uuid.parse(params.get('id')));
      if (!entry || entry.kind === 'folder') throw new LibraryError('资料不存在', 404);
      if (entry.kind === 'table') {
        return NextResponse.json({ name: entry.name, grid: JSON.parse(entry.grid!), updated_at: entry.updated_at });
      }
      const download = params.get('download') === '1';
      if (download) auth.requireGrant('download');
      else if (isLibraryDocument(entry.media_type)) throw new LibraryError('请下载原件后打开');
      return NextResponse.json({ url: signedUrl(entry.id, download ? 'original' : 'preview') });
    }

    const trash = params.get('trash') === '1';
    if (trash) auth.requireGrant('delete');
    const date = z.iso.datetime({ offset: true }).transform(value => new Date(value).toISOString());
    const { entries, ...listing } = listEntries({
      parent: uuid.nullable().parse(params.get('parent')), trash,
      all: params.get('all') === '1', folders: params.get('folders') === '1',
      kind: params.get('kind') === 'table' ? 'table' : 'image',
      q: params.get('q')?.trim().slice(0, 150) || null, exact: params.get('exact') === '1',
      tag: params.get('tag')?.trim().slice(0, 40) || null,
      creator: params.get('creator')?.trim().slice(0, 100) || null,
      dateField: params.get('dateField') === 'updated_at' ? 'updated_at' : 'created_at',
      from: date.nullable().parse(params.get('from')), to: date.nullable().parse(params.get('to')),
      sort: z.enum(['name','created_at','updated_at']).parse(params.get('sort') ?? 'updated_at'),
      asc: params.get('asc') === '1',
      page: z.coerce.number().int().min(0).max(10000).parse(params.get('page') ?? 0),
    });
    return NextResponse.json({
      ...listing, access: auth.access, documentUpload: 'stream',
      entries: entries.map(({ hasFile, ...entry }) => ({
        ...entry, thumbnail: !trash && hasFile && !isLibraryDocument(entry.media_type) ? signedUrl(entry.id, 'thumbnail') : undefined,
      })),
    });
  } catch (error) { return fail(error); }
}

function authorizeConflict(auth: Auth, strategy?: 'keep' | 'replace' | 'error') {
  if (strategy === 'replace') { auth.requireGrant('edit'); auth.requireGrant('delete'); }
}

async function streamDocument(request: NextRequest, file: string) {
  if (!request.body) throw new LibraryError('请选择要上传的文件');
  if (Number(request.headers.get('content-length')) > limits.nasDocument) {
    throw new LibraryError('原文件不能超过 150 MB', 413);
  }
  let size = 0;
  const bound = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      size += chunk.length;
      if (size > limits.nasDocument) callback(new LibraryError('原文件不能超过 150 MB', 413));
      else callback(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(request.body as NodeReadableStream<Uint8Array>), bound, createWriteStream(file, { flags: 'wx', mode: 0o600 }),
    { signal: request.signal });
  return size;
}

async function receive(request: NextRequest, auth: Auth) {
  auth.requireGrant('create');
  requireWriteEnabled();
  if (runningUploads >= maxUploads) throw new LibraryError('已有 2 个文件正在上传，请稍后重试', 429);
  runningUploads++;
  const key = randomUUID();
  let directory: string | undefined;
  try {
    const user = await actor(auth);
    const objectPath = location(key);
    await mkdir(locationRoot(), { recursive: true, mode: 0o700 });
    await mkdir(objectPath, { mode: 0o700 });
    directory = objectPath;
    const params = request.nextUrl.searchParams;
    const upload = params.get('upload');
    if (upload === 'presentation' || upload === 'spreadsheet') {
      const strategy = conflict.parse(params.get('conflict') ?? undefined);
      authorizeConflict(auth, strategy);
      const name = title.parse(params.get('name'));
      const filename = z.string().min(1).max(260).parse(params.get('filename'));
      const parentId = folder.parse(params.get('parent'));
      const original = location(key, 'original');
      const size = await streamDocument(request, original);
      const media = await attachmentFileMediaType(filename, original, size);
      if (!media || isSpreadsheet(media) !== (upload === 'spreadsheet')) {
        throw new LibraryError(upload === 'spreadsheet' ? '请选择有效的 XLSX、XLS 或 CSV 文件' : '请选择有效的 PPT 或 PPTX 文件', 415);
      }
      return changeEntry(user, 'create', {
        kind: 'image', name, parent_id: parentId, conflict: strategy, object_key: key, media_type: media, bytes: size,
      });
    }

    const content = await boundedBody(request, limits.image + limits.thumbnail + limits.preview + 65536);
    const form = await new Response(new Uint8Array(content), { headers: { 'content-type': request.headers.get('content-type')! } }).formData();
    const image = form.get('file') ?? form.get('image');
    const thumbnail = form.get('thumbnail');
    const preview = form.get('preview');
    if (!(image instanceof File) || image.size < 1 || image.size > limits.image) throw new LibraryError('单张图片不能超过 15 MB', 413);
    if (!(thumbnail instanceof File) || thumbnail.size > limits.thumbnail || !thumbnail.size ||
        !(preview instanceof File) || preview.size > limits.preview || !preview.size) {
      throw new LibraryError('图片缩略图或预览图超过大小限制', 413);
    }
    const name = title.parse(form.get('name'));
    const parentId = folder.parse(form.get('parent_id') || null);
    const strategy = conflict.parse(form.get('conflict') || undefined);
    authorizeConflict(auth, strategy);
    const original = Buffer.from(await image.arrayBuffer());
    const media = mediaType(original);
    await writeFile(location(key, 'original'), original, { flag: 'wx', mode: 0o600 });
    for (const [name, file] of [['thumbnail', thumbnail], ['preview', preview]] as const) {
      const bytes = Buffer.from(await file.arrayBuffer());
      if (mediaType(bytes) !== 'image/jpeg') throw new LibraryError('图片预览格式无效');
      await writeFile(location(key, name), bytes, { flag: 'wx', mode: 0o600 });
    }
    return changeEntry(user, 'create', {
      kind: 'image', name, parent_id: parentId, conflict: strategy, object_key: key, media_type: media, bytes: image.size,
    });
  } catch (error) {
    if (directory) await rm(directory, { recursive: true, force: true });
    throw error;
  } finally {
    runningUploads--;
  }
}

function locationRoot() { return join(storageDirectory(), 'objects'); }

async function zip(ids: string[]) {
  const items = [...new Set(ids)].map(activeEntry);
  if (items.some(item => !item || item.kind !== 'image' || !item.object_key || !item.media_type)) {
    throw new LibraryError('有文件已移动到回收站或不存在', 404);
  }
  let total = 0;
  const files: { name: string; bytes: Buffer }[] = [];
  for (const item of items) {
    const file = location(item!.object_key!, 'original');
    const metadata = await stat(file);
    total += metadata.size;
    if (total > limits.zipBytes) throw new LibraryError('超过 32 MB 的文件请逐个下载', 413);
    files.push({ name: (files.length + 1) + '-' + fileName(item!.name, item!.media_type!), bytes: await readFile(file) });
  }
  return new Response(new Uint8Array(zipImages(files)), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="files.zip"', 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorize(request);
    const type = request.headers.get('content-type') ?? '';
    if (type.startsWith('multipart/form-data') || (type.startsWith('application/octet-stream') &&
        ['presentation', 'spreadsheet'].includes(request.nextUrl.searchParams.get('upload') ?? ''))) {
      return NextResponse.json(await receive(request, auth));
    }
    const body = bodySchema.parse(JSON.parse((await boundedBody(request, limits.gridBytes + 4096)).toString('utf8')));
    auth.requireGrant(permission[body.action]);
    if (body.action === 'zip') return await zip(body.ids);
    if (body.action === 'move') {
      if (body.conflict === 'replace') auth.requireGrant('delete');
      if (body.name && body.ids.length !== 1) throw new LibraryError('只能同时重命名一项资料');
    }
    if ('grid' in body && body.grid) {
      try { checkGrid(body.grid); } catch (error) { throw new LibraryError((error as Error).message); }
    }
    if (body.action === 'create' && (body.kind === 'table') !== Boolean(body.grid)) {
      throw new LibraryError('表格需包含有效的行列数据');
    }
    if (body.action === 'export') {
      if (activeEntry(body.ids[0])?.kind !== 'table') throw new LibraryError('表格不存在', 404);
      return await exportGrid(body.grid, body.format);
    }
    requireWriteEnabled();
    const { action, ...payload } = body;
    return NextResponse.json(changeEntry(await actor(auth), action, payload));
  } catch (error) { return fail(error); }
}
