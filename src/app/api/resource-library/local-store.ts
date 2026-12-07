import { usesPostgres } from '@/storage/database/backend';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { openLibraryDatabase } from '@/storage/resource-library/schema.mjs';
import { limits, type Entry, type Grid } from '@/lib/resource-library';
import { LibraryError } from './shared';

type Actor = { id: string; name: string };
type Kind = Entry['kind'];
type LocalEntry = Omit<Entry, 'tags' | 'parent'> & {
  tags: string; normalized_name: string; object_key: string | null; grid: string | null;
  trash_root: string | null; created_by: string; modified_by: string;
};
type SQLValue = string | number | null;
type Statement = {
  get(...args: SQLValue[]): unknown;
  all(...args: SQLValue[]): unknown[];
  run(...args: SQLValue[]): unknown;
};
type Database = { prepare(sql: string): Statement; exec(sql: string): void };
type Placement = 'error' | 'keep' | 'replace';
type Payload = {
  ids?: string[]; kind?: Kind; name?: string; parent_id?: string | null; conflict?: Placement;
  tags?: string[]; note?: string; version?: string; grid?: Grid;
  object_key?: string; media_type?: string; bytes?: number;
};
export type ListOptions = {
  parent: string | null; trash: boolean; all: boolean; folders: boolean; kind: 'image' | 'table';
  q: string | null; exact: boolean; tag: string | null; creator: string | null;
  dateField: 'created_at' | 'updated_at'; from: string | null; to: string | null;
  sort: 'name' | 'created_at' | 'updated_at'; asc: boolean; page: number;
};

let database: Database | undefined;

export function storageDirectory() {
  const root = process.env.RESOURCE_LIBRARY_STORAGE_DIR;
  if (!root && usesPostgres()) {
    const directory = resolve('.workflow-data', 'resource-library');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    return directory;
  }
  if (!root || !isAbsolute(root) || !existsSync(join(root, 'current', 'library.sqlite'))) {
    throw new LibraryError('资料库文件目录尚未就绪，请联系管理员', 503);
  }
  return join(root, 'current');
}

function store(): Database {
  if (!database) {
    const db = openLibraryDatabase(join(storageDirectory(), 'library.sqlite')) as Database;
    if (!process.env.RESOURCE_LIBRARY_STORAGE_DIR && usesPostgres()) {
      db.prepare("insert into library_settings(name,value) values ('ready','1') on conflict do nothing").run();
    }
    const initialized = db.prepare("select value from library_settings where name = 'ready'").get() as { value: string } | undefined;
    if (initialized?.value !== '1') throw new LibraryError('资料库尚未完成迁入', 503);
    database = db;
  }
  return database;
}

function get(id: string) {
  return store().prepare('select * from entries where id=?').get(id) as LocalEntry | undefined;
}

export function activeEntry(id: string) {
  const row = get(id);
  return row?.trash_root === null ? row : undefined;
}

function requireFolder(id: string | null) {
  if (id && activeEntry(id)?.kind !== 'folder') throw new LibraryError('文件夹不存在', 404);
}

