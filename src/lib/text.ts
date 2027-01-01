/** "shoulders, triceps" becomes "shoulders and triceps". */
export const withAnd = (list: string) => list.replace(/, ([^,]*)$/, ' and $1');

/** Without what's in brackets at the end: "Bench Press (Barbell)" is "Bench Press". */
export const shortName = (name: string) => name.replace(/ \([^()]*\)$/, '');

/** Keeps something short on one line: "300 × 6" doesn't get broken up before the ×. */
export const unbroken = (text: string) => text.replaceAll(' ', '\u00a0');

/** A date can end a line after "Sat," but not between the month and the day: "Sat, Dec 26". */
export const unbrokenDate = (text: string) => text.replaceAll(/ (?=\d)/g, '\u00a0');

/** The first few of a list, and how many more there are: "Egg, Banana and 3 more". */
export function firstFew(names: string[], most = 2): string {
  const more = names.length - most;
  if (more <= 0) return names.join(', ');
  return `${names.slice(0, most).join(', ')} ${unbroken(`and ${more} more`)}`;
}

/** About how wide something is, as a share of its text size. Good enough to tell whether two things fit side by side. */
export const roughWidth = (text: string) =>
  [...text].reduce(
    (sum, letter) => sum + (/[\s.,:;'’()/|ijlt1]/.test(letter) ? 0.32 : /[mwMW%]/.test(letter) ? 0.88 : 0.58),
    0,
  );

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Punctuation and symbols, but no letters: other alphabets have to stay searchable. */
const punctuation = /[\s!-/:-@[-`{-~\u00a0-\u00bf\u00d7\u00f7\u2000-\u214f]+/g;

/** Lower case, no accents, punctuation as spaces: "Crème fraîche, 30%" becomes "creme fraiche 30". */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(punctuation, ' ')
    .trim();
}

/** What someone looks for, word by word. Where it's sold doesn't help: "costco food court hot dog". */
export const searchWords = (text: string) =>
  plain(text)
    .replace(/\bfood court\b/g, '')
    .split(' ')
    .filter(Boolean);

const nicknames: Record<string, string> = {
  glizzy: 'hot dog',
  glizzies: 'hot dogs',
  hotdog: 'hot dog',
  hotdogs: 'hot dogs',
  pbj: 'peanut butter jelly',
};
/** What a store calls its own brand, which is all that's on the pack. */
const storeBrands: Record<string, string> = { costco: 'kirkland', walmart: 'great value' };

/** What a list of packages would call it: "costco glizzy" is a Kirkland hot dog. */
export const asPacked = (text: string, isStoreListed = false) =>
  searchWords(text)
    .map((word) => nicknames[word] ?? (isStoreListed ? undefined : storeBrands[word]) ?? word)
    .join(' ');

const isPlural = (word: string) => word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word);

/** These only lose their s: cookies → cookie, unlike berries, and quiches → quiche, unlike peaches. */
const onlyTheS = /^((blond|brown|cook|hoag|p|slush|smooth|vegg)ies|(brioch|quich)es)$/;

/** eggs → egg, tomatoes → tomato, peaches → peach, berries → berry. */
export function singular(word: string): string {
  if (/^(potat|tomat)oe$/.test(word)) return word.slice(0, -1); // as it's often written
  if (!isPlural(word)) return word;
  if (onlyTheS.test(word)) return word.slice(0, -1);
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  return /(o|ch|sh|x|ss)es$/.test(word) ? word.slice(0, -2) : word.slice(0, -1);
}

/** The letters a word shares with its plural, for matching either: berry and berries → berr. */
export function stem(word: string): string {
  const one = singular(word);
  return word.endsWith('ies') && one.endsWith('y') ? word.slice(0, -3) : one;
}

/** How many letters are typed wrong, left out, added or swapped with the next one. Stops counting past `most`. */
function lettersApart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let least = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) least = Math.min(least, before[j - 2]! + 1);
      row.push(least);
    }
    if (Math.min(...row) > most) return most + 1;
    [before, last] = [last, row];
  }
  return last[b.length]!;
}

/**
 * The word that was most likely meant: "chiken" is chicken. One letter may be off in a short word and
 * two in a long one, but not the first letter, which people get right. Null when nothing is close.
 */
export function nearestWord(typed: string, words: string[]): string | null {
  if (typed.length < 4) return null;
  let best: string | null = null;
  let apart = typed.length < 8 ? 2 : 3;
  for (const word of words) {
    if (word.charAt(0) !== typed.charAt(0)) continue;
    const letters = lettersApart(typed, word, apart - 1);
    if (letters < apart) [best, apart] = [word, letters];
  }
  return best;
}
