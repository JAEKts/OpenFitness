import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { carbsLeaveOutFiber, isStoreMade, readBarcode, showBarcode } from '../src/lib/barcode.ts';
import { misfit, misfitText, tooMuchText } from '../src/lib/label.ts';
import { askOpenFoodFacts, readAnswer } from '../src/lib/open-food-facts.ts';

test('every kind of barcode on food reads as one number', () => {
  assert.equal(readBarcode('042100005264'), '0042100005264', 'UPC-A, as on most US food');
  assert.equal(readBarcode('0 42100 00526 4'), '0042100005264', 'typed the way it’s printed');
  assert.equal(readBarcode('0042100005264'), '0042100005264', 'the same one, as some phones report it');
  assert.equal(readBarcode('04252614'), '0042100005264', 'UPC-E, the short form of the same number');
  assert.equal(readBarcode('4006381333931'), '4006381333931', 'EAN-13');
  assert.equal(readBarcode('96385074'), '96385074', 'EAN-8 stays short');
  assert.equal(readBarcode('01234565'), '0012345000065', 'UPC-E ending in 5 to 9');
  // Typos and other codes
  for (const wrong of ['042100005265', '4006381333932', '96385075', '12345', '', 'hello', '00012345678905678']) {
    assert.equal(readBarcode(wrong), null, `“${wrong}” isn’t one`);
  }
});

test('a barcode shows the way it is printed', () => {
  assert.equal(showBarcode('0042100005264'), '0 42100 00526 4');
  assert.equal(showBarcode('4006381333931'), '4 006381 333931');
  assert.equal(showBarcode('96385074'), '9638 5074');
  for (const code of ['0042100005264', '4006381333931', '96385074']) assert.equal(readBarcode(showBarcode(code)), code);
});

test('a number a store made up for one pack is recognized', () => {
  const codes = ['0212345067890', '2012345067890', '0042100005264', '9780201379624', '22345672'];
  assert.deepEqual(codes.map(isStoreMade), [true, true, false, false, false]);
});

test('fiber is only left out of the carbs where labels do that', () => {
  assert.deepEqual(
    ['0042100005264', '0860000123456', '4006381333931', '3017620422003', '5012345678900', '8901234567890'].map(
      carbsLeaveOutFiber,
    ),
    [false, false, true, true, true, false],
  );
});

test('calories that can’t come from the rest of the label are pointed out', () => {
  const label = (kcal: number, fat: number, carbs: number, fibre: number, protein: number) => ({
    kcal,
    fat,
    carbs,
    fibre,
    protein,
  });
  // Real labels, with their rounding
  assert.equal(misfit(label(190, 16, 8, 2, 7)), null, 'peanut butter');
  assert.equal(misfit(label(0, 0, 0, 0, 0)), null, 'water');
  assert.equal(misfit(label(5, 0, 1, 0, 0)), null, 'a pickle');
  assert.equal(misfit(label(70, 2, 13, 3, 3)), null, 'seeded bread');
  assert.equal(misfit(label(60, 0, 27, 17, 1)), null, 'a high-fiber wrap, with the fiber left out');
  assert.equal(misfit({ ...label(150, 8, 12, 0, 8), protein: null }), null, 'nothing to compare with');
  // A typo, and food where it’s right
  assert.deepEqual(misfit(label(9, 6, 0, 4, 8)), { sum: 86, isLow: true }, '9 in place of 90 or more');
  assert.match(misfitText(label(20, 0, 18, 0, 0))!, /about 72 kcal.*sugar alcohols/);
  assert.match(misfitText(label(150, 0, 13, 0, 2))!, /about 60 kcal.*alcohol\. Otherwise/);
});

test('a serving can’t have more in it than it weighs', () => {
  const macros = { kcal: 200, protein: 8, carbs: 21, fibre: 3, fat: 12 };
  assert.equal(tooMuchText(macros, 45, 'g'), null);
  assert.match(tooMuchText(macros, 4, 'g')!, /more than 4 g can have/, 'a digit short');
  assert.equal(
    tooMuchText({ kcal: 120, protein: 0, carbs: 0, fibre: null, fat: 14 }, 14, 'g'),
    null,
    'oil, which is all fat',
  );
  assert.match(tooMuchText({ kcal: 4200, protein: null, carbs: 10.5, fibre: null, fat: null }, 100, 'ml')!, /100 ml/);
  assert.equal(
    tooMuchText({ kcal: 5, protein: 0, carbs: 1, fibre: 0, fat: 0 }, 0.5, 'g'),
    null,
    'rounded up on a tiny serving',
  );
});

const answer = (product: object) => ({
  product: { product_name: 'Hazelnut spread', brands: 'Nutbrand, Other', ...product },
});
const nutriments = {
  'energy-kcal_100g': 539,
  proteins_100g: 6.3,
  carbohydrates_100g: 57.5,
  fat_100g: 30.9,
  fiber_100g: '3.4',
  sodium_100g: 0.0428,
};

