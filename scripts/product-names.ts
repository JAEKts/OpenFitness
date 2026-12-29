/** Turns USDA's shorthand for packaged food into words you'd find on the shelf. */
import { plain } from '../src/lib/text.ts';

const small = new Set('a an and at by for from in of on or the to with'.split(' '));

/** The ones that are always in capitals. */
const initials = /\b(bbq|blt|dha|epa|gmo|ipa|mct|msg|pb|usa|usda)\b/gi;

/**
 * "BOB'S RED MILL" becomes "Bob's Red Mill". When a name is mostly in small letters, only the words
 * that shout are toned down: "EGG BEATERS Florentine" becomes "Egg Beaters Florentine".
 */
export function titleCase(text: string): string {
  const letters = text.replace(/\P{L}/gu, '');
  if (letters.replace(/\p{Lu}/gu, '').length > letters.length * 0.3) {
    if (!/\p{Lu}{4}/u.test(text)) return text;
    return text
      .replace(
        /(?<![\p{L}'’])\p{Lu}[\p{Lu}'’]{2,}(?![\p{L}'’])/gu,
        (word) => word.charAt(0) + word.slice(1).toLowerCase(),
      )
      .replace(initials, (word) => word.toUpperCase());
  }
  return text
    .toLowerCase()
    .replace(/(^|[\s\-/(&+.,])(\p{L}[\p{L}'’]*)/gu, (_, before: string, word: string, at: number) => {
      const keep = at > 0 && before === ' ' && small.has(word);
      return before + (keep ? word : word.charAt(0).toUpperCase() + word.slice(1));
    })
    .replace(/(\d ?)(Fl Oz|Oz|Lbs?|Ct|G|Ml)\b/g, (_, number: string, unit: string) => number + unit.toLowerCase())
    .replace(initials, (word) => word.toUpperCase());
}

const longest = 80;

/**
 * "MIDDLESWARTH, POTATO CHIPS, SOUR CREAM & ONION, SOUR CREAM & ONION" from Middleswarth becomes
 * "Potato Chips, Sour Cream & Onion". The brand has its own column, and USDA repeats the flavor.
 */
export function productName(description: string, brand: string | null): string {
  const parts = description
    .replace(/\s+/g, ' ')
    .replace(/(\p{L})- (?=\p{L})/gu, '$1-') // "ULTRA- FILTERED"
    .split(/,\s+/)
    .map((part) => part.replace(/^[\s.,;]+|[\s,;]+$/g, ''))
    .filter(Boolean);
  const maker = brand === null ? '' : plain(brand);
  const kept: string[] = [];
  parts.forEach((part, i) => {
    const words = plain(part);
    if (words === '') return;
    if (i === 0 && words === maker && parts.length > 1) return;
    if (` ${plain(kept.join(' '))} `.includes(` ${words} `)) return;
    kept.push(part);
  });
  const name = titleCase(kept.join(', ') || description.trim());
  if (name.length <= longest) return name;
  return name.slice(0, name.lastIndexOf(' ', longest)).replace(/[\s,&-]+$/, '');
}

const unknown = /^(not a branded item|unbranded|no brand|none|n\/a|unknown)$/i;
const company =
  /[,\s]+(inc|incorporated|llc|l\.l\.c|ltd|limited|co|corp|corporation|company|companies|usa|us|lp|plc|sales inc)\.?$/i;

/** The brand on the pack, or else who makes it: "The Coca-Cola Company-0049000000016" is "Coca-Cola". */
export function brandName(brand: string, owner: string): string | null {
  const own = brand.replace(/\s+/g, ' ').trim();
  if (own !== '' && !unknown.test(own)) return titleCase(own);
  let maker = owner
    .replace(/-\d{6,}$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (company.test(maker)) maker = maker.replace(/^the /i, '');
  for (let i = 0; i < 4; i++) maker = maker.replace(company, '');
  return maker === '' || unknown.test(maker) ? null : titleCase(maker);
}
