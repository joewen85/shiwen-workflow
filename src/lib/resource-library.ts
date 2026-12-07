
export const limits = {
  image: 15 * 1024 * 1024,
  presentation: 20 * 1024 * 1024,
  nasDocument: 150 * 1024 * 1024,
  thumbnail: 128 * 1024,
  preview: 512 * 1024,
  uploadCount: 10,
  zipBytes: 32 * 1024 * 1024,
  zipCount: 10,
  importFile: 4 * 1024 * 1024,
  gridBytes: 2 * 1024 * 1024,
  rows: 2000,
  columns: 50,
  cells: 50000,
  cellLength: 2000,
  page: 24,
} as const;

export const presentationTypes = {
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

export function isPresentation(type: string | null) {
  return type === presentationTypes.ppt || type === presentationTypes.pptx;
}

export const spreadsheetTypes = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
} as const;

export function isSpreadsheet(type: string | null) {
  return type === spreadsheetTypes.xlsx || type === spreadsheetTypes.xls || type === spreadsheetTypes.csv;
}

export function isLibraryDocument(type: string | null) {
  return isPresentation(type) || isSpreadsheet(type);
}

export type Grid = { columns: string[]; rows: string[][] };
export type Entry = {
  id: string;
  parent_id: string | null;
  parent: { name: string } | null;
  kind: 'folder' | 'image' | 'table';
  name: string;
  tags: string[];
  note: string;
  creator: string;
  modifier: string;
  created_at: string;
  updated_at: string;
  bytes: number | null;
  media_type: string | null;
  thumbnail?: string;
};
export type Access = { create: boolean; edit: boolean; download: boolean; delete: boolean };

export function checkGrid(grid: Grid) {
  if (grid.columns.length < 1 || grid.columns.length > limits.columns ||
      grid.rows.length > limits.rows || grid.rows.length * grid.columns.length > limits.cells) {
    throw new Error('表格最多 2,000 行、50 列，且最多 50,000 个单元格');
  }
  if (grid.columns.some(cell => cell.length > limits.cellLength) ||
      grid.rows.some(row => row.length !== grid.columns.length || row.some(cell => cell.length > limits.cellLength))) {
    throw new Error('表格行列不一致，或单元格超过 2,000 个字符');
  }
  if (new TextEncoder().encode(JSON.stringify(grid)).length > limits.gridBytes) {
    throw new Error('表格数据超过 2 MB');
  }
  return grid;
}

export function pasteGrid(grid: Grid, cells: string[][], rowIndex: number, columnIndex: number, rowOrder?: number[]) {
  const width = Math.max(grid.columns.length, columnIndex + Math.max(0, ...cells.map(row => row.length)));
  const targetRows = cells.map((_, offset) => {
    const position = rowIndex + offset;
    return rowOrder ? rowOrder[position] ?? grid.rows.length + Math.max(0, position - rowOrder.length) : position;
  });
  const height = Math.max(grid.rows.length, ...targetRows.map(index => index + 1));
  if (width > limits.columns || height > limits.rows || width * height > limits.cells) {
    throw new Error('粘贴后表格超过行数、列数或单元格上限');
  }
  const pasted = new Map(targetRows.map((target, index) => [target, cells[index]]));
  return checkGrid({
    columns: Array.from({ length: width }, (_, col) => grid.columns[col] ?? '列 ' + (col + 1)),
    rows: Array.from({ length: height }, (_, row) => Array.from({ length: width }, (_, col) =>
      pasted.get(row)?.[col - columnIndex] ?? grid.rows[row]?.[col] ?? '',
    )),
  });
}

export function formatClipboardGrid(rows: string[][]) {
  return rows.map(row => row.map(cell =>
    !cell || /["\r\n\t]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell,
  ).join('\t')).join('\r\n');
}

export function parseClipboardGrid(text: string) {
  if (text.length > limits.gridBytes) throw new Error('粘贴内容超过 2 MB');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let atStart = true;
  function pushCell() {
    row.push(cell);
    if (row.length > limits.columns) throw new Error('一次最多粘贴 50 列');
    cell = '';
    atStart = true;
  }
  function pushRow() {
    pushCell();
    rows.push(row);
    if (rows.length > limits.rows) throw new Error('一次最多粘贴 2,000 行');
    row = [];
  }
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (inQuotes) {
      if (character !== '"') cell += character;
      else if (text[index + 1] === '"') { cell += '"'; index++; }
      else inQuotes = false;
    } else if (character === '"' && atStart) {
      inQuotes = true;
      atStart = false;
    } else if (character === '\t') pushCell();
    else if (character === '\n' || character === '\r') {
      pushRow();
      if (character === '\r' && text[index + 1] === '\n') index++;
    } else {
      cell += character;
      atStart = false;
    }
    if (cell.length > limits.cellLength) throw new Error('单元格最多 2,000 个字符');
  }
  if (inQuotes) throw new Error('粘贴内容含有未闭合的引号');
  if (row.length || cell || !atStart) pushRow();
  return rows;
}