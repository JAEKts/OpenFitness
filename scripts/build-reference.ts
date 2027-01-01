/**
 * Builds assets/reference.db, the read-only list of foods and exercises that ships with the app.
 *
 *   npm run foods                  downloads USDA's two lists (about 10 MB) and builds everything
 *   npm run foods -- --no-foods    exercises only
 *
 * "npm install" runs it with --if-missing, so a fresh copy of the project has the exercises at once
 * and a list you've already built is left alone, unless its tables changed since. The result isn't kept
 * in git.
 *
 * Downloads are kept in data/usda. If the download fails, get the two zip files from
 * https://fdc.nal.usda.gov/download-datasets in a browser, put them there, and run it again.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { plain, singular } from '../src/lib/text.ts';
import type { Tracking } from '../src/lib/tracking.ts';
import { friendlyName } from './exercise-names.ts';
import { alsoCalled, calmName, type PlainFood, readPlainFoods, searchText } from './plain-foods.ts';
import { readStandardReference, readSurveyFoods, unzip, type UsdaFood, type UsdaNutrient } from './usda.ts';

const root = join(import.meta.dirname, '..');
const site = 'https://fdc.nal.usda.gov/fdc-datasets';
const downloads = {
  /** Foods as people eat them, 2021 to 2023. */
  survey: `${site}/FoodData_Central_survey_food_json_2024-10-31.zip`,
  /** Plain ingredients. USDA's final release of this list, from 2018. */
  standard: `${site}/FoodData_Central_sr_legacy_food_csv_2018-04.zip`,
};

/** Energy, protein, carbohydrate and fat. Every food in the app has to have all four. */
const essentials = [208, 203, 205, 204];

const schema = `
CREATE TABLE nutrient (id INTEGER PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL, position INTEGER NOT NULL) STRICT;
CREATE TABLE food (
  id         INTEGER PRIMARY KEY,  -- USDA's FDC id
  name       TEXT NOT NULL,
  source     TEXT NOT NULL,        -- usda_fndds (foods as eaten) or usda_sr (plain ingredients)
  category   TEXT,
  kcal       REAL NOT NULL,        -- per 100 g, repeated here for the search list
  search     TEXT NOT NULL,        -- the name in plain lower case, the flipped name, other words for it
  head       TEXT NOT NULL,        -- the name up to its first comma, singular: "bean"
  flipped    TEXT NOT NULL,        -- the way people say it: "black bean" for "Beans, black"
  weight     REAL NOT NULL         -- how likely it is to be what you mean, whatever you typed
) STRICT;
CREATE TABLE plain (                   -- what search shows first, from data/foods.txt
  food_id  INTEGER PRIMARY KEY,
  name     TEXT NOT NULL,           -- what people call it: "Chicken breast"
  way      TEXT,                    -- cooked, raw or dry, for food that's listed both ways
  other    INTEGER,                 -- the same food the other way
  is_first INTEGER NOT NULL,        -- 1 for the way that opens first
  popular  INTEGER NOT NULL,
  position INTEGER NOT NULL,        -- its place in the file
  search   TEXT NOT NULL            -- in plain lower case, with the other words for it
) STRICT;
CREATE TABLE word (word TEXT PRIMARY KEY) STRICT, WITHOUT ROWID; -- every word in there, for fixing typos
CREATE TABLE food_portion (
  food_id INTEGER NOT NULL, position INTEGER NOT NULL, name TEXT NOT NULL, grams REAL NOT NULL,
  PRIMARY KEY (food_id, position)
) STRICT, WITHOUT ROWID;
CREATE TABLE food_nutrient (
  food_id INTEGER NOT NULL, nutrient_id INTEGER NOT NULL, per_100 REAL NOT NULL,
  PRIMARY KEY (food_id, nutrient_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE exercise (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, tracking TEXT NOT NULL, kind TEXT NOT NULL, equipment TEXT, instructions TEXT
) STRICT;
CREATE TABLE exercise_muscle (
  exercise_id TEXT NOT NULL, muscle TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (exercise_id, muscle)
) STRICT, WITHOUT ROWID;
-- What's in data/drawings.json. Some exercises share a drawing.
CREATE TABLE exercise_drawing (exercise_id TEXT PRIMARY KEY, drawing TEXT NOT NULL) STRICT, WITHOUT ROWID;
-- SVG paths on a grid of 1000 by 1000: the lines, and what's below them in colors of its own. Then where it is on there.
CREATE TABLE drawing (
  name TEXT NOT NULL, position INTEGER NOT NULL,
  line TEXT NOT NULL, body TEXT, cloth TEXT, weight TEXT, steel TEXT, pad TEXT, dark TEXT, wire TEXT, bar TEXT,
  x INTEGER NOT NULL, y INTEGER NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL,
  PRIMARY KEY (name, position)
) STRICT, WITHOUT ROWID;`;

