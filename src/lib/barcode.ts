/**
 * Food carries 12 digits in the US (UPC-A), 13 in the rest of the world (EAN-13), and 8 on small packs:
 * either EAN-8, or UPC-E, which is a 12-digit one with its zeros squeezed out. The last digit checks
 * the others.
 *
 * In the app a barcode is always 13 digits, with a zero in front of a US one. Only EAN-8 keeps its 8.
 */

/** Counting from the right, every second digit counts three times. */
function isValid(code: string): boolean {
  const sum = [...code].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 === 1 ? 3 : 1), 0);
  return sum % 10 === 0;
}

/** The 12 digits behind a UPC-E: "04252614" is "042100005264". */
function expand(code: string): string {
  const [system, a, b, c, d, e, last, check] = code;
  const middle =
    last! < '3'
      ? `${a}${b}${last}0000${c}${d}${e}`
      : last === '3'
        ? `${a}${b}${c}00000${d}${e}`
        : last === '4'
          ? `${a}${b}${c}${d}00000${e}`
          : `${a}${b}${c}${d}${e}0000${last}`;
  return `${system}${middle}${check}`;
}

/** What a camera read or someone typed. Null when the digits can't be a barcode, such as after a typo. */
export function readBarcode(text: string): string | null {
  const digits = text.replace(/\D/g, '');
  if (digits.length === 8) {
    const long = /^[01]/.test(digits) ? expand(digits) : '';
    if (long !== '' && isValid(long)) return `0${long}`;
    return isValid(digits) ? digits : null;
  }
  if (digits.length !== 12 && digits.length !== 13) return null;
  return isValid(digits) ? digits.padStart(13, '0') : null;
}

/** Grouped the way it's printed: "0 42100 00526 4". */
export function showBarcode(barcode: string): string {
  if (barcode.length === 8) return `${barcode.slice(0, 4)} ${barcode.slice(4)}`;
  if (!barcode.startsWith('0')) return `${barcode[0]} ${barcode.slice(1, 7)} ${barcode.slice(7)}`;
  return `${barcode[1]} ${barcode.slice(2, 7)} ${barcode.slice(7, 12)} ${barcode[12]}`;
}

/**
 * Whether a store made the number up, for something it weighs and packs itself, such as meat or
 * cheese. The weight or price is part of it, so every pack has a different one.
 */
export const isStoreMade = (barcode: string) => /^(02|2)\d{11,}$/.test(barcode);

/** The first two or three digits of barcodes given out in Europe, Australia and New Zealand. */
const withoutFiber =
  /^(3[0-7]|380|383|385|387|389|4[0-4]|47[457]|48[1245]|50|5[24]0|5[24]9|53[0159]|54|560|569|57|59[049]|64|70|73|76|8[0-4]|858|859|87|9[0-134])/;

/** Labels there print carbohydrate without the fiber. In the US and most other places it's included. */
export const carbsLeaveOutFiber = (barcode: string) => withoutFiber.test(barcode);
