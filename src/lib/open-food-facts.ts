import type { NewFood } from '../db/own-foods.ts';
import { carbsLeaveOutFiber, isStoreMade, readBarcode } from './barcode.ts';
import { servingName } from './serving.ts';
import { asPacked, capital, plain } from './text.ts';

/**
 * Open Food Facts is a free database that anyone can add food to, like Wikipedia. The app asks it about
 * a barcode or a name that its own lists don't have, unless that's switched off in Settings.
 */
export const openFoodFacts = 'https://world.openfoodfacts.org';
/** Its search is a service of its own. */
const searchService = 'https://search.openfoodfacts.org';

const fields =
  'product_name,product_name_en,brands,product_quantity_unit,serving_size,serving_quantity,serving_quantity_unit,nutriments';

/** Their names for nutrients by USDA's numbers, and how many of our unit go in a gram. */
const nutrients: [number, string, number][] = [
  [203, 'proteins', 1],
  [205, 'carbohydrates', 1],
  [204, 'fat', 1],
  [291, 'fiber', 1],
  [269, 'sugars', 1],
  [539, 'added-sugars', 1],
  [606, 'saturated-fat', 1],
  [605, 'trans-fat', 1],
  [645, 'monounsaturated-fat', 1],
  [646, 'polyunsaturated-fat', 1],
  [307, 'sodium', 1000],
  [601, 'cholesterol', 1000],
  [301, 'calcium', 1000],
  [303, 'iron', 1000],
  [306, 'potassium', 1000],
  [304, 'magnesium', 1000],
  [305, 'phosphorus', 1000],
  [309, 'zinc', 1000],
  [312, 'copper', 1000],
  [315, 'manganese', 1000],
  [317, 'selenium', 1_000_000],
  [320, 'vitamin-a', 1_000_000],
  [401, 'vitamin-c', 1000],
  [328, 'vitamin-d', 1_000_000],
  [323, 'vitamin-e', 1000],
  [430, 'vitamin-k', 1_000_000],
  [404, 'vitamin-b1', 1000],
  [405, 'vitamin-b2', 1000],
  [406, 'vitamin-pp', 1000],
  [410, 'pantothenic-acid', 1000],
  [415, 'vitamin-b6', 1000],
  [435, 'vitamin-b9', 1_000_000],
  [418, 'vitamin-b12', 1_000_000],
  [421, 'choline', 1000],
  [262, 'caffeine', 1000],
];

type Answer = {
  result?: { id?: string };
  product?: Record<string, unknown> & { nutriments?: Record<string, unknown> };
};

export type OnlineResult =
  | { found: 'yes'; food: NewFood }
  /** It's there, but without calories or with impossible ones. The name saves some typing. */
  | { found: 'incomplete'; name: string; brand: string | null }
  | { found: 'no' }
  /** They didn't answer, or there's no connection. */
  | { found: 'unknown'; offline: boolean };

const text = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
/** They send numbers both as 9 and as "9". Null for anything that isn't one. */
function number(value: unknown): number | null {
  const read =
    typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(read) && read >= 0 ? read : null;
}

/** The first one is the best known. The search gives them as ["xx:McDonald's"] or ["xx:trader-joe-s"]. */
function brandOf(value: unknown): string | null {
  const first = text(Array.isArray(value) ? value[0] : value).split(',')[0]!;
  const name = first.replace(/^[a-z]{2}:/, '').trim();
  if (!/^[a-z0-9-]+$/.test(name)) return name.slice(0, 60) || null;
  const words = name.split('-').map(capital).join(' ');
  return words.replace(/ S$/, '’s').replace(/^Mc(.)/, (_, letter: string) => `Mc${letter.toUpperCase()}`);
}

/** "Taco Bell, Crunchwrap Supreme" is a Crunchwrap Supreme: the brand has a place of its own. */
function nameOf(product: Record<string, unknown>, brand: string | null): string {
  const name = text(product.product_name_en) || text(product.product_name);
  const start = brand === null ? '' : `${brand}, `;
  return (name.toLowerCase().startsWith(start.toLowerCase()) ? name.slice(start.length) : name).slice(0, 100);
}

/** Restaurant food has no barcode, so people make one up, some of them with twenty digits. */
export const barcodeOf = (code: string) => (isStoreMade(code) ? null : readBarcode(code));

/**
 * Thousands of dishes from US chains were added on two days in February 2025, all with a made-up number in
 * place of a barcode. Where a dish's weight was known, what's in 100 g of it was saved as what's in the
 * whole dish, so a Whopper has 205 calories there. Where it wasn't, the dish itself counts as "100g".
 */
const [from, until] = [Date.UTC(2025, 1, 20), Date.UTC(2025, 1, 22)];
function isFromImport(code: string, product: Record<string, unknown>, brand: string | null): boolean {
  const made = (number(product.created_t) ?? 0) * 1000;
  if (product.creator !== 'openfoodfacts-contributors' || made < from || made >= until) return false;
  // By chance, a few of the numbers could be barcodes. The names all start with the chain.
  return barcodeOf(code) === null || nameOf(product, null) !== nameOf(product, brand);
}

