/** `random(16)` gives 16 bytes that nobody can guess. */
export type Random = (length: number) => Uint8Array;

export function joinBytes(...parts: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

export const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

/**
 * What a password can have in it: letters, digits and signs that are the same on every keyboard, and that every
 * program turns into the same bytes. With an accent or a curly quote, a file could end up locked for good.
 */
export const isTypable = (password: string) => /^[ -~]*$/.test(password);
