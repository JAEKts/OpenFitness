import { cbc, ecb } from '@noble/ciphers/aes.js';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js';

import { joinBytes, utf8 } from './bytes.ts';
import type { Lock } from './zip.ts';

/**
 * Locks a PDF with AES-256, the newest way there is (revision 6, from PDF 2.0). The file gets a random key, and
 * that key goes in the file locked with the password. ISO 32000-2 has all of it, in 7.6.4.
 */

const noStart = new Uint8Array(16);
const whole = { disablePadding: true };

/** Algorithm 2.B: turns a password into a key, in 64 rounds or a few more. */
function passwordKey(password: Uint8Array, salt: Uint8Array, user: Uint8Array): Uint8Array {
  let key: Uint8Array = sha256(joinBytes(password, salt, user));
  let last = 0;
  for (let round = 0; round < 64 || last > round - 32; round++) {
    const once = joinBytes(password, key, user);
    const text = joinBytes(...Array.from({ length: 64 }, () => once));
    const locked = cbc(key.slice(0, 16), key.slice(16, 32), whole).encrypt(text);
    const rest = locked.slice(0, 16).reduce((sum, byte) => sum + byte, 0) % 3;
    key = [sha256, sha384, sha512][rest]!(locked);
    last = locked.at(-1)!;
  }
  return key.slice(0, 32);
}

const hex = (bytes: Uint8Array) => `<${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}>`;

export type PdfLock = {
  /** What the file has to say about how it's locked. */
  entry: string;
  /** Locks a text or what's on a page. */
  seal: (data: Uint8Array) => Uint8Array;
};

export function lockPdf({ password, random }: Lock): PdfLock {
  const secret = utf8(password).slice(0, 127);
  const key = random(32);
  /** What shows that the password is right, and the key locked with it. */
  const lockKey = (user: Uint8Array) => {
    const [check, salt] = [random(8), random(8)];
    return {
      proof: joinBytes(passwordKey(secret, check, user), check, salt),
      key: cbc(passwordKey(secret, salt, user), noStart, whole).encrypt(key),
    };
  };
  const user = lockKey(new Uint8Array());
  // There's one password, so whoever opens the file may also print, copy and change it.
  const owner = lockKey(user.proof);
  const mayDo = -4;
  const permissions = ecb(key, whole).encrypt(
    joinBytes(new Uint8Array(new Int32Array([mayDo, -1]).buffer), utf8('Tadb'), random(4)),
  );
  return {
    entry:
      `<< /Filter /Standard /V 5 /R 6 /Length 256 /P ${mayDo} /EncryptMetadata true ` +
      '/CF << /StdCF << /CFM /AESV3 /AuthEvent /DocOpen /Length 32 >> >> /StmF /StdCF /StrF /StdCF ' +
      `/U ${hex(user.proof)} /UE ${hex(user.key)} /O ${hex(owner.proof)} /OE ${hex(owner.key)} /Perms ${hex(permissions)} >>`,
    seal: (data) => {
      const start = random(16);
      return joinBytes(start, cbc(key, start).encrypt(data));
    },
  };
}
