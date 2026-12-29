const fractions: [number, string][] = [
  [1 / 8, '1/8'],
  [1 / 6, '1/6'],
  [1 / 5, '1/5'],
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [3 / 8, '3/8'],
  [2 / 5, '2/5'],
  [1 / 2, '1/2'],
  [3 / 5, '3/5'],
  [2 / 3, '2/3'],
  [3 / 4, '3/4'],
  [4 / 5, '4/5'],
];

/** 0.333 becomes "1/3" and 1.5 becomes "1 1/2". Others, such as 5.3, stay. */
function asFraction(text: string): string {
  const value = Number(text);
  const whole = Math.floor(value);
  const rest = value - whole;
  if (rest < 0.005) return String(whole);
  const near = fractions.find(([size]) => Math.abs(size - rest) < 0.008)?.[1];
  if (near === undefined) return String(value);
  return whole === 0 ? near : `${whole} ${near}`;
}

/**
 * What one serving is called on the label: "0.25 PIZZA" becomes "1/4 pizza" and "8 OZA" becomes
 * "8 fl oz". Null when it only repeats the weight, or says nothing.
 */
export function servingName(text: string): string | null {
  const name = text
    .replace(/\s*\|.*$/s, '') // "5 SPEARS | ABOUT"
    .replace(/\bper serving\b/gi, '')
    .replace(/\([^()]*\)/g, ' ') // the weight in brackets, which has its own column
    .replace(/[()"\t®™]/g, ' ')
    .toLowerCase()
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/\bonz\b|\bounces?\b|\boz\.(?=\s|$)/g, 'oz')
    .replace(/\boza\b|\bfl\.? ?oz\b\.?|\bfluid oz\b/g, 'fl oz')
    .replace(/\b(teasp|tsps?)\b\.?/g, 'tsp')
    .replace(/\b(tbsps?|tbs)\b\.?/g, 'tbsp')
    .replace(/\bcups?\b/g, 'cup')
    .replace(/^\s*about\s+/, '')
    .replace(/[\s,]+(makes|one serving|servings per)\b.*$/, '')
    // Ounces and weights read better as decimals.
    .replace(
      /(^|\s)(\d*\.\d+)(?=\s+(?!oz|fl|g\b|ml)|$)/g,
      (_, before: string, number: string) => before + asFraction(number),
    )
    .replace(/(^|\s)\./g, '$10.')
    .replace(/\s+/g, ' ')
    .replace(/[\s,.;:/-]+$/, '')
    .trim();
  if (!/^\d/.test(name) || !/[a-z]/.test(name)) return null;
  // "30 GRM" and "240 ml" are the size itself.
  if (/^[\d./ ]+(g|gm|grm|grams?|ml?|mlt|milliliters?|serving|servings|unit|units)$/.test(name)) return null;
  const cups = /^((?:\d+ )?\d+\/\d+|1) cup\b/.test(name) || !/^[\d./ ]+ cup\b/.test(name);
  const spelled = cups ? name : name.replace(/ cup\b/, ' cups');
  return spelled.length <= 40 ? spelled : spelled.slice(0, spelled.lastIndexOf(' ', 40)).replace(/[\s,(&-]+$/, '');
}
