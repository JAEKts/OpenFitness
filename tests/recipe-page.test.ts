import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getRecipe } from '../src/db/recipes.ts';
import { matchIngredient, matchWith, saveMatches } from '../src/db/recipe-match.ts';
import { unpackText } from '../src/lib/bytes.ts';
import { readIngredient, unitOf } from '../src/lib/ingredient.ts';
import { addressIn, readPasted, readRecipePage } from '../src/lib/recipe-page.ts';
import { fixture, freshPhone, usdaFoods } from './helpers.ts';

const phone = freshPhone();
after(phone.cleanUp);
const { db, ref } = phone;

const short = (line: string) => {
  const { quantity, unit, size, grams, name } = readIngredient(line);
  return [quantity, unit, name, ...(size || grams !== null ? [size ?? Math.round(grams!)] : [])];
};

test('how much, and of what', () => {
  const lines: [string, ReturnType<typeof short>][] = [
    ['2 cups all-purpose flour', [2, 'cup', 'all-purpose flour']],
    ['1½ teaspoons kosher salt', [1.5, 'teaspoon', 'kosher salt']],
    ['1-1/2 lbs ground beef', [1.5, 'lb', 'ground beef']],
    ['400g spaghetti', [400, 'g', 'spaghetti']],
    ['1,5 dl milk', [1.5, 'dl', 'milk']],
    ['2 to 3 cloves garlic, minced', [2.5, 'clove', 'garlic']],
    ['2 garlic cloves', [2, 'clove', 'garlic']],
    ['3 large eggs, beaten', [3, null, 'eggs', 'large']],
    ['½ cup of brown sugar, packed', [0.5, 'cup', 'brown sugar']],
    ['1 T butter', [1, 'tablespoon', 'butter']],
    ['1 t vanilla extract', [1, 'teaspoon', 'vanilla extract']],
    ['2 fl. oz. lemon juice', [2, 'fl oz', 'lemon juice']],
    ['half a lemon', [0.5, null, 'lemon']],
    ['a few sprigs of thyme', [3, 'sprig', 'thyme']],
    ['a pinch of salt', [1, 'pinch', 'salt']],
    ['1 dozen eggs', [12, null, 'eggs']],
    ['▢ 1 tablespoon soy sauce', [1, 'tablespoon', 'soy sauce']],
    ['1 cup plus 2 tablespoons sugar', [1.125, 'cup', 'sugar']],
    ['200 g / 7 oz dark chocolate', [200, 'g', 'dark chocolate']],
    ['1 pound boneless, skinless chicken thighs', [1, 'lb', 'skinless chicken thighs']],
    ['Juice of 2 limes', [2, null, 'lime juice']],
    ['Salt and pepper to taste', [null, null, 'Salt and pepper']],
    ['Olive oil, for frying', [null, null, 'Olive oil']],
  ];
  for (const [line, read] of lines) assert.deepEqual(short(line), read, line);
});

test('a weight that the line gives itself', () => {
  const lines: [string, ReturnType<typeof short>][] = [
    ['1 (14.5 ounce) can diced tomatoes, drained', [1, 'can', 'diced tomatoes', 411]],
    ['2 (8-oz) packages cream cheese, softened', [2, 'package', 'cream cheese', 454]],
    ['One 28-ounce can crushed tomatoes', [1, 'can', 'crushed tomatoes', 794]],
    ['2 x 400g cans chopped tomatoes', [2, 'can', 'chopped tomatoes', 800]],
    ['2 cans (15 oz each) black beans', [2, 'can', 'black beans', 851]],
    ['1 ½ cups (190 g) bread flour', [1.5, 'cup', 'bread flour', 190]],
    ['1 (2 1/2 to 3 pound) whole chicken', [1, null, 'whole chicken', 1247]],
  ];
  for (const [line, read] of lines) assert.deepEqual(short(line), read, line);
  assert.equal(unitOf('tomatoes'), null);
  assert.equal(unitOf('leaves'), 'leaf');
});

const page = (json: string) => `<html><head><title>Soup | Blog</title>
  <script type="application/ld+json" class="yoast">${json}</script></head><body></body></html>`;

test('a recipe in what a page says about itself', () => {
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', name: 'Blog' },
      {
        '@type': ['Recipe', 'NewsArticle'],
        name: 'Mum&#39;s soup',
        recipeYield: ['6', '6 bowls'],
        recipeIngredient: ['1 &amp;frac12; cups <b>peas</b>', '2&nbsp;eggs', ''],
      },
    ],
  };
  assert.deepEqual(readRecipePage(page(JSON.stringify(graph))), {
    name: "Mum's soup",
    servings: 6,
    ingredients: ['1 ½ cups peas', '2 eggs'],
  });
});