/** More than pure fat has in 100 g, or anyone eats at once, is a typing mistake. */
const isTooMuch = (kcal: number, oneDish: boolean) => kcal > (oneDish ? 5000 : 905);

/** Reads their answer. Everything in it was typed in by someone, so nothing is taken for granted. */
export function readAnswer(code: string, { product }: Answer): OnlineResult {
  if (!product) return { found: 'no' };
  const brand = brandOf(product.brands);
  const name = nameOf(product, brand) || (brand ?? '');

  const amount = number(product.serving_quantity);
  const imported = isFromImport(code, product, brand);
  const oneDish = imported && amount === 100;
  // Working out what's in 100 g made the numbers for 100 g wrong. This undoes that, unless someone has
  // changed the page since.
  const isUntouched = Number(product.last_modified_t) - Number(product.created_t) < 2 * 86_400;
  const undo = imported && isUntouched && amount ? amount / 100 : 1;
  const values = product.nutriments ?? {};
  const per100 = new Map<number, number>();
  const kj = number(values['energy-kj_100g']) ?? number(values.energy_100g);
  const energy = number(values['energy-kcal_100g']) ?? (kj === null ? null : kj / 4.184);
  const kcal = energy === null ? null : energy * undo;
  if (kcal !== null) per100.set(208, kcal);
  for (const [nutrient, key, scale] of nutrients) {
    const value = number(values[`${key}_100g`]);
    if (value !== null) per100.set(nutrient, value * scale * undo);
  }
  const [protein, carbs, fat] = [per100.get(203), per100.get(205), per100.get(204)];
  // The app counts fiber as a carb, the way US labels do.
  const barcode = barcodeOf(code);
  if (carbs !== undefined && barcode !== null && carbsLeaveOutFiber(barcode)) {
    per100.set(205, carbs + (per100.get(291) ?? 0));
  }

  const grams = (protein ?? 0) + (carbs ?? 0) + (fat ?? 0);
  const isPossible = kcal !== null && !isTooMuch(kcal, oneDish) && (oneDish || grams <= 105);
  if (!isPossible || name === '') return { found: 'incomplete', name, brand };

  const food = {
    kind: 'branded',
    name,
    brand,
    barcode,
    source: 'open_food_facts',
    sourceRef: code,
  } as const;
  if (oneDish) {
    const in100 = new Map([...per100].map(([nutrient, value]) => [nutrient, value * 100]));
    return {
      found: 'yes',
      food: { ...food, unit: 'serving', serving: { name: '1 serving', amount: 1 }, per100: in100 },
    };
  }
  const unit = [product.serving_quantity_unit, product.product_quantity_unit].includes('ml') ? 'ml' : 'g';
  const serving =
    amount !== null && amount > 0 && amount <= 2000
      ? { name: servingName(text(product.serving_size)) ?? '1 serving', amount }
      : null;
  return { found: 'yes', food: { ...food, unit, serving, per100 } };
}

type Reply = { status: 'ok'; json: unknown } | { status: 'missing' } | { status: 'busy' } | { status: 'offline' };

