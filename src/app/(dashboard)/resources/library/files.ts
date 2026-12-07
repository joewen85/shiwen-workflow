
import { checkGrid, limits, type Grid } from '@/lib/resource-library';

export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function imagePreviews(image: File) {
  if (image.size > limits.image) throw new Error('单张图片不能超过 15 MB');
  if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(image.type)) {
    throw new Error('请选择 PNG、JPEG、GIF 或 WebP 图片');
  }
  const bitmap = await createImageBitmap(image);
  try {
    async function render(maxEdge: number, quality: number) {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('当前浏览器无法生成缩略图');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('无法生成图片缩略图')), 'image/jpeg', quality,
      ));
    }
    const thumbnail = await render(280, 0.8);
    const preview = await render(1280, 0.76);
    return { thumbnail, preview: preview.size <= limits.preview ? preview : await render(800, 0.65) };
  } finally {
    bitmap.close();
  }
}

// XLSX is ZIP-compressed. Reject oversized expanded workbooks before parsing.
function checkWorkbookSize(bytes: ArrayBuffer) {
  const view = new DataView(bytes);
  for (let index = view.byteLength - 22; index >= Math.max(0, view.byteLength - 65557); index--) {
    if (view.getUint32(index, true) !== 0x06054b50 || index + 22 + view.getUint16(index + 20, true) !== view.byteLength) continue;
    let position = view.getUint32(index + 16, true);
    let size = 0;
    const count = view.getUint16(index + 10, true);
    if (count > 128 || view.getUint16(index + 4, true) !== 0 || view.getUint16(index + 6, true) !== 0) break;
    for (let part = 0; part < count; part++) {
      if (position + 46 > index || view.getUint32(position, true) !== 0x02014b50) {
        throw new Error('Excel 文件的目录结构无效');
      }
      size += view.getUint32(position + 24, true);
      if (size > 16 * 1024 * 1024) throw new Error('Excel 解压后的内容超过 16 MB');
      position += 46 + view.getUint16(position + 28, true) + view.getUint16(position + 30, true) + view.getUint16(position + 32, true);
    }
    return;
  }
  throw new Error('无法识别 Excel 文件结构');
}

export async function importGrid(file: File): Promise<Grid> {
  if (file.size > limits.importFile) throw new Error('导入文件不能超过 4 MB');
  const csv = /\.csv$/i.test(file.name);
  if (!csv && !/\.xlsx$/i.test(file.name)) throw new Error('请选择 Excel（.xlsx）或 CSV 文件');
  const XLSX = await import('xlsx');
  const bytes = await file.arrayBuffer();
  if (!csv) checkWorkbookSize(bytes);
  const workbook = csv
    ? XLSX.read(new TextDecoder('utf-8', { fatal: true }).decode(bytes), { type: 'string', raw: true, sheetRows: limits.rows + 2 })
    : XLSX.read(bytes, { type: 'array', sheets: 0, sheetRows: limits.rows + 2, cellFormula: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet?.['!ref']) throw new Error('文件中没有可导入的数据');
  const range = XLSX.utils.decode_range(sheet['!fullref'] ?? sheet['!ref']);
  const width = range.e.c - range.s.c + 1;
  const height = range.e.r - range.s.r;
  if (width > limits.columns || height > limits.rows || width * height > limits.cells) {
    throw new Error('文件超过表格的行数、列数或单元格上限');
  }
  const values = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '', blankrows: true });
  const [head, ...rows] = values;
  return checkGrid({
    columns: Array.from({ length: width }, (_, index) => String(head?.[index] || '列 ' + (index + 1))),
    rows: rows.map(row => Array.from({ length: width }, (_, index) => String(row[index] ?? ''))),
  });
}