export function listEntries(query: ListOptions) {
  const conditions: string[] = [];
  const args: SQLValue[] = [];
  const include = (sql: string, value: SQLValue) => { conditions.push(sql); args.push(value); };
  if (query.trash) {
    conditions.push('e.trash_root = e.id');
  } else {
    conditions.push("e.trash_root is null", query.folders ? "e.kind = 'folder'" : "(e.kind = 'folder' or e.kind = ?)");
    if (!query.folders) args.push(query.kind);
    if (!query.all) include('e.parent_id is ?', query.parent);
  }
  if (query.q) {
    include(query.exact ? 'e.normalized_name = ?' : 'instr(e.normalized_name,?) > 0', query.q.toLowerCase());
  }
  if (query.tag) include('exists (select 1 from json_each(e.tags) where value=?)', query.tag);
  if (query.creator) include('instr(lower(e.creator),lower(?)) > 0', query.creator);
  if (query.from) include('e.' + query.dateField + ' >= ?', query.from);
  if (query.to) include('e.' + query.dateField + ' < ?', query.to);
  const sort = query.sort === 'name' ? 'normalized_name' : query.sort;
  const rows = store().prepare(
    'select e.id,e.parent_id,p.name as parent_name,e.kind,e.name,e.tags,e.note,e.creator,e.modifier,e.created_at,e.updated_at,e.bytes,e.media_type,e.object_key ' +
    'from entries e left join entries p on p.id=e.parent_id where ' + conditions.join(' and ') +
    ' order by e.' + sort + (query.asc ? ' asc' : ' desc') + ', e.id limit ? offset ?',
  ).all(...args, limits.page + 1, query.page * limits.page) as (Omit<Entry, 'tags' | 'parent'> & {
    tags: string; parent_name: string | null; object_key: string | null;
  })[];
  const crumbs = query.parent && !query.trash ? ancestors(query.parent) : [];
  return {
    entries: rows.slice(0, limits.page).map(({ tags, parent_name, object_key, ...row }) => ({
      ...row, tags: JSON.parse(tags) as string[], parent: parent_name ? { name: parent_name } : null,
      hasFile: object_key !== null,
    })),
    more: rows.length > limits.page,
    crumbs,
  };
}

function ancestors(id: string) {
  requireFolder(id);
  return store().prepare(
    'with recursive trail(id,name,parent_id,depth) as (' +
    ' select id,name,parent_id,0 from entries where id=? union all ' +
    ' select e.id,e.name,e.parent_id,depth+1 from entries e join trail on trail.parent_id=e.id' +
    ') select id,name from trail order by depth desc',
  ).all(id) as { id: string; name: string }[];
}

function timestamp(prior?: string) {
  return new Date(Math.max(Date.now(), prior ? Date.parse(prior) + 1 : 0)).toISOString();
}

function transaction<T>(fn: () => T) {
  const db = store();
  db.exec('begin immediate');
  try {
    const result = fn();
    db.exec('commit');
    return result;
  } catch (error) {
    db.exec('rollback');
    throw error;
  }
}

function markTrash(id: string, actor: Actor) {
  const db = store();
  db.prepare(
    'with recursive tree(id) as (select ? union all select e.id from entries e join tree on e.parent_id=tree.id where e.trash_root is null) ' +
    'update entries set trash_root=?,modified_by=?,modifier=?,updated_at=? where id in (select id from tree)',
  ).run(id, id, actor.id, actor.name, timestamp(get(id)?.updated_at));
}

function resolveName(parentId: string | null, kind: Kind, name: string, strategy: Placement, actor: Actor, excluded: string[] = []) {
  const db = store();
  const source = name;
  const match = db.prepare("select id from entries where parent_id is ? and kind=? and normalized_name=? and trash_root is null and id<>?");
  for (let attempt = 2; ; attempt++) {
    const conflict = match.get(parentId, kind, name.toLowerCase(), excluded.length === 1 ? excluded[0] : '') as { id: string } | undefined;
    if (!conflict) return name;
    if (strategy === 'replace' && kind === 'image' && !excluded.includes(conflict.id)) {
      markTrash(conflict.id, actor);
      return name;
    }
    if (strategy !== 'keep') throw new LibraryError('目标文件夹已有同名资料', 409);
    name = source.slice(0, 137) + ' (' + attempt + ')';
  }
}

