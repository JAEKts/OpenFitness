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

/** A JPEG as an address that an Image can show. */
export function pictureUri(jpeg: Uint8Array): string {
  let text = '';
  // In pieces of a multiple of three bytes, so that each of them comes out as whole letters
  for (let at = 0; at < jpeg.length; at += 8184) text += btoa(String.fromCharCode(...jpeg.subarray(at, at + 8184)));
  return `data:image/jpeg;base64,${text}`;
}

export const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

/**
 * The text that modules/shared-text packed up as letters and digits, to fit in an address. Empty for anything that
 * it didn't make.
 */
export function unpackText(data: string): string {
  try {
    const bytes = atob(
      data
        .replaceAll('-', '+')
        .replaceAll('_', '/')
        .padEnd(Math.ceil(data.length / 4) * 4, '='),
    );
    return decodeURIComponent(bytes.replace(/[^]/g, (byte) => `%${byte.charCodeAt(0).toString(16).padStart(2, '0')}`));
  } catch {
    return '';
  }
}

/**
 * What a password can have in it: letters, digits and signs that are the same on every keyboard, and that every
 * program turns into the same bytes. With an accent or a curly quote, a file could end up locked for good.
 */
export const isTypable = (password: string) => /^[ -~]*$/.test(password);
