/** A recipe the way a web page has it: only what's needed to work out its nutrients. */
export type PageRecipe = { name: string; servings: number | null; ingredients: string[] };

const named: Record<string, string> = {
  ...{ amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ', deg: '°', ndash: '–', mdash: '–' },
  ...{ frac12: '½', frac14: '¼', frac34: '¾', frac13: '⅓', frac23: '⅔', rsquo: '’', lsquo: '‘', rdquo: '”' },
  ...{ ldquo: '“', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', ccedil: 'ç', ntilde: 'ñ', uuml: 'ü', ouml: 'ö' },
};
/** Text without its tags, and with "&frac12;" as ½. */
function clean(text: string): string {
  const decode = (from: string) =>
    from.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+\d*));/gi, (all, hex, code, name) => {
      if (name !== undefined) return named[name.toLowerCase()] ?? all;
      const point = hex === undefined ? Number(code) : parseInt(hex, 16);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : all;
    });
  // Twice, since many pages have it as "&amp;frac12;".
  return decode(decode(text))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Thing = Record<string, unknown>;
const isThing = (value: unknown): value is Thing => typeof value === 'object' && value !== null;

/** The recipe somewhere in what a page says about itself, however deep that is. */
function findRecipe(value: unknown, depth = 0): Thing | null {
  if (!isThing(value) || depth > 8) return null;
  const types = [value['@type']].flat();
  if (types.some((type) => typeof type === 'string' && /(^|\/)Recipe$/.test(type))) return value;
  for (const inside of Object.values(value)) {
    const found = findRecipe(inside, depth + 1);
    if (found) return found;
  }
  return null;
}

/** "Serves 4 to 6", ["4", "4 servings"] or 4, as a number. */
function readServings(value: unknown): number | null {
  for (const one of [value].flat()) {
    const count = Number(/\d+(?:\.\d+)?/.exec(String(one ?? ''))?.[0]);
    if (count > 0 && count <= 500) return count;
  }
  return null;
}

const lines = (value: unknown): string[] =>
  [value]
    .flat(2)
    .flatMap((one) => (typeof one === 'string' ? one.split(/\r?\n|<br\s*\/?>/i) : []))
    .map(clean)
    .filter(Boolean);

/**
 * Finds the recipe in a web page. Nearly all of them describe theirs for search engines, in a form that schema.org
 * lays down. Null when this one doesn't.
 */
export function readRecipePage(html: string): PageRecipe | null {
  for (const [, inside] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    const recipe = findRecipe(parse(inside!));
    const ingredients = lines(recipe?.recipeIngredient ?? recipe?.ingredients);
    if (recipe && ingredients.length > 0) {
      return { name: lines(recipe.name)[0] ?? '', servings: readServings(recipe.recipeYield), ingredients };
    }
  }

  // The older way, with the same names on the text itself
  const marked = (name: string) =>
    [
      ...html.matchAll(
        new RegExp(
          `<(\\w+)[^>]*\\bitemprop=["']?(?:${name})\\b[^>]*?(?:content=["']([^"']*)["'][^>]*)?>([\\s\\S]*?)</\\1>`,
          'gi',
        ),
      ),
    ]
      .map(([, , content, text]) => clean(content ?? text ?? ''))
      .filter(Boolean);
  const ingredients = marked('recipeIngredient|ingredients');
  if (ingredients.length === 0) return null;
  const title = clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '');
  return { name: title, servings: readServings(marked('recipeYield')), ingredients };
}

/** Some pages have line breaks inside their text, which JSON doesn't allow. */
function parse(text: string): unknown {
  const bare = text.replace(/^\s*(?:<!--|\/\/<!\[CDATA\[)|(?:-->|\/\/\]\]>)\s*$/g, '');
  for (const attempt of [bare, bare.replace(/[\u0000-\u001f]+/g, ' ')]) {
    try {
      return JSON.parse(attempt);
    } catch {
      // The next one, or no recipe
    }
  }
  return null;
}

/** The ingredients that someone pasted, with each on its own line. Headings such as "For the sauce:" don't count. */
export const readPasted = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !/:$/.test(line) && !/^(ingredients|directions|instructions)$/i.test(line));

/** The address in what someone pasted or shared, or null when there's none. "http" becomes "https". */
export function addressIn(text: string): string | null {
  const [found] = /https?:\/\/[^\s<>"']+/i.exec(text) ?? [];
  if (found) return found.replace(/^http:/i, 'https:').replace(/[).,;]+$/, '');
  const bare = text.trim();
  return /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(bare) ? `https://${bare}` : null;
}