test('a whole page', () => {
  const { name, servings, ingredients } = readRecipePage(fixture('recipe.html'))!;
  assert.deepEqual([name, servings, ingredients.length], ['Weeknight chili', 6, 10]);
  assert.equal(ingredients[6], '½ teaspoon cayenne pepper');
});

test('other ways that pages have it', () => {
  // A line break inside a text isn't allowed, but it happens. And one text with all of them in it.
  const broken =
    '[{"@type":"Recipe","name":"Cake\nwith nuts","recipeYield":"Serves 8 to 10","ingredients":"2 eggs\\n1 cup nuts"}]';
  assert.deepEqual(readRecipePage(page(broken)), {
    name: 'Cake with nuts',
    servings: 8,
    ingredients: ['2 eggs', '1 cup nuts'],
  });
  const old = `<title>Pancakes</title><div itemscope itemtype="http://schema.org/Recipe">
    <span itemprop="recipeYield">4 servings</span>
    <li itemprop="recipeIngredient" class="x">2 <b>eggs</b></li><li itemprop=recipeIngredient>1 cup milk</li></div>`;
  assert.deepEqual(readRecipePage(old), { name: 'Pancakes', servings: 4, ingredients: ['2 eggs', '1 cup milk'] });
  assert.equal(readRecipePage(page('{"@type":"NewsArticle","name":"No food"}')), null);
  assert.equal(readRecipePage(page('{"@type":"Recipe","name":"Empty"}')), null);
  assert.equal(readRecipePage('<html></html>'), null);
});

test('a link or a list, whichever someone pastes', () => {
  assert.equal(addressIn('Look at this: http://example.com/soup?a=1.'), 'https://example.com/soup?a=1');
  assert.equal(addressIn('www.example.com/soup'), 'https://www.example.com/soup');
  assert.equal(addressIn('2 cups flour\n3 eggs'), null);
  assert.deepEqual(readPasted('Ingredients\n2 cups flour\n\nFor the sauce:\n 3 eggs '), ['2 cups flour', '3 eggs']);
});

test('text from another app comes through whole', () => {
  // The way Android's Base64 does it, with URL_SAFE, NO_WRAP and NO_PADDING
  const pack = (text: string) => Buffer.from(text).toString('base64url');
  for (const text of ['2 cups flour\n3 eggs', '½ cup crème fraîche & 100% “love” ~?>>>', 'a', '']) {
    assert.equal(unpackText(pack(text)), text);
  }
  assert.equal(unpackText('%%%'), '');
  assert.equal(unpackText('gA'), '', 'half a letter');
});

test('lines become foods with an amount', () => {
  const find = (line: string) => {
    const { food, amount, isSure } = matchIngredient(db, ref, readIngredient(line));
    const portion = food?.portions.find(({ id }) => id === amount?.portionId)?.name ?? null;
    return [food?.name ?? null, amount && Math.round(amount.amount), portion, isSure];
  };
  assert.deepEqual(find('2 large eggs, beaten'), ['Egg', 100, '1 large', true]);
  assert.deepEqual(find('8 ounces boneless chicken breast'), ['Chicken breast', 227, null, true]);
  assert.deepEqual(find('1/3 cup cooked rice'), ['White rice', 53, '1 cup, cooked', true]);
  assert.deepEqual(find('2 tablespoons extra-virgin olive oil').slice(0, 2), ['Olive oil', 28]);
  // Rice as a part of something else isn't rice.
  assert.equal(find('1 cup chicken rice')[3], false);
  assert.deepEqual(find('1 head broccoli').slice(1), [500, null, false]);
  assert.deepEqual(find('Banana, for serving').slice(0, 2), ['Banana', null]);
  assert.deepEqual(find('1 cup zzz'), [null, null, null, false]);
});

test('another food for a line, and a recipe of all of them', () => {
  const eggs = matchIngredient(db, ref, readIngredient('2 large eggs'));
  const milk = matchWith(db, ref, readIngredient('1 cup oat drink'), usdaFoods(ref, 'milk whole')[0]!.id);
  assert.equal(Math.round(milk.amount!.amount), 244);
  const items = [eggs, milk].map(({ food, amount }) => ({ foodId: food!.id, amount: amount! }));
  const about = { name: 'Custard', servings: 4, address: 'https://example.com/custard' };
  const recipe = getRecipe(db, saveMatches(db, ref, about, items, '2026-03-02'))!;
  assert.deepEqual([recipe.name, recipe.servings, recipe.address], ['Custard', 4, 'https://example.com/custard']);
  assert.deepEqual(recipe.ingredients.map(({ amount }) => Math.round(amount)), [100, 244]); // prettier-ignore
});
