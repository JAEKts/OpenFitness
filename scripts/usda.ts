/** Reads USDA FoodData Central's download files. Both lists are public domain. */
import { inflateRawSync } from 'node:zlib';

export type UsdaFood = {
  fdcId: number;
  name: string;
  category: string | null;
  portions: { name: string; grams: number }[];
  /** Amounts per 100 g, by USDA nutrient number: 208 is energy, 203 is protein. */
  nutrients: Map<number, number>;
};
export type UsdaNutrient = { name: string; unit: string };

/** A file from inside a zip, whichever folder it's in. */
export function unzip(zip: Buffer, wanted: RegExp): Buffer {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not a zip file. The download may have been cut short.');
  const names: string[] = [];
  let at = zip.readUInt32LE(end + 16);
  for (let files = zip.readUInt16LE(end + 10); files > 0; files--) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    if (wanted.test(name.split('/').at(-1)!) && !name.startsWith('__MACOSX')) {
      const header = zip.readUInt32LE(at + 42);
      const start = header + 30 + zip.readUInt16LE(header + 26) + zip.readUInt16LE(header + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(at + 20));
      return zip.readUInt16LE(at + 10) === 0 ? data : inflateRawSync(data);
    }
    names.push(name);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`Nothing in this zip matches ${wanted}. It holds: ${names.join(', ')}`);
}

/** Rows of a CSV file as objects, keeping only the columns asked for. */
export function* readCsv<Column extends string>(
  file: Buffer,
  columns: readonly Column[],
): Generator<Record<Column, string>> {
  const text = file.toString('utf8').replace(/^\uFEFF/, '');
  let positions: number[] | null = null;
  let row: string[] = [];
  let at = 0;
  while (at < text.length) {
    let value: string;
    if (text[at] === '"') {
      let close = text.indexOf('"', at + 1);
      while (text[close + 1] === '"') close = text.indexOf('"', close + 2);
      if (close < 0) throw new Error('A quoted value in this CSV file never ends.');
      value = text.slice(at + 1, close).replaceAll('""', '"');
      at = close + 1;
    } else {
      let close = at;
      while (close < text.length && !',\r\n'.includes(text[close]!)) close++;
      value = text.slice(at, close);
      at = close;
    }
    row.push(value);
    if (text[at] === ',') {
      at++;
      if (at < text.length) continue;
      row.push('');
    }
    while (text[at] === '\r' || text[at] === '\n') at++;
    if (positions === null) {
      positions = columns.map((column) => row.indexOf(column));
      const missing = columns.filter((_, i) => positions![i] === -1);
      if (missing.length > 0) {
        throw new Error(`Missing columns: ${missing.join(', ')}. The file has: ${row.join(', ')}`);
      }
    } else {
      yield Object.fromEntries(columns.map((c, i) => [c, row[positions![i]!] ?? ''])) as Record<Column, string>;
    }
    row = [];
  }
}

const units: Record<string, string> = { g: 'g', mg: 'mg', ug: 'ug', 'µg': 'ug', 'μg': 'ug', kcal: 'kcal' };

/** Our unit names, or null for ones we skip: kilojoules and IU repeat values listed elsewhere. */
export const readUnit = (unit: string) => units[unit.toLowerCase()] ?? null;

/** USDA's survey shorthand, spelled out: "Milk, NFS" and "NS as to fat". */
function readName(name: string): string {
  return name
    .replace(/, NFS\b/g, ', type not specified')
    .replace(/\bNS as to ([^,;)]+)/g, (_, what: string) => `${what} not specified`)
    .replace(/\s+/g, ' ')
    .trim();
}

type SurveyFile = {
  SurveyFoods: {
    fdcId: number;
    description: string;
    wweiaFoodCategory?: { wweiaFoodCategoryDescription?: string };
    foodNutrients: { nutrient: { number: string; name: string; unitName: string }; amount?: number }[];
    foodPortions?: { portionDescription?: string; gramWeight?: number; sequenceNumber?: number }[];
  }[];
};

