/** What the app calls a nutrient, by USDA's number, where USDA's own name says more than anyone needs. */
const names: Record<number, string> = {
  208: 'Calories',
  205: 'Carbs',
  204: 'Fat',
  269: 'Sugars',
  539: 'Added sugars',
  291: 'Fiber',
  618: 'Omega-6 (linoleic acid)',
  619: 'Omega-3 (linolenic acid)',
  629: 'Omega-3 (EPA)',
  621: 'Omega-3 (DHA)',
  631: 'Omega-3 (DPA)',
  320: 'Vitamin A',
  323: 'Vitamin E',
  328: 'Vitamin D',
  430: 'Vitamin K',
  421: 'Choline',
  435: 'Folate (B9)',
  417: 'Folate, unweighted',
  432: 'Folate from food',
  431: 'Folic acid, added',
  415: 'Vitamin B6',
  418: 'Vitamin B12',
  255: 'Water in food',
};
export const nutrientName = (code: number, official: string) => names[code] ?? official;

/**
 * How the nutrients are laid out on a page. What isn't here comes last, for people who ask for it. Pantothenic acid
 * and manganese are there because USDA only gives them for one in five of its everyday foods.
 */
export const nutrientParts: { title: string; codes: number[] }[] = [
  { title: 'Calories and macros', codes: [208, 203, 205, 291, 269, 539, 204, 221] },
  { title: 'Kinds of fat', codes: [606, 605, 645, 646, 618, 619, 629, 621, 601] },
  { title: 'Vitamins', codes: [320, 404, 405, 406, 415, 435, 418, 401, 328, 323, 430, 421] },
  { title: 'Minerals', codes: [301, 312, 303, 304, 305, 306, 317, 307, 309] },
  { title: 'Other', codes: [262, 255] },
];

const order = nutrientParts.flatMap(({ codes }) => codes);
/** For putting nutrients in the order that the pages have them in. */
export const placeOf = (code: number) => (order.includes(code) ? order.indexOf(code) : order.length);
