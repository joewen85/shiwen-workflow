import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { presentationTypes, spreadsheetTypes } from '@/lib/resource-library';

const oleHeader = Buffer.from('d0cf11e0a1b11ae1', 'hex');
const oleName = Buffer.from('PowerPoint Document', 'utf16le');

function zipDirectory(tail: Buffer, size: number) {
  for (let end = tail.length - 22; end >= 0; end--) {
    if (tail.readUInt32LE(end) !== 0x06054b50 || end + 22 + tail.readUInt16LE(end + 20) !== tail.length) continue;
    const count = tail.readUInt16LE(end + 10);
    const length = tail.readUInt32LE(end + 12);
    const offset = tail.readUInt32LE(end + 16);
    if (tail.readUInt16LE(end + 4) || tail.readUInt16LE(end + 6) ||
        offset + length > size - tail.length + end || length > 8 * 1024 * 1024) return null;
    return { offset, length, count };
  }
  return null;
}

function hasPackageFiles(directory: Buffer, count: number, document: string) {
  let offset = 0;
  let found = false;
  let types = false;
  for (let index = 0; index < count; index++) {
    if (offset + 46 > directory.length || directory.readUInt32LE(offset) !== 0x02014b50) return false;
    const nameStart = offset + 46;
    const nameEnd = nameStart + directory.readUInt16LE(offset + 28);
    if (nameEnd > directory.length) return false;
    const name = directory.toString('utf8', nameStart, nameEnd);
    if (name === document) found = true;
    if (name === '[Content_Types].xml') types = true;
    offset = nameEnd + directory.readUInt16LE(offset + 30) + directory.readUInt16LE(offset + 32);
  }
  return found && types;
}

export function presentationMediaType(filename: string, bytes: Buffer) {
  if (/\.pptx$/i.test(filename) && bytes.length >= 22 && bytes.readUInt32LE(0) === 0x04034b50) {
    const directory = zipDirectory(bytes.subarray(Math.max(0, bytes.length - 65557)), bytes.length);
    if (directory && hasPackageFiles(bytes.subarray(directory.offset, directory.offset + directory.length), directory.count, 'ppt/presentation.xml')) return presentationTypes.pptx;
  }
  if (/\.ppt$/i.test(filename) && bytes.subarray(0, 8).equals(oleHeader) && bytes.includes(oleName)) return presentationTypes.ppt;
  return null;
}

export async function attachmentFileMediaType(filename: string, file: string, size: number) {
  const extension = filename.split('.').at(-1)?.toLowerCase();
  const ox = extension === 'pptx' ? { path: 'ppt/presentation.xml', mime: presentationTypes.pptx } :
    extension === 'xlsx' ? { path: 'xl/workbook.xml', mime: spreadsheetTypes.xlsx } : null;
  const handle = await open(file, 'r');
  const header = Buffer.alloc(Math.min(1024, size));
  try {
    if (!header.length || (await handle.read(header, 0, header.length, 0)).bytesRead !== header.length) return null;
    if (extension === 'csv') {
      const utf16 = header.subarray(0, 2).equals(Buffer.from([0xff, 0xfe])) ||
        header.subarray(0, 2).equals(Buffer.from([0xfe, 0xff]));
      return utf16 || !header.includes(0) ? spreadsheetTypes.csv : null;
    }
    if (ox && header.length >= 4 && header.readUInt32LE(0) === 0x04034b50) {
      const tail = Buffer.alloc(Math.min(65557, size));
      if ((await handle.read(tail, 0, tail.length, size - tail.length)).bytesRead !== tail.length) return null;
      const directory = zipDirectory(tail, size);
      if (!directory) return null;
      const central = Buffer.alloc(directory.length);
      if ((await handle.read(central, 0, central.length, directory.offset)).bytesRead !== central.length) return null;
      return hasPackageFiles(central, directory.count, ox.path) ? ox.mime : null;
    }
    if ((extension !== 'ppt' && extension !== 'xls') || !header.subarray(0, 8).equals(oleHeader)) return null;
  } finally {
    await handle.close();
  }

  const names = extension === 'xls' ? ['Workbook', 'Book'].map(value => Buffer.from(value + '\0', 'utf16le')) : [oleName];
  const overlap = Math.max(...names.map(name => name.length)) - 1;
  let suffix = Buffer.alloc(0);
  for await (const chunk of createReadStream(file)) {
    const bytes = Buffer.concat([suffix, chunk as Buffer]);
    if (names.some(name => bytes.includes(name))) return extension === 'xls' ? spreadsheetTypes.xls : presentationTypes.ppt;
    suffix = bytes.subarray(Math.max(0, bytes.length - overlap));
  }
  return null;
}