type ListedExercise = {
  id: string;
  name: string;
  force: string | null;
  category: string;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
};

/** Common exercises the public list doesn't have, written for this app. */
type OwnExercise = Omit<ListedExercise, 'force' | 'category'> & { tracking: Tracking; kind?: Kind };
type Kind = 'strength' | 'cardio' | 'stretch';
type Exercise = OwnExercise & { kind: Kind };

/** The exercise list doesn't say how each one is measured, so work it out. */
export function trackingFor({ name, category, equipment, force }: ListedExercise): Tracking {
  const holds = /plank|side bridge|crucifix|isometric|plate pinch|hand squeeze|balance/i;
  const inPlace = /butt kicks|high knees|jumping jacks|rope jumping|shadow boxing|stairmaster|step mill/i;
  const ownWeight =
    /\bdips?\b|pull-?ups?|chin|muscle up|inverted|bodyweight|suspended|push-?(up|off)|crunch|hyperextension|parallel bars|rope climb|london bridges|slides|ab roller/i;

  if (/burpee/i.test(name)) return 'bodyweight_reps';
  if (category === 'cardio') return inPlace.test(name) ? 'duration' : 'distance_duration';
  if (category === 'stretching' || /battling ropes/i.test(name)) return 'duration';
  if (force === 'static' && holds.test(name)) return 'duration';
  // Added weight is optional for these, so it's the safer choice for bands and balls too.
  if (['body only', 'bands', 'exercise ball'].includes(equipment ?? '')) return 'bodyweight_reps';
  const bare = equipment === 'other' && !/weighted/i.test(name);
  return bare && (category === 'plyometrics' || ownWeight.test(name)) ? 'bodyweight_reps' : 'weight_reps';
}

const kinds: Record<string, Kind> = { cardio: 'cardio', stretching: 'stretch' };

/** Both exercise lists as one, with friendly names and the ids the app stores. */
export function readExercises(): Exercise[] {
  const read = <T>(name: string) => JSON.parse(readFileSync(join(root, 'data', name), 'utf8')) as T[];
  const listed = read<ListedExercise>('exercises.json').map((exercise) => ({
    ...exercise,
    id: `fed:${exercise.id}`,
    name: friendlyName(exercise),
    tracking: trackingFor(exercise), // goes by the original name
    kind: kinds[exercise.category] ?? 'strength',
  }));
  const own = read<OwnExercise>('more-exercises.json').map((exercise) => ({
    ...exercise,
    id: `own:${exercise.id}`,
    kind: exercise.kind ?? 'strength',
  }));
  return [...listed, ...own];
}

const fills = ['body', 'cloth', 'weight', 'steel', 'pad', 'dark', 'wire', 'bar'] as const;
type Fills = { [fill in (typeof fills)[number]]?: string };
/** The drawings, each with the names of the exercises it's for. The colors go below the lines. */
type Drawing = { name: string; for: string[]; paths: string[]; fills: Fills[] };
export const readDrawings = (): Drawing[] =>
  (JSON.parse(readFileSync(join(root, 'data/drawings.json'), 'utf8')) as { drawings: Drawing[] }).drawings;

