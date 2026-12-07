
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { checkGrid, isPresentation, limits, type Entry } from '@/lib/resource-library';
import { zipImages } from './zip';
import { presentationMediaType } from './presentation';

import {
  authorize, bodySchema, boundedBody, conflict, exportGrid, fail, fileName, folder,
  LibraryError, mediaType, permission, title, uuid, type Auth,
} from './shared';
const bucketName = 'resource-library';
async function mutate(auth: Auth, action: string, payload: object) {
  const { data, error } = await auth.db.rpc('resource_library_mutate', { actor: auth.actor, action, payload });
  if (!error) return data;
  if (error.code === '23505') throw new LibraryError('目标文件夹已有同名资料', 409);
  if (error.code === '40001') throw new LibraryError(error.message, 409);
  if (error.code === 'P0001') throw new LibraryError(error.message);
  if (error.code === '42501') throw new LibraryError('当前账号无此操作权限', 403);
  throw error;
}


export async function GET(request: NextRequest) {
  try {
    const auth = await authorize(request);
    const { db } = auth;
    const params = request.nextUrl.searchParams;
    const rawId = params.get('id');
    if (rawId) {
      const id = uuid.parse(rawId);
      const { data, error } = await db.from('resource_library_entries')
        .select('kind,name,grid,updated_at,object_key,media_type').eq('id', id).is('trash_root', null).maybeSingle();
      if (error) throw error;
      if (!data || data.kind === 'folder') throw new LibraryError('资料不存在', 404);
      if (data.kind === 'table') return NextResponse.json({ name: data.name, grid: data.grid, updated_at: data.updated_at });
      const download = params.get('download') === '1';
      if (download) auth.requireGrant('download');
      else if (isPresentation(data.media_type)) throw new LibraryError('PPT 可下载后打开', 400);
      const { data: signed, error: signError } = await db.storage.from(bucketName).createSignedUrl(
        data.object_key + (download ? '/original' : '/preview'), 90, download ? { download: fileName(data.name, data.media_type) } : undefined,
      );
      if (signError) throw signError;
      return NextResponse.json({ url: signed.signedUrl });
    }
    const parent = params.get('parent') ? uuid.parse(params.get('parent')) : null;
    const trash = params.get('trash') === '1';
    const kind = params.get('kind') === 'table' ? 'table' : 'image';
    const page = z.coerce.number().int().min(0).max(10000).parse(params.get('page') ?? 0);
    const sort = z.enum(['name', 'updated_at', 'created_at']).parse(params.get('sort') ?? 'updated_at');
    if (trash) auth.requireGrant('delete');
    const from = params.get('from');
    const to = params.get('to');
    const { data, error } = await db.rpc('resource_library_list', {
      folder_id: parent,
      all_folders: params.get('all') === '1',
      in_trash: trash,
      folders_only: params.get('folders') === '1',
      item_kind: kind,
      q: params.get('q')?.trim().slice(0, 150) || null,
      exact: params.get('exact') === '1',
      tag: params.get('tag')?.trim().slice(0, 40) || null,
      entered_by: params.get('creator')?.trim().slice(0, 100) || null,
      date_field: params.get('dateField') === 'updated_at' ? 'updated_at' : 'created_at',
      from_date: from ? z.iso.datetime({ offset: true }).parse(from) : null,
      to_date: to ? z.iso.datetime({ offset: true }).parse(to) : null,
      sort_field: sort,
      ascending_order: params.get('asc') === '1',
      page_offset: page * limits.page,
      page_size: limits.page + 1,
    });
    if (error) throw error;

    const crumbs: { id: string; name: string }[] = [];
    if (parent && !trash) {
      const trail = await db.rpc('resource_library_ancestors', { folder_id: parent });
      if (trail.error) throw trail.error;
      if (!trail.data?.length) throw new LibraryError('文件夹不存在', 404);
      crumbs.push(...trail.data);
    }
    const rows = (data ?? []) as (Entry & { object_key: string | null })[];
    const entries = rows.slice(0, limits.page);
    const paths = trash ? [] : entries.flatMap(entry => entry.object_key && !isPresentation(entry.media_type) ? [entry.object_key + '/thumbnail'] : []);
    const previews = paths.length ? await db.storage.from(bucketName).createSignedUrls(paths, 300) : null;
    const thumbnailByPath = new Map(previews?.data?.map(item => [item.path, item.signedUrl]));
    return NextResponse.json({
      entries: entries.map(({ object_key, ...entry }) => ({
        ...entry, thumbnail: object_key ? thumbnailByPath.get(object_key + '/thumbnail') : undefined,
      })),
      more: rows.length > limits.page, crumbs, access: auth.access,
    });
  } catch (error) { return fail(error); }
}

