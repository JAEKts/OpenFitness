import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';

import { removeFood, replaceFood } from '../src/db/own-foods.ts';
import { keepOnline } from '../src/db/products.ts';
import { barcodeOf, readAnswer, readMatches, searchOpenFoodFacts } from '../src/lib/open-food-facts.ts';
import { asPacked } from '../src/lib/text.ts';
import { freshPhone } from './helpers.ts';

const imported = {
  creator: 'openfoodfacts-contributors',
  created_t: 1740104667,
  serving_size: '100g',
  serving_quantity: 100,
};
const hit = (more: object) => ({ code: '0042100005264', product_name: 'Beef hot dogs', nutriments: {}, ...more });

test('reads what a search in Open Food Facts finds', () => {
  // These are real answers, as they looked in December 2026.
  const matches = readMatches({
    hits: [
      { code: '2000000159287', product_name: 'Costco Hot Dog', product_name_en: 'Costco Hot Dog', _score: 21.09 },
      hit({
        code: '0096619163045',
        brands: ['xx:costco', 'xx:kirkland', 'xx:kirkland-signature'],
        nutriments: { 'energy-kcal_100g': 300 },
      }),
      hit({
        code: '2000000002603',
        product_name: 'Big Mac',
        brands: ["xx:McDonald's"],
        serving_size: '232 g',
        serving_quantity: 232,
        serving_quantity_unit: 'g',
        nutriments: { 'energy-kcal_100g': 228.448275862069 },
      }),
      hit({
        ...imported,
        code: '41022254100927184270028',
        product_name: 'Taco Bell, Crunchwrap Supreme',
        brands: ['xx:Taco Bell'],
        nutriments: { 'energy-kcal_100g': 537 },
      }),
      hit({
        ...imported,
        code: '7565016444989984192284539',
        product_name: 'Chick-Fil-A, Chick Fil A Nuggets',
        brands: ['xx:Chick-Fil-A'],
        nutriments: { 'energy-kcal_100g': 38000 },
      }),
      hit({
        code: '00665636',
        product_name: 'Mandarin Orange Chicken',
        brands: ['xx:trader-joe-s'],
        serving_size: '1 cup (140 g)',
        serving_quantity: 140,
        nutriments: { 'energy-kcal_100g': 228.571 },
      }),
      hit({
        code: '0850068457144',
        product_name: 'Chipotle Veggie Burrito Bowl',
        brands: ['xx:bettr-bowl'],
        serving_size: '1 package (255 g)',
        serving_quantity: 255,
        nutriments: { 'energy-kcal_100g': '168.627450980392' },
      }),
      hit({
        code: 811620021159,
        product_name: 'Fairlife\tCore Power',
        brands: 'fairlife, Core Power',
        serving_size: '1 bottle (414 ml)',
        serving_quantity: 414,
        serving_quantity_unit: 'ml',
        nutriments: { 'energy-kcal_100g': 41.0628 },
      }),
      hit({
        code: '0811620021160',
        product_name: 'Fairlife Core Power',
        brands: 'Fairlife',
        serving_size: '414.0ml',
        serving_quantity: 414,
        serving_quantity_unit: 'ml',
        nutriments: { 'energy-kcal_100g': 41.06 },
      }),
      hit({ code: 'none' }),
      hit({ product_name: '  ' }),
      null,
    ],
  });
  assert.deepEqual(
    matches.map(({ code, name, brand, kcal, per }) => [code, name, brand, kcal && Math.round(kcal), per]),
    [
      ['0096619163045', 'Beef hot dogs', 'Costco', 300, '100 g'],
      ['2000000002603', 'Big Mac', "McDonald's", 530, '232 g'],
      ['41022254100927184270028', 'Crunchwrap Supreme', 'Taco Bell', 537, '1 serving'],
      ['00665636', 'Mandarin Orange Chicken', 'Trader Joe’s', 320, '1 cup'],
      ['0850068457144', 'Chipotle Veggie Burrito Bowl', 'Bettr Bowl', 430, '1 package'],
      // The same again with another barcode is left out.
      ['811620021159', 'Fairlife Core Power', 'Fairlife', 170, '1 bottle'],
      // Without calories, or with impossible ones, it still saves typing the name. So it's there, at the end.
      ['2000000159287', 'Costco Hot Dog', null, null, ''],
      ['7565016444989984192284539', 'Chick Fil A Nuggets', 'Chick-Fil-A', null, ''],
    ],
  );
  assert.equal(matches.at(-1)!.food, null);
  assert.deepEqual(matches[1]!.food, {
    kind: 'branded',
    name: 'Big Mac',
    brand: "McDonald's",
    barcode: null,
    unit: 'g',
    source: 'open_food_facts',
    sourceRef: '2000000002603',
    serving: { name: '1 serving', amount: 232 },
    per100: new Map([[208, 228.448275862069]]),
  });
  for (const odd of [null, {}, { hits: 'none' }, []]) assert.deepEqual(readMatches(odd), []);
});