/** The survey's own fallback amount, for when someone didn't say how much. */
const portionName = (text: string) =>
  /^quantity not specified$/i.test(text.trim()) ? 'Typical amount' : text.trim();

/** FNDDS, the foods people actually eat: cooked dishes, drinks and restaurant food. JSON. */
export function readSurveyFoods(json: Buffer, nutrients: Map<number, UsdaNutrient>): UsdaFood[] {
  const { SurveyFoods: foods } = JSON.parse(json.toString('utf8')) as SurveyFile;
  if (!Array.isArray(foods)) {
    throw new Error('This file has no "SurveyFoods" list. Its format may have changed.');
  }
  return foods.map((food) => {
    const amounts = new Map<number, number>();
    for (const { nutrient, amount } of food.foodNutrients) {
      const code = Number(nutrient.number);
      const unit = readUnit(nutrient.unitName);
      if (amount === undefined || unit === null || !Number.isInteger(code)) continue;
      amounts.set(code, amount);
      if (!nutrients.has(code)) nutrients.set(code, { name: nutrient.name, unit });
    }
    const portions = [...(food.foodPortions ?? [])]
      .sort((a, b) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0))
      .flatMap(({ portionDescription, gramWeight }) =>
        portionDescription && gramWeight ? [{ name: portionName(portionDescription), grams: gramWeight }] : [],
      );
    return {
      fdcId: food.fdcId,
      name: readName(food.description),
      category: food.wweiaFoodCategory?.wweiaFoodCategoryDescription?.trim() || null,
      portions,
      nutrients: amounts,
    };
  });
}

/** SR Legacy: plain ingredients, with extras such as amino acids. Several CSV files in one zip. */
export function readStandardReference(zip: Buffer, nutrients: Map<number, UsdaNutrient>): UsdaFood[] {
  const table = <Column extends string>(name: string, columns: readonly Column[]) => {
    const file = unzip(zip, new RegExp('^' + name + '\\.csv$'));
    return readCsv(file, columns);
  };

  const categories = new Map<string, string>();
  for (const row of table('food_category', ['id', 'description'])) categories.set(row.id, row.description);

  const codes = new Map<string, number>();
  for (const row of table('nutrient', ['id', 'name', 'unit_name', 'nutrient_nbr'])) {
    const code = Number(row.nutrient_nbr);
    const unit = readUnit(row.unit_name);
    if (unit === null || row.nutrient_nbr === '' || !Number.isInteger(code)) continue;
    codes.set(row.id, code);
    if (!nutrients.has(code)) nutrients.set(code, { name: row.name, unit });
  }

  const listed = new Set<string>();
  for (const row of table('sr_legacy_food', ['fdc_id'])) listed.add(row.fdc_id);

  const foods = new Map<string, UsdaFood>();
  for (const row of table('food', ['fdc_id', 'description', 'food_category_id'])) {
    if (!listed.has(row.fdc_id)) continue;
    foods.set(row.fdc_id, {
      fdcId: Number(row.fdc_id),
      name: row.description.trim(),
      category: categories.get(row.food_category_id) ?? null,
      portions: [],
      nutrients: new Map(),
    });
  }

  for (const row of table('food_nutrient', ['fdc_id', 'nutrient_id', 'amount'])) {
    const code = codes.get(row.nutrient_id);
    if (code !== undefined && row.amount !== '') foods.get(row.fdc_id)?.nutrients.set(code, Number(row.amount));
  }

  const portions = [...table('food_portion', ['fdc_id', 'seq_num', 'amount', 'modifier', 'gram_weight'])];
  portions.sort((a, b) => Number(a.seq_num) - Number(b.seq_num));
  for (const row of portions) {
    const grams = Number(row.gram_weight);
    const amount = Number(row.amount);
    if (!(grams > 0) || !(amount > 0) || row.modifier.trim() === '') continue;
    // The amount is part of the name, because the weight is for all of it: "3 oz" weighs 85 g.
    foods.get(row.fdc_id)?.portions.push({ name: `${amount} ${row.modifier.trim()}`, grams });
  }
  return [...foods.values()];
}
