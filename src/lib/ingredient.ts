import { plain, singular } from './text.ts';

/** A line from a recipe's list, such as "1 (14.5 ounce) can diced tomatoes, drained". */
export type IngredientLine = {
  /** As it was written. */
  line: string;
  quantity: number | null;
  /** One of `weights` or `volumes`, or what's counted, such as "clove". Null for "2 eggs". */
  unit: string | null;
  size: Size | null;
  /** What all of it weighs, when the line says so itself. */
  grams: number | null;
  /** What it is, without how it's cut: "diced tomatoes". */
  name: string;
};
type Size = 'small' | 'medium' | 'large';

/** In grams. */
export const weights: Record<string, number> = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 };
/** In milliliters. */
export const volumes: Record<string, number> = {
  ...{ ml: 1, cl: 10, dl: 100, l: 1000, teaspoon: 4.92892, tablespoon: 14.78676, cup: 236.58816 },
  ...{ 'fl oz': 29.57352, pint: 473.17632, quart: 946.35264, gallon: 3785.41056, pinch: 0.3, dash: 0.6 },
};
const shortNames: Record<string, string> = {
  ...{ gram: 'g', gr: 'g', gramme: 'g', kilogram: 'kg', kilo: 'kg', ounce: 'oz', pound: 'lb' },
  ...{ milliliter: 'ml', millilitre: 'ml', cc: 'ml', liter: 'l', litre: 'l', deciliter: 'dl', centiliter: 'cl' },
  ...{ tsp: 'teaspoon', t: 'teaspoon', tbsp: 'tablespoon', tbs: 'tablespoon', tbl: 'tablespoon', c: 'cup' },
  ...{ 'fluid ounce': 'fl oz', floz: 'fl oz', pt: 'pint', qt: 'quart', gal: 'gallon', rib: 'stalk', tin: 'can' },
  ...{ pkg: 'package', packet: 'package', pack: 'package', 'to taste': 'pinch' },
};
/** What can be counted between the number and the food. */
const counted = new Set(
  (
    'clove can stick slice stalk head bunch sprig piece package jar bottle carton box bag container leaf ear fillet ' +
    'strip knob handful sheet cube wedge rasher block tub loaf scoop'
  ).split(' '),
);

/** The unit a word stands for, or null for any other word. A T is a tablespoon, and a t a teaspoon. */
export function unitOf(word: string): string | null {
  if (/^T$/.test(word)) return 'tablespoon';
  const bare = word.toLowerCase().replaceAll('.', '').trim();
  const one = bare in shortNames ? bare : /^(leaves|loaves)$/.test(bare) ? bare.slice(0, -3) + 'f' : singular(bare);
  const unit = shortNames[one] ?? (one === 'lbs' ? 'lb' : one);
  return unit in weights || unit in volumes || counted.has(unit) ? unit : null;
}

const fractions: Record<string, string> = {
  ...{ '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5' },
  ...{ '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' },
};
const inWords: Record<string, number> = {
  ...{ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12 },
  ...{ half: 0.5, quarter: 0.25 },
};

const number = String.raw`(?:\d+ \d+\/\d+|\d+\/\d+|\d*\.\d+|\d+)`;
/** "1 1/2" is 1.5. */
const valueOf = (text: string) =>
  text.split(' ').reduce((sum, part) => {
    const [top = '', bottom] = part.split('/');
    return sum + Number(top) / Number(bottom ?? 1);
  }, 0);

/** Says how something is cut or bought, and not what it is. */
const descriptions = new Set(
  (
    'fresh freshly chopped finely coarsely roughly thinly thickly minced diced sliced cubed grated shredded crushed ' +
    'peeled trimmed halved quartered torn beaten melted softened cooled chilled cold warm lukewarm boiling ripe organic ' +
    'boneless skinless bone in skin on packed lightly firmly heaping heaped level scant generous about approximately ' +
    'roughly good quality high plus more extra virgin kosher sea fine flaky coarse table unsalted salted plain ' +
    'all purpose large small medium big whole each of the a an rinsed drained divided optional thawed frozen cooked ' +
    'uncooked raw dry dried free range store bought homemade your favorite favourite any some couple handful'
  ).split(' '),
);
export const isDescription = (word: string) => descriptions.has(word);