export function changeEntry(actor: Actor, action: string, payload: Payload) {
  return transaction(() => {
    const db = store();
    const target = payload.parent_id ?? null;
    if (action === 'create' || action === 'copy' || action === 'move') requireFolder(target);
    const ids = payload.ids ?? [];
    const rows = ids.map(get);
    if (action !== 'create' && (!rows.length || rows.some(row => !row || (action === 'restore' ? row.trash_root !== row.id : row.trash_root !== null)))) {
      throw new LibraryError('所选资料已变化，请刷新后重试', 409);
    }
    if (action === 'create' || action === 'copy') {
      const source = action === 'copy' ? rows[0] : undefined;
      if (source && source.kind !== 'table') throw new LibraryError('只能复制表格');
      const kind = source?.kind ?? payload.kind!;
      const name = resolveName(target, kind, payload.name!, payload.conflict ?? 'error', actor);
      const id = randomUUID();
      const at = timestamp();
      db.prepare(
        'insert into entries(id,parent_id,kind,name,normalized_name,tags,note,created_by,creator,modified_by,modifier,created_at,updated_at,grid,object_key,media_type,bytes) ' +
        'values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      ).run(id, target, kind, name, name.toLowerCase(), source?.tags ?? '[]', source?.note ?? '', actor.id, actor.name,
        actor.id, actor.name, at, at, source?.grid ?? (payload.grid ? JSON.stringify(payload.grid) : null),
        payload.object_key ?? null, payload.media_type ?? null, payload.bytes ?? null);
      return { id, updated_at: at };
    }

    const selected = rows as LocalEntry[];
    const items = action === 'trash' ? selected.filter(item => !item.parent_id ||
      !ancestors(item.parent_id).some(parent => ids.includes(parent.id))) : selected;
    for (const item of items) {
      const stamp = timestamp(item.updated_at);
      if (action === 'move') {
        if (target && ancestors(target).some(parent => parent.id === item.id)) throw new LibraryError('不能将文件夹移入自身或其子文件夹');
        const wanted = payload.name ?? item.name;
        const name = target === item.parent_id && wanted.toLowerCase() === item.normalized_name
          ? wanted : resolveName(target, item.kind, wanted, payload.conflict ?? 'error', actor, ids);
        db.prepare('update entries set parent_id=?,name=?,normalized_name=?,modified_by=?,modifier=?,updated_at=? where id=?')
          .run(target, name, name.toLowerCase(), actor.id, actor.name, stamp, item.id);
      } else if (action === 'trash') {
        if (!get(item.id)?.trash_root) markTrash(item.id, actor);
      } else if (action === 'restore') {
        const parent = item.parent_id && activeEntry(item.parent_id)?.kind === 'folder' ? item.parent_id : null;
        const name = resolveName(parent, item.kind, item.name, 'keep', actor);
        db.prepare(
          'update entries set trash_root=null, parent_id=case when id=? then ? else parent_id end, ' +
          'name=case when id=? then ? else name end, normalized_name=case when id=? then ? else normalized_name end, ' +
          'modified_by=?,modifier=?,updated_at=? where trash_root=?',
        ).run(item.id, parent, item.id, name, item.id, name.toLowerCase(), actor.id, actor.name, stamp, item.id);
      } else if (action === 'tags') {
        const tags = [...new Set([...(JSON.parse(item.tags) as string[]), ...(payload.tags ?? [])])].sort().slice(0, 30);
        db.prepare('update entries set tags=?,modified_by=?,modifier=?,updated_at=? where id=?')
          .run(JSON.stringify(tags), actor.id, actor.name, stamp, item.id);
      } else if (action === 'edit') {
        const name = resolveName(item.parent_id, item.kind, payload.name!, 'error', actor, [item.id]);
        db.prepare('update entries set name=?,normalized_name=?,tags=?,note=?,modified_by=?,modifier=?,updated_at=? where id=?')
          .run(name, name.toLowerCase(), JSON.stringify(payload.tags), payload.note!, actor.id, actor.name, stamp, item.id);
        return { id: item.id, updated_at: stamp };
      } else if (action === 'save') {
        if (item.kind !== 'table' || item.updated_at !== payload.version) {
          throw new LibraryError('表格已被更新，请保留当前修改并重新打开核对', 409);
        }
        db.prepare('update entries set grid=?,modified_by=?,modifier=?,updated_at=? where id=?')
          .run(JSON.stringify(payload.grid), actor.id, actor.name, stamp, item.id);
        return { id: item.id, updated_at: stamp };
      }
    }
    return {};
  });
}
