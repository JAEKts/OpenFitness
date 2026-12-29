import type { NewFood } from '../db/own-foods.ts';
import { carbsLeaveOutFiber } from './barcode.ts';
import { servingName } from './serving.ts';

/**
 * Open Food Facts is a free database that anyone can add packaged food to, like Wikipedia. The app
 * asks it about a barcode when its own list doesn't have it, unless that's switched off in Settings.
 */
export const openFoodFacts = 'https://world.openfoodfacts.org';

const wanted = [
  'product_name',
  'product_name_en',
  'brands',
  'product_quantity_unit',
  'serving_size',
  'serving_quantity',
  'serving_quantity_unit',
  'nutriments',
];

/** Their names for nutrients by USDA's numbers, and how many of our unit go in a gram. */
const nutrients: [number, string, number][] = [
  [203, 'proteins', 1],
  [205, 'carbohydrates', 1],
  [204, 'fat', 1],
  [291, 'fiber', 1],
  [269, 'sugars', 1],
  [606, 'saturated-fat', 1],
  [307, 'sodium', 1000],
  [601, 'cholesterol', 1000],
  [301, 'calcium', 1000],
  [303, 'iron', 1000],
  [306, 'potassium', 1000],
  [328, 'vitamin-d', 1_000_000],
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

/** Reads their answer. Everything in it was typed in by someone, so nothing is taken for granted. */
export function readAnswer(barcode: string, { product }: Answer): OnlineResult {
  if (!product) return { found: 'no' };
  const brand = text(product.brands).split(',')[0]!.trim().slice(0, 60) || null;
  const name = (text(product.product_name_en) || text(product.product_name) || brand || '').slice(0, 100);

  const values = product.nutriments ?? {};
  const per100 = new Map<number, number>();
  const kj = number(values['energy-kj_100g']) ?? number(values.energy_100g);
  const kcal = number(values['energy-kcal_100g']) ?? (kj === null ? null : kj / 4.184);
  if (kcal !== null) per100.set(208, kcal);
  for (const [code, key, scale] of nutrients) {
    const value = number(values[`${key}_100g`]);
    if (value !== null) per100.set(code, value * scale);
  }
  const [protein, carbs, fat] = [per100.get(203), per100.get(205), per100.get(204)];
  // The app counts fiber as a carb, the way US labels do.
  if (carbs !== undefined && carbsLeaveOutFiber(barcode)) per100.set(205, carbs + (per100.get(291) ?? 0));

  const isPossible = kcal !== null && kcal <= 905 && (protein ?? 0) + (carbs ?? 0) + (fat ?? 0) <= 105;
  if (!isPossible || name === '') return { found: 'incomplete', name, brand };

  const unit = [product.serving_quantity_unit, product.product_quantity_unit].includes('ml') ? 'ml' : 'g';
  const amount = number(product.serving_quantity);
  const serving =
    amount !== null && amount > 0 && amount <= 2000
      ? { name: servingName(text(product.serving_size)) ?? '1 serving', amount }
      : null;
  return {
    found: 'yes',
    food: {
      kind: 'branded',
      name,
      brand,
      barcode,
      unit,
      source: 'open_food_facts',
      sourceRef: barcode,
      serving,
      per100,
    },
  };
}

/** Asks about one barcode. `app` tells them which app is asking, which they require. */
export async function askOpenFoodFacts(barcode: string, app: string, waitSeconds = 10): Promise<OnlineResult> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), waitSeconds * 1000);
  try {
    const response = await fetch(`${openFoodFacts}/api/v3.4/product/${barcode}?fields=${wanted.join(',')}`, {
      headers: { 'User-Agent': app, Accept: 'application/json' },
      credentials: 'omit',
      signal: stop.signal,
    });
    if (response.status === 404) return { found: 'no' };
    if (!response.ok) return { found: 'unknown', offline: false };
    return readAnswer(barcode, (await response.json()) as Answer);
  } catch {
    // Nothing came back at all: no connection, or it took too long.
    return { found: 'unknown', offline: !stop.signal.aborted };
  } finally {
    clearTimeout(timer);
  }
}