/** Reads a line from the front: how much, then of what. */
export function readIngredient(line: string): IngredientLine {
  let rest = line
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (sign) => ` ${fractions[sign]}`)
    .replace(/[\u2044\u2215]/g, '/')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2') // a comma for the point, as in much of Europe
    .replace(/(\d)-(\d+\/\d)/g, '$1 $2') // 1-1/2
    .replace(/^[\s*•▢☐\-–]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    // "Juice of 2 limes" comes to so many limes' worth of lime juice.
    .replace(/^(?:the )?(?:freshly squeezed )?juice (?:of|from) (.*?)s?$/i, '$1 juice');
  const cut = (pattern: string, flags = 'i') => {
    const found = new RegExp(`^${pattern}`, flags).exec(rest);
    if (found) rest = rest.slice(found[0].length).trimStart();
    return found;
  };

  /** So much of a unit, right at the front: "2 cups", "400g". */
  function readAmount(): { quantity: number; unit: string | null } | null {
    const range = cut(`(${number}) ?(?:-|to|or) ?(${number})(?![\\d/])`);
    const single = range ? null : cut(`(${number})(?![\\d/])`);
    const word = range || single ? null : cut(`(a few|${Object.keys(inWords).join('|')})\\b(?: (?:a|an)\\b)?`);
    if (!range && !single && !word) return null;
    const quantity = range
      ? (valueOf(range[1]!) + valueOf(range[2]!)) / 2
      : single
        ? valueOf(single[1]!)
        : word![1]!.toLowerCase() === 'a few'
          ? 3
          : inWords[word![1]!.toLowerCase()]!;
    return { quantity: cut('dozen\\b') ? quantity * 12 : quantity, unit: readUnit() };
  }
  function readUnit(): string | null {
    const [, two] = /^-?((?:fluid|fl\.?) (?:ounces?|oz\.?))(?![a-z])/i.exec(rest) ?? [];
    const [, one] = /^-?([a-z]+\.?)(?![a-z])/i.exec(rest) ?? [];
    const unit = two ? 'fl oz' : one ? unitOf(one) : null;
    if (unit !== null)
      rest = rest
        .replace(/^-/, '')
        .slice((two ?? one)!.length)
        .replace(/^[-\s]+/, '');
    return unit;
  }
  const inGrams = ({ quantity, unit }: { quantity: number; unit: string | null }) =>
    unit !== null && unit in weights ? quantity * weights[unit]! : null;

  const first = readAmount();
  let quantity = first?.quantity ?? null;
  let unit = first?.unit ?? null;
  let grams: number | null = null;
  let size: Size | null = null;
  if (quantity !== null) {
    // "2 x 400 g cans", "one 28-ounce can", "1 (14.5 ounce) can": each of them weighs that much.
    const isEach = cut('[x×] ') !== null || new RegExp(`^\\(?${number}[- ]?[a-z]`, 'i').test(rest);
    if (unit === null && isEach) {
      const inside = cut('\\(') !== null;
      const each = readAmount();
      if (inside) cut('[^)]*\\)');
      const weight = each && inGrams(each);
      unit = readUnit();
      if (each && weight !== null) grams = weight * quantity;
      else if (each?.unit) [quantity, unit] = [quantity * each.quantity, each.unit];
    }
    // "1 cup plus 2 tablespoons", "200 g / 7 oz"
    if (cut('(?:plus|\\+|and) (?=\\d)')) {
      const more = readAmount();
      const table = unit !== null && unit in volumes ? volumes : weights;
      if (more?.unit && unit && unit in table && more.unit in table)
        quantity += (more.quantity * table[more.unit]!) / table[unit]!;
    } else if (cut('\\/ ?(?=\\d)')) readAmount();
    // "1 cup (120 g) flour", or "2 cans (15 oz each) beans"
    const [, about] = /\((?:about |approx\.? |~|or )?([^)]*)\)/i.exec(rest) ?? [];
    if (about !== undefined && grams === null && (unit === null || !(unit in weights))) {
      const all = rest;
      rest = about;
      const said = readAmount();
      const weight = said && inGrams(said);
      rest = all;
      if (weight) grams = unit === null || counted.has(unit) ? weight * quantity : weight;
    }
    const [, found] = /\b(small|medium|large)\b/i.exec(rest) ?? [];
    size = (found?.toLowerCase() as Size | undefined) ?? null;
    if (size !== null && unit === null) {
      // "1 large clove garlic"
      cut('(?:small|medium|large) ');
      unit = readUnit();
    }
  }
  let name = nameOf(rest);
  // "2 garlic cloves" is the same as "2 cloves garlic".
  const last = name.split(' ').at(-1)!;
  if (quantity !== null && unit === null && last !== name && counted.has(unitOf(last) ?? '')) {
    unit = unitOf(last);
    name = name.slice(0, -last.length).trim();
  }
  return { line: line.trim(), quantity, unit, size, grams, name };
}

/** What's left after the amount, down to the food itself. */
function nameOf(text: string): string {
  const bare = text
    .replace(/\([^)]*\)?/g, ' ')
    .replace(
      /\b(?:to taste|for (?:serving|garnish|the|frying|greasing|dusting|brushing)|as needed|at room temp).*/i,
      '',
    )
    .replace(/ - .*/, '')
    .replace(/^(?:of|a|an|the) /i, '');
  // "boneless, skinless chicken thighs" only says what it is after the comma.
  const pieces = bare.split(/[,;]/).map((piece) => piece.trim());
  const telling = pieces.findIndex((piece) =>
    plain(piece)
      .split(' ')
      .some((word) => word && !isDescription(word)),
  );
  return (pieces[Math.max(0, telling)] ?? '').replace(/\s+/g, ' ').trim();
}