test('an answer from Open Food Facts turns into a food', () => {
  const read = readAnswer(
    '0042100005264',
    answer({ nutriments, serving_size: '2 Tbsp (37 g)', serving_quantity: '37', serving_quantity_unit: 'g' }),
  );
  assert.equal(read.found, 'yes');
  if (read.found !== 'yes') return;
  const { per100, ...food } = read.food;
  assert.deepEqual(food, {
    kind: 'branded',
    name: 'Hazelnut spread',
    brand: 'Nutbrand',
    barcode: '0042100005264',
    unit: 'g',
    source: 'open_food_facts',
    sourceRef: '0042100005264',
    serving: { name: '2 tbsp', amount: 37 },
  });
  assert.deepEqual(
    [...per100],
    [
      [208, 539],
      [203, 6.3],
      [205, 57.5],
      [204, 30.9],
      [291, 3.4],
      [307, 42.8],
    ],
  );

  // In Europe the label leaves the fiber out of the carbs, and the serving is often missing.
  const european = readAnswer('4006381333931', answer({ nutriments }));
  assert.equal(european.found === 'yes' && european.food.per100.get(205), 60.9);
  assert.equal(european.found === 'yes' && european.food.serving, null);

  const drink = readAnswer(
    '0042100005264',
    answer({
      nutriments: { energy_100g: 180 },
      product_quantity_unit: 'ml',
      serving_quantity: 355,
      serving_size: '1 can (355 ml)',
      product_name_en: 'Cola',
    }),
  );
  assert.equal(drink.found, 'yes');
  if (drink.found !== 'yes') return;
  assert.deepEqual(
    [drink.food.name, drink.food.unit, drink.food.serving],
    ['Cola', 'ml', { name: '1 can', amount: 355 }],
  );
  assert.equal(Math.round(drink.food.per100.get(208)!), 43, 'from kilojoules');
  assert.equal(drink.food.per100.has(203), false, 'unknown isn’t zero');
});

test('an answer without usable numbers still gives the name', () => {
  const incomplete = { found: 'incomplete', name: 'Hazelnut spread', brand: 'Nutbrand' };
  assert.deepEqual(readAnswer('0042100005264', answer({})), incomplete);
  assert.deepEqual(
    readAnswer('0042100005264', answer({ nutriments: { ...nutriments, 'energy-kcal_100g': 5390 } })),
    incomplete,
  );
  assert.deepEqual(readAnswer('0042100005264', answer({ nutriments: { ...nutriments, fat_100g: 309 } })), incomplete);
  assert.deepEqual(
    readAnswer('0042100005264', answer({ nutriments: { ...nutriments, 'energy-kcal_100g': 'lots', energy_100g: -1 } })),
    incomplete,
  );
  assert.deepEqual(readAnswer('0042100005264', { result: { id: 'product_not_found' } }), { found: 'no' });
});

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

test('asking online copes with whatever comes back', async () => {
  const asked: { url: string; init: RequestInit }[] = [];
  const reply = (make: () => Response | Promise<Response>) => {
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      asked.push({ url, init });
      return make();
    }) as typeof fetch;
    return askOpenFoodFacts('0042100005264', 'OpenFitness/0.2.8 (https://example.org)', 0.05);
  };
  assert.equal((await reply(() => Response.json(answer({ nutriments })))).found, 'yes');
  assert.match(asked[0]!.url, /^https:\/\/world\.openfoodfacts\.org\/api\/v3\.4\/product\/0042100005264\?fields=/);
  assert.equal(new Headers(asked[0]!.init.headers).get('user-agent'), 'OpenFitness/0.2.8 (https://example.org)');
  assert.equal(asked[0]!.init.credentials, 'omit');

  assert.deepEqual(await reply(() => Response.json({}, { status: 404 })), { found: 'no' });
  assert.deepEqual(await reply(() => new Response('busy', { status: 503 })), { found: 'unknown', offline: false });
  assert.deepEqual(await reply(() => new Response('<html>Sign in to this Wi-Fi</html>')), {
    found: 'unknown',
    offline: true,
  });
  assert.deepEqual(await reply(() => Promise.reject(new TypeError('Network request failed'))), {
    found: 'unknown',
    offline: true,
  });

  // Nothing comes back at all. It gives up by itself.
  globalThis.fetch = ((_: string, { signal }: RequestInit) =>
    new Promise((_, reject) => signal!.addEventListener('abort', () => reject(signal!.reason)))) as typeof fetch;
  assert.deepEqual(await askOpenFoodFacts('0042100005264', 'OpenFitness', 0.02), { found: 'unknown', offline: false });
});