async function upload(request: NextRequest, auth: Auth) {
  auth.requireGrant('create');
  const slides = request.nextUrl.searchParams.get('upload') === 'presentation';
  const maxBody = slides ? limits.presentation : limits.image + limits.thumbnail + limits.preview;
  const content = await boundedBody(request, maxBody + 65536);
  const form = await new Response(new Uint8Array(content), { headers: { 'content-type': request.headers.get('content-type')! } }).formData();
  const file = form.get('file') ?? form.get('image');
  const thumbnail = form.get('thumbnail');
  const preview = form.get('preview');
  if (!(file instanceof File) || file.size < 1 || file.size > (slides ? limits.presentation : limits.image)) {
    throw new LibraryError(slides ? 'PPT 不能超过 20 MB' : '单张图片不能超过 15 MB', 413);
  }
  const name = title.parse(form.get('name'));
  const parentId = folder.parse(form.get('parent_id') || null);
  const strategy = conflict.parse(form.get('conflict') || undefined);
  if (strategy === 'replace') { auth.requireGrant('edit'); auth.requireGrant('delete'); }

  const original = Buffer.from(await file.arrayBuffer());
  const media = slides ? presentationMediaType(file.name, original) : mediaType(original);
  if (!media) throw new LibraryError('请选择有效的 PPT 或 PPTX 文件', 415);
  const objects = [{ name: 'original', bytes: original, contentType: media }];
  if (!slides) {
    if (!(thumbnail instanceof File) || !thumbnail.size || thumbnail.size > limits.thumbnail ||
        !(preview instanceof File) || !preview.size || preview.size > limits.preview) {
      throw new LibraryError('图片缩略图或预览图超过大小限制', 413);
    }
    for (const [name, image] of [['thumbnail', thumbnail], ['preview', preview]] as const) {
      const bytes = Buffer.from(await image.arrayBuffer());
      if (mediaType(bytes) !== 'image/jpeg') throw new LibraryError('图片预览格式无效');
      objects.push({ name, bytes, contentType: 'image/jpeg' });
    }
  }
  const key = randomUUID();
  const bucket = auth.db.storage.from(bucketName);
  const paths = objects.map(item => key + '/' + item.name);
  const results = await Promise.all(objects.map((item, index) =>
    bucket.upload(paths[index], item.bytes, { contentType: item.contentType }),
  ));
  if (results.some(result => result.error)) {
    await bucket.remove(paths);
    throw new LibraryError('文件上传失败，请重试', 502);
  }
  try {
    return await mutate(auth, 'create', {
      kind: 'image', name, parent_id: parentId, conflict: strategy, object_key: key, media_type: media, bytes: file.size,
    });
  } catch (error) {
    // A failed transport can leave a committed database row. Only clean up confirmed rejections.
    if (error instanceof LibraryError) await bucket.remove(paths);
    throw error;
  }
}

async function zip(auth: Auth, chosen: string[]) {
  const { data, error } = await auth.db.from('resource_library_entries').select('name,object_key,bytes,media_type')
    .in('id', chosen).eq('kind', 'image').is('trash_root', null);
  if (error) throw error;
  if (data.length !== new Set(chosen).size) throw new LibraryError('有文件已移动到回收站或不存在', 404);
  if (data.reduce((total, item) => total + item.bytes, 0) > limits.zipBytes) {
    throw new LibraryError('单次打包的文件不能超过 32 MB', 413);
  }
  const files = [];
  const bucket = auth.db.storage.from(bucketName);
  for (const entry of data) {
    const image = await bucket.download(entry.object_key + '/original');
    if (image.error) throw image.error;
    files.push({ name: (files.length + 1) + '-' + fileName(entry.name, entry.media_type), bytes: Buffer.from(await image.data.arrayBuffer()) });
  }
  return new Response(new Uint8Array(zipImages(files)), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="files.zip"', 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorize(request);
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      return NextResponse.json(await upload(request, auth));
    }
    const body = bodySchema.parse(JSON.parse((await boundedBody(request, limits.gridBytes + 4096)).toString('utf8')));
    auth.requireGrant(permission[body.action]);
    if (body.action === 'zip') return await zip(auth, body.ids);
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
      const { data, error } = await auth.db.from('resource_library_entries').select('id')
        .eq('id', body.ids[0]).eq('kind', 'table').is('trash_root', null).maybeSingle();
      if (error) throw error;
      if (!data) throw new LibraryError('表格不存在', 404);
      return exportGrid(body.grid, body.format);
    }
    const { action, ...payload } = body;
    return NextResponse.json(await mutate(auth, action, payload));
  } catch (error) { return fail(error); }
}

