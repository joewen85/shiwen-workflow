import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createClient } from '@supabase/supabase-js';
import { openLibraryDatabase } from '../src/storage/resource-library/schema.mjs';

const fields = 'id,parent_id,kind,name,tags,note,created_by,creator,modified_by,modifier,created_at,updated_at,trash_root,grid,object_key,media_type,bytes';
const root = process.env.RESOURCE_LIBRARY_STORAGE_DIR;
const project = process.env.RESOURCE_LIBRARY_IMPORT_PROJECT;
const url = process.env.COZE_SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.COZE_SUPABASE_SERVICE_ROLE_KEY;

function value(result, label) {
  if (result.error) throw Error(label + ' · ' + (result.error.code || result.error.status || result.error.name));
  return result.data;
}

async function collect(source, select, visit) {
  const size = 8;
  for (let offset = 0; ; offset += size) {
    const rows = value(await source.from('resource_library_entries').select(select).order('id').range(offset, offset + size - 1), '读取旧资料');
    for (const entry of rows) await visit(entry);
    if (rows.length < size) return;
  }
}

async function copyObject(source, stage, entry) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(entry.object_key)) throw Error('旧文件存储标识无效');
  const directory = join(stage, 'objects', entry.object_key);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const objects = entry.media_type.startsWith('image/') ? ['original', 'thumbnail', 'preview'] : ['original'];
  const bucket = source.storage.from('resource-library');
  for (const name of objects) {
    const key = entry.object_key + '/' + name;
    const signed = value(await bucket.createSignedUrl(key, 120), '生成旧文件下载链接');
    const response = await fetch(signed.signedUrl, { signal: AbortSignal.timeout(120000) });
    if (!response.ok || !response.body) throw Error('旧文件下载失败 · HTTP ' + response.status);
    const file = join(directory, name);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(file, { flags: 'wx', mode: 0o600 }));
    const bytes = (await stat(file)).size;
    if (!bytes || (name === 'original' && bytes !== entry.bytes)) throw Error('旧文件大小校验失败');
  }
}

function updateFingerprint(hash, row) {
  hash.update(JSON.stringify([row.id, row.updated_at]));
}

async function migrate() {
  if (!root || !isAbsolute(root) || !project || url !== 'https://' + project + '.supabase.co' || !key) {
    throw Error('请设置明确的迁移源项目、数据库服务端密钥及群晖文件目录');
  }
  // The fixed project endpoint validates opaque server keys on the first read.
  if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(key)) {
    const token = /^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/.exec(key);
    if (!token) throw Error('迁移源需要 Supabase 服务器密钥或旧版 service_role 密钥');
    const auth = JSON.parse(Buffer.from(token[1], 'base64url').toString());
    if (auth.ref !== project || auth.role !== 'service_role') throw Error('迁移源密钥与项目不匹配');
  }
  const current = join(root, 'current');
  if (await stat(current).catch(error => { if (error.code === 'ENOENT') return null; throw error; })) {
    throw Error('目标目录已有资料，迁移已停止');
  }
  await mkdir(root, { recursive: true, mode: 0o700 });
  const stage = await mkdtemp(join(root, '.import-'));
  let db;
  try {
    db = openLibraryDatabase(join(stage, 'library.sqlite'));
    await mkdir(join(stage, 'objects'), { mode: 0o700 });
    const source = createClient(url, key, { auth: { persistSession: false } });
    const insert = db.prepare('insert into entries(' + fields + ',normalized_name) values(' +
      Array.from({ length: 18 }, () => '?').join(',') + ')');
    const moved = { folder: 0, image: 0, table: 0 };
    const first = createHash('sha256');
    db.exec('begin immediate');
    await collect(source, fields, async row => {
      if (row.kind === 'image') await copyObject(source, stage, row);
      updateFingerprint(first, row);
      insert.run(...fields.split(',').map(field => {
        const data = row[field];
        if (field === 'tags' || field === 'grid') return data === null ? null : JSON.stringify(data);
        if (field === 'created_at' || field === 'updated_at') return new Date(data).toISOString();
        return data;
      }), row.name.toLowerCase());
      moved[row.kind]++;
    });
    const last = createHash('sha256');
    await collect(source, 'id,updated_at', row => updateFingerprint(last, row));
    if (first.digest('hex') !== last.digest('hex')) throw Error('迁移期间有人编辑资料，请在资料库暂停写入后重试');
    if (db.prepare('pragma foreign_key_check').all().length) throw Error('目录引用完整性检查失败');
    db.prepare("insert into library_settings(name,value) values ('ready','1')").run();
    db.exec('commit; pragma wal_checkpoint(TRUNCATE);');
    db.close();
    db = undefined;
    await rename(stage, current);
    console.log('迁移与完整性校验通过 ' + JSON.stringify(moved));
  } catch (error) {
    db?.close();
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}

migrate().catch(error => {
  console.error('资料库迁移失败 · ' + String(error.message || error.name).replace(/https?:\/\/\S+/g, '[url]'));
  process.exitCode = 1;
});
