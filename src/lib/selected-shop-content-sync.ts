export type ContentSyncColumn = { key: string; label?: string };
export type ContentSyncRow = Record<string, string>;
export type ContentSyncSelection = { r1: number; r2: number; c1: number; c2: number };
export type ContentSyncSnapshot = {
  fixedColumns: ContentSyncColumn[];
  rowsData: ContentSyncRow[];
  selection: ContentSyncSelection;
};

export function validateContentSyncSnapshot(value: ContentSyncSnapshot) {
  if (!value || !Array.isArray(value.fixedColumns) || !Array.isArray(value.rowsData) || !value.selection) {
    throw new Error('请选择要同步的表格内容');
  }
  const { r1, r2, c1, c2 } = value.selection;
  if (![r1, r2, c1, c2].every(Number.isInteger) || r1 < 0 || r2 < r1 || r2 >= value.rowsData.length ||
      c1 < 0 || c2 < c1 || c2 >= value.fixedColumns.length || r2 - r1 > 199 || c2 - c1 > 19) {
    throw new Error('只能同步内容列，不能同步每日完成记录；每次最多选择 200 行、20 列');
  }
  const keys = value.fixedColumns.map(column => column?.key);
  if (keys.some(key => typeof key !== 'string' || !key || ['__proto__', 'constructor', 'prototype'].includes(key)) ||
      new Set(keys).size !== keys.length) throw new Error('表格列信息无效');
  for (let row = r1; row <= r2; row++) {
    if (!value.rowsData[row] || typeof value.rowsData[row] !== 'object') throw new Error('表格行信息无效');
    for (let col = c1; col <= c2; col++) {
      const content = value.rowsData[row][keys[col]] ?? '';
      if (typeof content !== 'string' || content.length > 20000) throw new Error('选中内容无效或过长');
    }
  }
}

// Only content cells are patched. Dates, completion marks, colors, merges and owners remain untouched.
export function patchSelectedShopContent(snapshot: ContentSyncSnapshot, target: {
  fixed_columns: ContentSyncColumn[]; rows_data: ContentSyncRow[];
}): ContentSyncRow[] {
  validateContentSyncSnapshot(snapshot);
  const columns = target.fixed_columns;
  const rows = target.rows_data;
  if (!Array.isArray(columns) || !Array.isArray(rows) || rows.length !== snapshot.rowsData.length ||
      columns.length !== snapshot.fixedColumns.length ||
      columns.some((column, index) => column.key !== snapshot.fixedColumns[index].key)) {
    throw new Error('表格结构不同，已跳过，避免同步到错误的行列');
  }
  const { r1, r2, c1, c2 } = snapshot.selection;
  const selectedKeys = snapshot.fixedColumns.slice(c1, c2 + 1).map(column => column.key);
  const anchors = ['post', 'dimension', 'statement'].filter(key =>
    columns.some(column => column.key === key) && !selectedKeys.includes(key));
  const result = rows.map(row => ({ ...row }));
  for (let row = r1; row <= r2; row++) {
    if (!rows[row] || anchors.some(key => (rows[row][key] || '') !== (snapshot.rowsData[row][key] || ''))) {
      throw new Error('所选行的岗位、维度或陈述不对应，已跳过，避免覆盖店铺独立内容');
    }
    for (const key of selectedKeys) result[row][key] = snapshot.rowsData[row][key] ?? '';
  }
  return result;
}
