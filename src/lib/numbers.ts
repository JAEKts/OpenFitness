/** The phone's own decimal mark, "." or ",". */
const decimalMark = (1.5).toLocaleString().replace(/\d/g, '') === ',' ? ',' : '.';

/**
 * Reads what someone typed. Both "2.5" and "2,5" work.
 * Returns null for an empty box, and undefined for anything that isn't a number yet.
 */
export function readNumber(text: string): number | null | undefined {
  const clean = text.trim().replace(',', '.');
  if (clean === '') return null;
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
  return Number(clean);
}

/** For showing: 1,842 or 82.4, with no trailing zeros. */
export function showNumber(value: number, decimals = 0): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: decimals });
}

/** For editing: no thousands separators, at most two decimals, and the phone's decimal mark. */
export function editNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(Math.round(value * 100) / 100).replace('.', decimalMark);
}

/** Digits fill a clock from the right, the way a microwave does: 130 is 1:30. */
export function readClock(text: string): number | null {
  const digits = text.replace(/\D/g, '').slice(-6);
  if (digits === '' || Number(digits) === 0) return null;
  const n = Number(digits);
  return Math.floor(n / 10000) * 3600 + (Math.floor(n / 100) % 100) * 60 + (n % 100);
}

/**
 * The same digits while they're being typed: 6, 61 and 615 look like 0:06, 0:61 and 6:15. Making a real time out
 * of the second one, 1:01, would turn the third one into 10:15.
 */
export function placeDigits(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(-6);
  if (digits === '') return '';
  const all = digits.padStart(3, '0');
  return [all.slice(0, -4), all.slice(-4, -2), all.slice(-2)].filter(Boolean).join(':');
}

/** 90 becomes 1:30, and 3725 becomes 1:02:05. */
export function showClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor(s / 60) % 60;
  return hours > 0 ? `${hours}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`;
}
