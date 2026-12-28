/** Lower case, no accents, punctuation as spaces: "Crème fraîche, 30%" becomes "creme fraiche 30". */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const isPlural = (word: string) => word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word);

/** eggs → egg, tomatoes → tomato, berries → berry. */
export function singular(word: string): string {
  if (!isPlural(word)) return word;
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  return word.endsWith('oes') ? word.slice(0, -2) : word.slice(0, -1);
}

/** The letters a word shares with its plural, for matching either: berry and berries → berr. */
export function stem(word: string): string {
  const one = singular(word);
  return one !== word && word.endsWith('ies') ? word.slice(0, -3) : one;
}
