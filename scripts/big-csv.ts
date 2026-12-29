/** For files too big to hold in memory: USDA's list of packaged food is 3 GB once unzipped. */
import { closeSync, createReadStream, fstatSync, openSync, readSync } from 'node:fs';
import type { Readable } from 'node:stream';
import { createInflateRaw } from 'node:zlib';

/** One file from inside a zip on disk, unzipped as it's read. */
export function openInZip(path: string, wanted: string): Readable {
  const file = openSync(path, 'r');
  try {
    const read = (at: number, length: number) => {
      const bytes = Buffer.alloc(length);
      readSync(file, bytes, 0, length, at);
      return bytes;
    };
    const { size } = fstatSync(file);
    const tail = read(Math.max(0, size - 66_000), Math.min(size, 66_000));
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (end < 0) throw new Error('This is not a zip file. The download may have been cut short.');

    const directory = read(tail.readUInt32LE(end + 16), tail.readUInt32LE(end + 12));
    for (let at = 0, left = tail.readUInt16LE(end + 10); left > 0; left--) {
      const nameLength = directory.readUInt16LE(at + 28);
      const name = directory.toString('utf8', at + 46, at + 46 + nameLength);
      if (name.split('/').at(-1) === wanted && !name.startsWith('__MACOSX')) {
        const packed = directory.readUInt32LE(at + 20);
        const header = directory.readUInt32LE(at + 42);
        if (packed === 0xffffffff || header === 0xffffffff)
          throw new Error(`${wanted} is over 4 GB, which this can’t read.`);
        const local = read(header, 30);
        const start = header + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
        const raw = createReadStream(path, { start, end: start + packed - 1, highWaterMark: 1 << 20 });
        if (directory.readUInt16LE(at + 10) === 0) return raw;
        const unpacked = createInflateRaw({ chunkSize: 1 << 20 });
        raw.on('error', (error) => unpacked.destroy(error));
        return raw.pipe(unpacked);
      }
      at += 46 + nameLength + directory.readUInt16LE(at + 30) + directory.readUInt16LE(at + 32);
    }
    throw new Error(`There is no ${wanted} in this zip.`);
  } finally {
    closeSync(file);
  }
}

const quote = 0x22;
const comma = 0x2c;
const newline = 0x0a;
const back = 0x0d;

/** Calls `each` with the columns asked for, in that order, for every row of a CSV file. */
export async function eachRow(source: AsyncIterable<Buffer>, columns: string[], each: (row: string[]) => void) {
  let left = Buffer.alloc(0);
  /** For every column in the file, where it goes in the row that's passed on. */
  let places: number[] | null = null;
  const starts: number[] = [];
  const ends: number[] = [];

  function pass(data: Buffer) {
    const value = (i: number) => {
      let [start, end] = [starts[i]!, ends[i]!];
      if (data[start] !== quote) return data.toString('utf8', start, end);
      start++;
      if (data[end - 1] === quote) end--;
      const text = data.toString('utf8', start, end);
      return text.includes('""') ? text.replaceAll('""', '"') : text;
    };
    if (places === null) {
      const names = starts.map((_, i) => value(i).replace(/^\uFEFF"?|"$/g, ''));
      places = names.map((name) => columns.indexOf(name));
      const missing = columns.filter((column) => !names.includes(column));
      if (missing.length > 0)
        throw new Error(`Missing columns: ${missing.join(', ')}. The file has: ${names.join(', ')}`);
      return;
    }
    const row = new Array<string>(columns.length).fill('');
    for (let i = 0; i < starts.length; i++) {
      const place = places[i] ?? -1;
      if (place >= 0) row[place] = value(i);
    }
    each(row);
  }

  /** Passes on every complete row, and returns where the last, unfinished one starts. */
  function scan(data: Buffer, isLast: boolean): number {
    let row = 0;
    let field = 0;
    let quoted = false;
    starts.length = ends.length = 0;
    for (let at = 0; at < data.length; at++) {
      const byte = data[at];
      if (byte === quote) quoted = !quoted;
      else if (!quoted && (byte === comma || byte === newline)) {
        starts.push(field);
        ends.push(byte === newline && at > field && data[at - 1] === back ? at - 1 : at);
        field = at + 1;
        if (byte === newline) {
          if (starts.length > 1 || ends[0]! > starts[0]!) pass(data);
          starts.length = ends.length = 0;
          row = at + 1;
        }
      }
    }
    if (isLast && row < data.length) {
      starts.push(field);
      ends.push(data.length);
      pass(data);
      row = data.length;
    }
    return row;
  }

  for await (const chunk of source) {
    const data = left.length > 0 ? Buffer.concat([left, chunk]) : chunk;
    left = Buffer.from(data.subarray(scan(data, false)));
  }
  scan(left, true);
}
