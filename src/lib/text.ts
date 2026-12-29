/** "shoulders, triceps" becomes "shoulders and triceps". */
export const withAnd = (list: string) => list.replace(/, ([^,]*)$/, ' and $1');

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

const isPlural = (word: string) => word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word);

/** These only lose their s: cookies → cookie, unlike berries, and quiches → quiche, unlike peaches. */
const onlyTheS = /^((blond|brown|cook|hoag|p|slush|smooth|vegg)ies|(brioch|quich)es)$/;

/** eggs → egg, tomatoes → tomato, peaches → peach, berries → berry. */
export function singular(word: string): string {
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