test('undoes the mistake in the restaurant food that was added in February 2025', () => {
  // As it is there. The numbers are for 100 g, but were saved as what's in the whole sandwich.
  const whopper = {
    product_name: 'Burger King, Whopper Sandwich',
    brands: 'Burger King',
    serving_size: '249.00000000000003g',
    serving_quantity: 249,
    creator: 'openfoodfacts-contributors',
    created_t: 1740082300,
    last_modified_t: 1740082303,
    nutriments: {
      'energy-kcal_100g': 82.3293172690763,
      proteins_100g: 4.41767068273092,
      sodium_100g: 0.135341365461847,
    },
  };
  const read = (code: string, change: object = {}) => {
    const result = readAnswer(code, { product: { ...whopper, ...change } });
    assert.equal(result.found, 'yes');
    if (result.found !== 'yes') throw new Error();
    const { unit, serving, per100 } = result.food;
    const inOne = (id: number) => Math.round((per100.get(id)! * serving!.amount) / 100);
    return { unit, amount: serving!.amount, kcal: inOne(208), protein: inOne(203), sodium: inOne(307) };
  };
  assert.deepEqual(read('9664486401398594432'), { unit: 'g', amount: 249, kcal: 510, protein: 27, sodium: 839 });
  assert.equal(read('83684472470871').kcal, 510, 'some of the made-up numbers are as short as a barcode');
  assert.equal(read('0042100005264').kcal, 510, 'or could even be one');
  // Anything else is what it says, and so is a page that someone changed since.
  assert.equal(read('0042100005264', { product_name: 'Whopper Sandwich' }).kcal, 205);
  assert.equal(read('9664486401398594432', { creator: 'macrofactor' }).kcal, 205);
  assert.equal(read('9664486401398594432', { created_t: 1780000000, last_modified_t: 1780000000 }).kcal, 205);
  assert.equal(read('9664486401398594432', { last_modified_t: 1780000000 }).kcal, 205);

  // Without a known weight, the numbers are for the dish itself, though 108 g of it can't be in 100 g.
  const inside = { proteins_100g: 16, carbohydrates_100g: 71, fat_100g: 21 };
  const dish = (kcal: number) => ({
    serving_size: '100g',
    serving_quantity: 100,
    nutriments: { ...inside, 'energy-kcal_100g': kcal },
  });
  assert.deepEqual(read('41022254100927184270028', dish(537)), {
    unit: 'serving',
    amount: 1,
    kcal: 537,
    protein: 16,
    sodium: NaN,
  });
  const typo = readAnswer('41022254100927184270028', { product: { ...whopper, ...dish(38_000) } });
  assert.equal(typo.found, 'incomplete');
  const pack = readAnswer('0042100005264', { product: { ...whopper, ...dish(537), product_name: 'Whopper' } });
  assert.equal(pack.found, 'incomplete', 'a pack does weigh 100 g');
});

test('food without a barcode is kept once, and only a real barcode is remembered as one', (t) => {
  const { db, cleanUp } = freshPhone();
  t.after(cleanUp);
  const fries = (kcal: number) => {
    const read = readAnswer('202277498898523310060', {
      product: {
        product_name: "McDonald's, French Fries, Medium",
        brands: "McDonald's",
        nutriments: { 'energy-kcal_100g': kcal },
      },
    });
    assert.equal(read.found, 'yes');
    return read.found === 'yes' ? read.food : null!;
  };
  const { name, brand, barcode, sourceRef } = fries(300);
  assert.deepEqual([name, brand], ['French Fries, Medium', "McDonald's"]);
  assert.deepEqual([barcode, sourceRef], [null, '202277498898523310060']);
  assert.deepEqual(['0042100005264', '96385074', '2000000159287', '83684472470871', '1234567'].map(barcodeOf), [
    '0042100005264',
    '96385074',
    null,
    null,
    null,
  ]);

  const day = '2026-12-30';
  const id = keepOnline(db, fries(300), day);
  assert.equal(keepOnline(db, fries(300), day), id, 'the same food again');
  const changed = keepOnline(db, fries(320), day);
  assert.notEqual(changed, id, 'its page has new numbers');
  assert.equal(keepOnline(db, fries(320), day), changed);
  const corrected = replaceFood(db, changed, { ...fries(330), kind: 'custom', source: 'user' }, day);
  assert.equal(keepOnline(db, fries(300), day), corrected, 'your own numbers win');
  removeFood(db, corrected);
  assert.notEqual(keepOnline(db, fries(300), day), corrected, 'and it comes back after you took it off');
});

test('a dish that someone added by hand takes the place of the one from the old menu', () => {
  const dish = (code: string, product_name: string, kcal: number, more: object = {}) =>
    hit({ code, product_name, brands: ['xx:Panda Express'], nutriments: { 'energy-kcal_100g': kcal }, ...more });
  const old = { ...imported, created_t: 1740082300, last_modified_t: 1740082303, serving_quantity: 162 };
  const matches = readMatches({
    hits: [
      dish('554458661375747', 'Panda Express, Orange Chicken', 147.5, old),
      dish('88117022243686441825', 'Panda Express, Orange Chicken, Kids', 213.8, old),
      dish('2000000150633', 'The Original Orange Chicken', 303, { serving_quantity: 162 }),
    ],
  });
  assert.deepEqual(
    matches.map(({ name, kcal }) => [name, Math.round(kcal!)]),
    [
      ['Orange Chicken, Kids', 561],
      ['The Original Orange Chicken', 491],
    ],
  );
});