/** `app` tells them which app is asking, which they require. */
async function ask(url: string, app: string, waitSeconds: number): Promise<Reply> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), waitSeconds * 1000);
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': app, Accept: 'application/json' },
      credentials: 'omit',
      signal: stop.signal,
    });
    if (response.status === 404) return { status: 'missing' };
    if (!response.ok) return { status: 'busy' };
    return { status: 'ok', json: await response.json() };
  } catch {
    // Nothing came back at all: no connection, or it took too long.
    return { status: stop.signal.aborted ? 'busy' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

/** Asks about one barcode. */
export async function askOpenFoodFacts(barcode: string, app: string, waitSeconds = 10): Promise<OnlineResult> {
  const url = `${openFoodFacts}/api/v3.4/product/${barcode}?fields=${fields}`;
  const reply = await ask(url, app, waitSeconds);
  if (reply.status === 'missing') return { found: 'no' };
  if (reply.status !== 'ok') return { found: 'unknown', offline: reply.status === 'offline' };
  return readAnswer(barcode, (reply.json ?? {}) as Answer);
}

/** A line in the search results. */
export type OnlineMatch = {
  code: string;
  name: string;
  brand: string | null;
  /** In one serving when that's known, or in 100 g. */
  kcal: number | null;
  per: string;
  /** Null when its calories are missing or impossible. */
  food: NewFood | null;
  /** From the big import, whose menus were a few years old already. */
  isOld: boolean;
};

/** Reads what the search found. Food with calories comes first, and repeats are left out. */
export function readMatches(answer: unknown): OnlineMatch[] {
  const hits = (answer as { hits?: unknown } | null)?.hits;
  if (!Array.isArray(hits)) return [];
  const matches = (hits as Record<string, unknown>[]).flatMap((hit): OnlineMatch[] => {
    const code = text(typeof hit?.code === 'number' ? String(hit.code) : hit?.code);
    if (!/^\d{6,30}$/.test(code) || nameOf(hit, null) === '') return [];
    const result = readAnswer(code, { product: hit });
    const isOld = isFromImport(code, hit, brandOf(hit.brands));
    if (result.found === 'incomplete') return [{ ...result, code, kcal: null, per: '', food: null, isOld }];
    if (result.found !== 'yes') return [];
    const { name, brand, unit, serving, per100 } = result.food;
    const { name: serves, amount } = serving ?? { name: '1 serving', amount: 100 };
    const per = serves === '1 serving' && unit !== 'serving' ? `${Math.round(amount)} ${unit}` : serves;
    return [{ code, name, brand, kcal: (per100.get(208)! * amount) / 100, per, food: result.food, isOld }];
  });
  return tidy(matches);
}

/** Barcodes from the US and Canada start with a zero, and most of the food without one is from there too. */
const isAmerican = (code: string) => barcodeOf(code) === null || code.startsWith('0');

/** The same for "Orange Chicken" and "The Original Orange Chicken", when they're from one chain. */
const dishOf = ({ name, brand }: OnlineMatch) =>
  plain(`${brand} ${name}`)
    .split(' ')
    .filter((word) => !['the', 'original', 'classic'].includes(word))
    .sort()
    .join(' ');

function tidy(matches: OnlineMatch[], region: string | null = null): OnlineMatch[] {
  const seen = new Set<string>();
  const newer = new Set(matches.filter(({ food, isOld }) => food && !isOld).map(dishOf));
  const others = matches.filter((match) => {
    const { name, brand, kcal, isOld } = match;
    if (isOld && newer.has(dishOf(match))) return false;
    const key = [name.toLowerCase(), brand?.toLowerCase(), kcal && Math.round(kcal)].join('|');
    return !seen.has(key) && seen.add(key);
  });
  const isNear = ({ code }: OnlineMatch) => (region !== 'US' && region !== 'CA') || isAmerican(code);
  const place = (match: OnlineMatch) => (match.kcal === null ? 2 : isNear(match) ? 0 : 1);
  return others.sort((a, b) => place(a) - place(b));
}

/** They allow ten searches a minute, and stop answering an app that asks for more. */
const asked: number[] = [];
function isMyTurn(now: number): boolean {
  // Also when the phone's clock was set back
  while (asked.length > 0 && Math.abs(now - asked[0]!) >= 60_000) asked.shift();
  if (asked.length >= 10) return false;
  asked.push(now);
  return true;
}

export type OnlineSearch = { status: 'found'; matches: OnlineMatch[] } | { status: 'busy' } | { status: 'offline' };

/** With fewer matches than this, it's worth asking once more in another way. */
const few = 5;

/**
 * Looks for food by name. It's for a finished search, not for every letter. Their search finds a brand
 * only when it's told that a word is one, so `guess` says which words are the food and which the brand.
 * In the US or Canada, as `region`, food from there comes first.
 */
export async function searchOpenFoodFacts(
  typed: string,
  app: string,
  guess: { food: string; brand: string } | null = null,
  region: string | null = null,
): Promise<OnlineSearch> {
  const find = async (q: string): Promise<OnlineSearch> => {
    if (!isMyTurn(Date.now())) return { status: 'busy' };
    const query = new URLSearchParams({
      q,
      langs: 'en',
      page_size: '40',
      boost_phrase: 'true',
      fields: `code,${fields},creator,created_t,last_modified_t`, // the last three show the import
    });
    const reply = await ask(`${searchService}/search?${query}`, app, 10);
    if (reply.status === 'ok') return { status: 'found', matches: tidy(readMatches(reply.json), region) };
    return reply.status === 'offline' ? { status: 'offline' } : { status: 'busy' };
  };
  // Only letters and numbers go out: their search reads colons, quotes and brackets as commands.
  const asTyped = asPacked(typed, true);
  if (asTyped === '') return { status: 'found', matches: [] };
  const byName = await find(asTyped);
  if (byName.status !== 'found' || !guess?.food) return byName;
  if (byName.matches.filter(({ food }) => food !== null).length >= few) return byName;
  // Capitals count in a brand, so the first letter, which may be one, is left out. So is the s of "joe's".
  const brand = guess.brand.split(' ').filter((word) => word.length > 2);
  const inBrand = brand.map((word) => `brands:*${word.slice(1).replace(/s$/, '')}*`);
  const asMeant = [asPacked(guess.food, true), ...inBrand].join(' ');
  const more = asMeant === asTyped ? null : await find(asMeant);
  if (more?.status !== 'found') return byName;
  return { status: 'found', matches: tidy([...byName.matches, ...more.matches], region) };
}
