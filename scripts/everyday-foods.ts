/**
 * Helps the food search guess what you mean. USDA's names don't say which of its sixteen whole eggs
 * people usually eat, and they leave out everyday words such as "coke" and "bell pepper".
 */

/**
 * Plain versions of common foods, by USDA's exact names. Search puts these first, in this order.
 * They only move up in searches they already match, so adding one here can't make a food turn up
 * where it shouldn't. "npm run foods" says if a name doesn't exist.
 */
export const everyday = `
Egg, whole, boiled or poached
Egg, whole, fried with oil
Egg, whole, fried no added fat
Egg omelet or scrambled egg, no added fat
Egg omelet or scrambled egg, made with butter
Egg, white, cooked, no added fat
Egg, white only, raw

Chicken breast, baked, broiled, or roasted, skin not eaten, from raw
Chicken breast, grilled without sauce, skin not eaten
Chicken breast, rotisserie, skin not eaten
Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw
Chicken wing, baked, broiled, or roasted, from raw
Chicken nuggets, from frozen
Turkey, ground
Turkey, light meat, roasted, skin not eaten
Turkey, prepackaged or deli, luncheon meat
Beef, ground
Beef, roast
Beef, steak, sirloin, lean only eaten
Beef, steak, ribeye, lean and fat eaten
Pork, chop, lean only eaten
Pork, tenderloin
Pork sausage
Bacon, type of meat not specified, cooked
Ham
Ham, prepackaged or deli, luncheon meat
Hot dog, beef

Fish, salmon, baked or broiled
Fish, salmon, grilled
Fish, salmon, canned
Fish, salmon, smoked
Fish, tuna, canned
Fish, tuna, cooked
Fish, cod, baked or broiled
Fish, tilapia, baked or broiled
Shrimp, steamed or boiled
Shrimp, grilled

Tofu, extra firm, prepared with nigari
Hummus, plain
Lentils, from dried, no added fat
Black beans, from canned, no added fat
Black beans, from dried, no added fat
Chickpeas, from canned, no added fat
Refried beans

Milk, whole
Milk, reduced fat (2%)
Milk, low fat (1%)
Milk, fat free (skim)
Almond milk, unsweetened
Oat milk
Soy milk, unsweetened
Yogurt, whole milk, plain
Yogurt, low fat milk, plain
Yogurt, Greek, nonfat milk, plain
Yogurt, Greek, low fat milk, plain
Yogurt, Greek, whole milk, plain
Cheese, Cheddar
Cheese, Mozzarella, part skim
Cheese, American
Cheese, Swiss
Cheese, Feta
Cheese, Parmesan, dry grated
Cheese, cottage, low fat
Cream cheese, regular, plain
Cream, half and half
Cream, heavy
Butter, stick

Rice, white, cooked, no added fat
Rice, brown, cooked, no added fat
Pasta, cooked
Pasta, whole grain, cooked
Noodles, cooked
Quinoa, no added fat
Oatmeal, regular or quick, made with water, no added fat
Oatmeal, regular or quick, made with milk, no added fat
Oats, raw
Cereal, granola
Cereal, corn flakes, plain
Cereal, O's, plain
Bread, white
Bread, whole wheat
Bread, sour dough
Bread, multigrain
Bagel
Wheat flour, white, all-purpose, enriched, bleached
Tortilla, flour
Tortilla, corn
Roll, white, hamburger bun
Pancakes, plain
Waffle, plain
Crackers, saltine
Rice cake

Potato, baked, peel eaten
Potato, french fries, fast food
Potato chips, plain
Tortilla chips, plain
Sweet potato, baked, no added fat
Broccoli, raw
Broccoli, fresh, cooked, no added fat
Cauliflower, raw
Spinach, raw
Kale, raw
Carrots, raw
Tomatoes, raw
Onions, raw
Garlic, raw
Peppers, sweet, red, raw
Peppers, sweet, green, raw
Cucumber, raw
Celery, raw
Lettuce, raw
Cabbage, green, raw
Mushrooms, raw
Green beans, fresh, cooked, no added fat
Asparagus, fresh, cooked, no added fat
Corn, frozen, cooked, no added fat
Avocado, raw
Lettuce, salad with assorted vegetables including tomatoes and/or carrots, no dressing

Apple, raw
Banana, raw
Orange, raw
Strawberries, raw
Blueberries, raw
Raspberries, raw
Grapes, raw
Watermelon, raw
Pineapple, raw
Mango, raw
Peach, raw
Pear, raw
Kiwi fruit, raw
Raisins

Peanut butter
Almond butter
Almonds, unsalted
Cashews, unsalted
Walnuts, excluding honey roasted
Peanuts, roasted, salted
Mixed nuts, with peanuts, salted

Olive oil
Canola oil
Mayonnaise, regular
Ketchup
Mustard
Soy sauce
Salsa, red
Honey
Sugar, white, granulated or lump
Jam

Pizza, cheese, from restaurant or fast food, medium crust
Pizza with pepperoni, from restaurant or fast food, medium crust
Hamburger, from fast food, 1 medium patty
Cheeseburger, from fast food, 1 medium patty
Macaroni or noodles with cheese
Popcorn, microwave, plain
Ice cream, vanilla
Cookie, chocolate chip
Dark chocolate candy

Nutritional powder mix, whey based, type not specified
Nutritional powder mix, protein, type not specified

Coffee, brewed
Coffee, Latte
Coffee, Cappuccino
Tea, hot, leaf, black
Tea, hot, leaf, green
Water, tap
Orange juice, 100%, canned, bottled or in a carton
Apple juice, 100%
Soft drink, cola
Soft drink, cola, diet
Energy Drink
Beer
Beer, light
Wine, red
Wine, white
`
  .split('\n')
  .filter(Boolean);

/** Everyday words that USDA doesn't use, and the foods that should turn up for them. */
export const alsoCalled: [foods: RegExp, words: string][] = [
  [/^Soft drink, cola/, 'coke pepsi'],
  [/^Soft drink/, 'soda pop'],
  [/^Peppers, (sweet|red|green)/, 'bell pepper peppers capsicum'],
  [/^(Hamburger|Cheeseburger)/, 'burger'],
  [/^Pasta, (whole grain, )?cooked$/, 'spaghetti penne macaroni noodles'],
  [/^Macaroni or noodles with cheese/, 'mac and cheese'],
  [/^Cereal, O's/, 'cheerios'],
  [/^Cereal, rice crispy/, 'rice krispies'],
  [/^Bread, sour dough/, 'sourdough'],
  [/^Nutritional powder mix, whey/, 'whey protein powder shake'],
  [/^Nutritional powder mix, .*protein/, 'protein powder shake'],
  [/^Mayonnaise/, 'mayo'],
  [/^Chickpeas/, 'garbanzo'],
  [/^Oatmeal/, 'porridge'],
  [/^Yogurt/, 'yoghurt'],
  [/^Potato chips/, 'crisps'],
  [/^Shrimp/, 'prawns'],
  [/^(Beef|Turkey|Chicken|Pork|Lamb), ground/, 'mince minced'],
  [/^Doughnut/, 'donut'],
  [/omelet/i, 'omelette'],
  [/^Eggplant/, 'aubergine'],
  [/zucchini/i, 'courgette'],
];
