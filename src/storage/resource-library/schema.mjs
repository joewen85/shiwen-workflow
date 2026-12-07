const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

export function openLibraryDatabase(filename) {
  const db = new DatabaseSync(filename);
  db.exec([
    'PRAGMA journal_mode = WAL;',
    'PRAGMA synchronous = FULL;',
    'PRAGMA foreign_keys = ON;',
    'PRAGMA busy_timeout = 1000;',
    'CREATE TABLE IF NOT EXISTS entries (',
    "  id TEXT PRIMARY KEY, parent_id TEXT REFERENCES entries(id) DEFERRABLE INITIALLY DEFERRED,",
    "  kind TEXT NOT NULL CHECK (kind IN ('folder','image','table')),",
    "  name TEXT NOT NULL, normalized_name TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '',",
    '  created_by TEXT NOT NULL, creator TEXT NOT NULL, modified_by TEXT NOT NULL, modifier TEXT NOT NULL,',
    '  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,',
    '  trash_root TEXT REFERENCES entries(id) DEFERRABLE INITIALLY DEFERRED,',
    '  grid TEXT, object_key TEXT, media_type TEXT, bytes INTEGER,',
    "  CHECK ((kind = 'table') = (grid IS NOT NULL)),",
    "  CHECK (CASE WHEN kind = 'image' THEN object_key IS NOT NULL AND media_type IS NOT NULL AND coalesce(bytes,0) > 0",
    '         ELSE object_key IS NULL AND media_type IS NULL AND bytes IS NULL END)',
    ');',
    "CREATE UNIQUE INDEX IF NOT EXISTS names_in_folder ON entries(coalesce(parent_id,''),kind,normalized_name) WHERE trash_root IS NULL;",
    'CREATE INDEX IF NOT EXISTS entries_parent ON entries(parent_id);',
    'CREATE INDEX IF NOT EXISTS entries_updated ON entries(updated_at,id) WHERE trash_root IS NULL;',
    'CREATE INDEX IF NOT EXISTS entries_trash ON entries(trash_root) WHERE trash_root IS NOT NULL;',
    'CREATE TABLE IF NOT EXISTS library_settings (name TEXT PRIMARY KEY,value TEXT NOT NULL);',
  ].join('\n'));
  return db;
}