test('food from the US comes first there', async () => {
  const kcal = { nutriments: { 'energy-kcal_100g': 100 } };
  const hits = [
    hit({ code: '5060470841423', product_name: 'Mexican chipotle burrito', ...kcal }),
    hit({ code: '0850068457144', product_name: 'Chipotle burrito bowl', ...kcal }),
    hit({ code: '41022254100927184270028', product_name: 'Chipotle, Burrito', ...kcal }),
    hit({ code: '0850068457145', product_name: 'Chipotle bowl' }),
  ];
  globalThis.fetch = (async () => Response.json({ hits })) as typeof fetch;
  const order = async (region: string | null) => {
    const answer = await searchOpenFoodFacts('chipotle burrito', 'OpenFitness', null, region);
    return answer.status === 'found' && answer.matches.map(({ code }) => hits.findIndex((hit) => hit.code === code));
  };
  assert.deepEqual(await order('US'), [1, 2, 0, 3]);
  assert.deepEqual(await order('GB'), [0, 1, 2, 3]);
});

test('nicknames and stores become what the pack says', () => {
  assert.equal(asPacked('Costco glizzy'), 'kirkland hot dog');
  assert.equal(asPacked('Costco glizzy', true), 'costco hot dog', 'Open Food Facts knows the store');
  assert.equal(asPacked('hotdogs, Walmart'), 'hot dogs great value');
  assert.equal(asPacked('Costco food court hot dog', true), 'costco hot dog');
  assert.equal(asPacked('Baby food'), 'baby food');
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  mock.timers.reset();
});

test('looks for the brand when the name finds little, and stays within ten searches a minute', async () => {
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const asked: URL[] = [];
  let reply: (q: string) => Response = () => Response.json({ hits: [hit({})] });
  globalThis.fetch = (async (url: string, { headers }: RequestInit) => {
    asked.push(new URL(url));
    assert.equal(new Headers(headers).get('user-agent'), 'OpenFitness');
    return reply(asked.at(-1)!.searchParams.get('q')!);
  }) as typeof fetch;
  const search = (text: string, food = '', brand = '') => searchOpenFoodFacts(text, 'OpenFitness', { food, brand });
  const queries = () => asked.map((url) => url.searchParams.get('q'));

  await search('Hot “dog”: [x] OR');
  assert.equal(asked[0]!.origin + asked[0]!.pathname, 'https://search.openfoodfacts.org/search');
  assert.deepEqual(queries(), ['hot dog x or'], 'nothing typed can be a command');
  const fields = asked[0]!.searchParams.get('fields')!.split(',');
  for (const field of ['serving_quantity', ...Object.keys(imported), 'last_modified_t'])
    assert.ok(fields.includes(field));
  assert.deepEqual(await search('“…”'), { status: 'found', matches: [] });

  reply = (q) =>
    Response.json({
      hits: [hit(q.includes('brands:') ? { product_name: 'Polish dog' } : { product_name: 'Costco Hot Dog' })],
    });
  const both = await search('Costco glizzy', 'glizzy', 'costco');
  assert.deepEqual(queries().slice(1), ['costco hot dog', 'hot dog brands:*ostco*']);
  assert.deepEqual(both.status === 'found' && both.matches.map(({ name }) => name), ['Costco Hot Dog', 'Polish dog']);

  // Enough by name, or nothing but a brand: that's one search
  const pizza = (name: string) => hit({ product_name: name, nutriments: { 'energy-kcal_100g': 250 } });
  reply = () => Response.json({ hits: ['a', 'b', 'c', 'd', 'e'].map(pizza) });
  await search('costco pizza', 'pizza', 'costco');
  reply = () => Response.json({ hits: [] });
  assert.deepEqual(await search('fairlife', '', 'fairlife'), { status: 'found', matches: [] });
  assert.equal(asked.length, 5);
  await search('7 Eleven taquito, Trader Joe’s', 'taquito', '7 eleven trader joes');
  assert.equal(queries().at(-1), 'taquito brands:*leven* brands:*rader* brands:*oe*');
  assert.equal(asked.length, 7);

  reply = () => new Response('Too many', { status: 429 });
  assert.deepEqual(await search('bread'), { status: 'busy' });
  globalThis.fetch = (() => {
    asked.push(new URL('https://example.org'));
    return Promise.reject(new TypeError('Network request failed'));
  }) as typeof fetch;
  for (let i = asked.length; i < 10; i++) assert.deepEqual(await search('bread'), { status: 'offline' });
  assert.deepEqual(await search('bread'), { status: 'busy' }, 'that was the eleventh');
  assert.equal(asked.length, 10, 'so it wasn’t sent');
  mock.timers.tick(60_000);
  assert.deepEqual(await search('bread'), { status: 'offline' });
});
