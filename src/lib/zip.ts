import { ecb } from '@noble/ciphers/aes.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { deflateSync } from 'fflate';

import { joinBytes, type Random, utf8 } from './bytes.ts';

/** With a password, each file in it is locked with AES-256 the way WinZip does it, which 7-Zip and others open. */
export type Lock = { password: string; random: Random };

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(data: Uint8Array): number {
  let crc = -1;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return ~crc >>> 0;
}

/** Numbers of 2 or 4 bytes one after the other, the smallest byte first. */
function numbers(...fields: [size: 2 | 4, value: number][]): Uint8Array {
  const bytes = fields.flatMap(([size, value]) => Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 0xff));
  return Uint8Array.from(bytes);
}

/** AES in counter mode, with the counter's smallest byte first and starting at 1. That's how WinZip counts. */
function aesCounter(key: Uint8Array, data: Uint8Array): Uint8Array {
  const counters = new Uint8Array(Math.ceil(data.length / 16) * 16);
  const view = new DataView(counters.buffer);
  for (let at = 0; at < counters.length; at += 16) view.setUint32(at, at / 16 + 1, true);
  const pad = ecb(key, { disablePadding: true }).encrypt(counters);
  return data.map((byte, i) => byte ^ pad[i]!);
}

/** Salt, two bytes that show whether a password is right, the data, and a seal that shows whether it was changed. */
function lockData(data: Uint8Array, { password, random }: Lock): Uint8Array {
  const salt = random(16);
  const keys = pbkdf2(sha1, utf8(password), salt, { c: 1000, dkLen: 66 });
  const locked = data.length > 0 ? aesCounter(keys.slice(0, 32), data) : data;
  return joinBytes(salt, keys.slice(64), locked, hmac(sha1, keys.slice(32, 64), locked).slice(0, 10));
}

const isLockedMethod = 99;
const deflated = 8;

export function makeZip(files: Record<string, Uint8Array>, made: Date, lock?: Lock): Uint8Array {
  const time = (made.getHours() << 11) | (made.getMinutes() << 5) | (made.getSeconds() >> 1);
  const date = ((made.getFullYear() - 1980) << 9) | ((made.getMonth() + 1) << 5) | made.getDate();
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let at = 0;
  for (const [title, data] of Object.entries(files)) {
    const name = utf8(title);
    const packed = deflateSync(data);
    const content = lock ? lockData(packed, lock) : packed;
    // Says how it's locked (version 2 of WinZip's way, 256 bits) and that what's inside is deflated.
    const more = lock
      ? joinBytes(numbers([2, 0x9901], [2, 7], [2, 2]), utf8('AE'), Uint8Array.of(3, deflated, 0))
      : new Uint8Array();
    const about = numbers(
      [2, lock ? 51 : 20], // the version of the format that a program has to know
      [2, 0x0800 | (lock ? 1 : 0)], // names are UTF-8
      [2, lock ? isLockedMethod : deflated],
      [2, time],
      [2, date],
      [4, lock ? 0 : crc32(data)], // the seal does this job, and a checksum would give something away
      [4, content.length],
      [4, data.length],
      [2, name.length],
      [2, more.length],
    );
    const entry = joinBytes(numbers([4, 0x04034b50]), about, name, more, content);
    index.push(
      numbers([4, 0x02014b50], [2, lock ? 51 : 20]),
      about,
      numbers([2, 0], [2, 0], [2, 0], [4, 0], [4, at]),
      name,
      more,
    );
    parts.push(entry);
    at += entry.length;
  }
  const directory = joinBytes(...index);
  const count = Object.keys(files).length;
  const end = numbers([4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, directory.length], [4, at], [2, 0]);
  return joinBytes(...parts, directory, end);
}