/** The smallest box around a path of curves and lines that each go on from where the one before ended. */
export function boxOf(path: string) {
  const [xs, ys] = [[] as number[], [] as number[]];
  let [x, y] = [0, 0];
  for (const [, command, rest] of path.matchAll(/([Mcl])([^Mclz]*)/g)) {
    const numbers = (rest!.match(/-?\d+/g) ?? []).map(Number);
    const step = command === 'c' ? 6 : 2;
    for (let at = 0; at + step <= numbers.length; at += step) {
      const [dx, dy] = numbers.slice(at + step - 2, at + step) as [number, number];
      [x, y] = command === 'M' ? [dx, dy] : [x + dx, y + dy];
      xs.push(x);
      ys.push(y);
    }
  }
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

function addDrawings(db: DatabaseSync, exercises: Exercise[]) {
  const ids = new Map(exercises.map(({ id, name }) => [name, id]));
  const addDrawing = db.prepare('INSERT INTO drawing VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const addExercise = db.prepare('INSERT INTO exercise_drawing VALUES (?, ?)');
  for (const drawing of readDrawings()) {
    drawing.paths.forEach((path, i) => {
      const { x, y, width, height } = boxOf(path);
      const colors = fills.map((fill) => drawing.fills[i]?.[fill] ?? null);
      addDrawing.run(drawing.name, i + 1, path, ...colors, x, y, width, height);
    });
    for (const name of drawing.for) {
      const id = ids.get(name);
      if (id === undefined) throw new Error(`data/drawings.json has a drawing for "${name}", which isn't in the list.`);
      addExercise.run(id, drawing.name);
    }
  }
}

const plainFoods = () => readPlainFoods(readFileSync(join(root, 'data/foods.txt'), 'utf8'));

export type Lists = { survey: UsdaFood[]; standard: UsdaFood[]; nutrients: Map<number, UsdaNutrient> };

/** How likely a food is to be what someone means: foods as eaten first, then plain ingredients. */
function weigh({ name, category }: UsdaFood, source: string): number {
  // USDA keeps amounts for recipes in here, such as "Bacon, for use on a sandwich".
  const odd = category === 'Not included in a food category';
  return (source === 'usda_fndds' ? 25 : 0) - (odd ? 40 : 0) - name.length / 6;
}

/** What the food search looks at. USDA puts names back to front, so it needs both ways round. */
function searchColumns(name: string) {
  const cleaned = name.replace(/,? from raw\b/i, ''); // says how it was weighed, not that it's raw
  const [first = '', second = ''] = cleaned.split(',');
  const flipped = `${second} ${first}`;
  const single = (text: string) => plain(text).split(' ').map(singular).join(' ');
  const others = alsoCalled.filter(([foods]) => foods.test(name)).map(([, words]) => ` ${words}`);
  return {
    search: ` ${plain(cleaned)} ${plain(flipped)}${others.join('')} `,
    head: single(first),
    flipped: single(flipped),
  };
}

/** The foods that search shows first. Returns the names that USDA doesn't have. */
function addPlainFoods(db: DatabaseSync, foods: PlainFood[], { survey, standard }: Lists): string[] {
  const listed = new Set((db.prepare('SELECT id FROM food').all() as { id: number }[]).map(({ id }) => id));
  // A name that's on both lists means the first one, foods as eaten.
  const ids = new Map([...standard, ...survey].map(({ name, fdcId }) => [name.toLowerCase(), fdcId]));
  const addPlain = db.prepare('INSERT INTO plain VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const addWord = db.prepare('INSERT OR IGNORE INTO word VALUES (?)');
  const unknown: string[] = [];
  foods.forEach((food, position) => {
    const ways = food.ways.flatMap(({ way, usda }) => {
      const id = ids.get(usda.toLowerCase());
      if (id !== undefined && listed.has(id)) return [{ id, way }];
      unknown.push(usda);
      return [];
    });
    ways.forEach(({ id, way }, i) => {
      const search = searchText(food, way);
      const other = ways[1 - i]?.id ?? null;
      addPlain.run(
        id,
        food.name,
        other === null ? null : way,
        other,
        i === 0 ? 1 : 0,
        Number(food.popular),
        position,
        search,
      );
      for (const word of search.trim().split(' ')) addWord.run(word);
    });
  });
  return unknown;
}

/** Writes the database. Returns how many foods had to be left out, and what in data/foods.txt USDA doesn't have. */
export function build(file: string, exercises: Exercise[], lists?: Lists, foods: PlainFood[] = plainFoods()) {
  rmSync(file, { force: true });
  const db = new DatabaseSync(file);
  db.exec(`${schema} BEGIN`);

  const addExercise = db.prepare('INSERT INTO exercise VALUES (?, ?, ?, ?, ?, ?)');
  const addMuscle = db.prepare('INSERT OR IGNORE INTO exercise_muscle VALUES (?, ?, ?)');
  for (const { id, name, tracking, kind, equipment, instructions, primaryMuscles, secondaryMuscles } of exercises) {
    addExercise.run(id, name, tracking, kind, equipment, instructions.join('\n') || null);
    for (const muscle of primaryMuscles) addMuscle.run(id, muscle, 'primary');
    for (const muscle of secondaryMuscles) addMuscle.run(id, muscle, 'secondary');
  }

  if (exercises.length > 0) addDrawings(db, exercises);

  let skipped = 0;
  let unknown: string[] = [];
  if (lists) {
    const addNutrient = db.prepare('INSERT INTO nutrient VALUES (?, ?, ?, ?)');
    for (const [id, { name, unit }] of lists.nutrients) addNutrient.run(id, name, unit, 1000 + id);

    const addFood = db.prepare('INSERT INTO food VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const addPortion = db.prepare('INSERT INTO food_portion VALUES (?, ?, ?, ?)');
    const addValue = db.prepare('INSERT INTO food_nutrient VALUES (?, ?, ?)');
    const addAll = (foods: UsdaFood[], source: string) => {
      for (const food of foods) {
        const { fdcId, name, category, portions, nutrients } = food;
        if (essentials.some((code) => !nutrients.has(code))) {
          skipped++;
          continue;
        }
        const { search, head, flipped } = searchColumns(name);
        addFood.run(
          fdcId,
          calmName(name),
          source,
          category,
          nutrients.get(208)!,
          search,
          head,
          flipped,
          weigh(food, source),
        );
        portions.forEach((portion, i) => addPortion.run(fdcId, i, portion.name, portion.grams));
        for (const [code, amount] of nutrients) if (amount >= 0) addValue.run(fdcId, code, amount);
      }
    };
    addAll(lists.survey, 'usda_fndds');
    addAll(lists.standard, 'usda_sr');
    unknown = addPlainFoods(db, foods, lists);
  }
  db.exec('COMMIT; VACUUM');
  db.close();
  return { skipped, unknown };
}

/** Stops a half-read or changed file from quietly becoming the app's food list. */
function check({ survey, standard }: Lists) {
  const find = (foods: UsdaFood[], name: RegExp) => foods.find((food) => name.test(food.name));
  const oil = find(standard, /^Oil, olive, salad or cooking$/i);
  const problems = [
    survey.length < 5000 && `only ${survey.length} survey foods (expected about 5,400)`,
    standard.length < 7000 && `only ${standard.length} plain ingredients (expected about 7,800)`,
    survey.filter((food) => food.portions.length > 0).length < 5000 && 'too few survey foods have portion sizes',
    oil && Math.abs(oil.nutrients.get(208)! - 884) > 20 && `olive oil has ${oil.nutrients.get(208)} kcal per 100 g`,
  ].filter(Boolean);
  if (problems.length > 0) throw new Error(`The USDA files don't look right: ${problems.join('; ')}.`);
}

async function download(url: string): Promise<Buffer> {
  const folder = join(root, 'data/usda');
  const file = join(folder, basename(url));
  if (!existsSync(file)) {
    console.log(`Downloading ${basename(url)}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`The USDA site answered ${response.status} for ${url}`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${file}.part`, Buffer.from(await response.arrayBuffer()));
    renameSync(`${file}.part`, file);
  }
  return readFileSync(file);
}

/** Whether there's a list that has every table the app needs. */
function isBuilt(file: string): boolean {
  if (!existsSync(file)) return false;
  const db = new DatabaseSync(file, { readOnly: true });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  db.close();
  return schema.match(/(?<=CREATE TABLE )\w+/g)!.every((table) => tables.some(({ name }) => name === table));
}

async function main() {
  const file = join(root, 'assets/reference.db');
  const installing = process.argv.includes('--if-missing');
  if (installing && isBuilt(file)) return;

  const exercises = readExercises();
  let lists: Lists | undefined;
  if (!installing && !process.argv.includes('--no-foods')) {
    const nutrients = new Map<number, UsdaNutrient>();
    const survey = readSurveyFoods(unzip(await download(downloads.survey), /\.json$/), nutrients);
    const standard = readStandardReference(await download(downloads.standard), nutrients);
    lists = { survey, standard, nutrients };
    check(lists);
  }

  // Build beside the old file and swap at the end, so a failure never leaves the app without a list.
  const { skipped, unknown } = build(`${file}.new`, exercises, lists);
  if (unknown.length > 0) throw new Error(`data/foods.txt has names that USDA doesn't: ${unknown.join('; ')}`);
  renameSync(`${file}.new`, file);

  const foods = lists ? lists.survey.length + lists.standard.length - skipped : 0;
  const size = (statSync(file).size / 1e6).toFixed(1);
  console.log(
    `assets/reference.db is ready: ${exercises.length} exercises and ${foods.toLocaleString()} foods, ${size} MB.`,
  );
  if (skipped > 0) console.log(`Left out ${skipped} foods with no value for energy, protein, carbohydrate or fat.`);
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  main().catch((error: Error) => {
    console.error(`\n${error.message}\n`);
    console.error(
      'The food list was not changed. The top of scripts/build-reference.ts says how to add the files by hand.',
    );
    process.exit(1);
  });
}
