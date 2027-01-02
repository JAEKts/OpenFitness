# How the numbers are worked out

What the setup suggests, how the app finds out what you really burn, how much of each nutrient you need, what the app works out during a workout, when to add weight, and where the food comes from.

## How the calories are worked out

The setup adds up three parts and shows each one. The sum is in [`src/lib/needs.ts`](../src/lib/needs.ts).

- **A quiet day at your age and size.** This is the "inactive" equation from the US National Academies' [Dietary Reference Intakes for Energy](https://www.nationalacademies.org/read/26818/chapter/2), published in 2023 and also used in Canada. It comes from people whose burn was measured in daily life. A [test](../tests/setup.test.ts) checks the app against the numbers the report prints. It's for people of 19 and over, so the app gives no number before that.
- **Your walking and workouts.** The report has three more equations, for people who are more active. It puts the first one at [60 to 80 minutes of brisk walking a day](https://www.nationalacademies.org/read/26818/chapter/9) on top of ordinary moving around. The app counts your minutes and lands on a straight line between two equations. That line is the app's own step, not the report's. An hour of lifting counts as an hour of walking.
- **Your goal.** 7,700 kcal for each kilogram to gain or lose. Losing never goes below what your body needs at rest (the [Mifflin-St Jeor formula](https://pubmed.ncbi.nlm.nih.gov/2305711/)), or the [1,500 kcal for men and 1,200 for women](https://pmc.ncbi.nlm.nih.gov/articles/PMC5819889/table/T4) at the low end of the US obesity guideline.

Protein is 1.6 g for each kilogram, because [49 pooled studies](https://pubmed.ncbi.nlm.nih.gov/28698222/) found no extra muscle above that. It stops at 35% of the calories. Fat at 30% and carbs as the rest are the app's own choice.

It's a starting point. One person in three burns more than 340 kcal above or below the equation for men, or 250 for women, which is why the app shows a range. After four weeks, your own food and weigh-ins do better.

## How your real burn is worked out

Eat more than you burn and you gain weight, about a kilogram for every 7,700 kcal. So your food and your weigh-ins together say what you burn. Nutrition researchers use [the same sum](https://pmc.ncbi.nlm.nih.gov/articles/PMC4135491) to work out what people really ate. The code is in [`src/lib/burn.ts`](../src/lib/burn.ts).

The app keeps a running estimate, starting from the equation above. Every day it works out what your weight should do, compares that with your weigh-in, and moves the estimate a little. It keeps track of how sure it is, and shows that as a range.

- **Every past day with food on it counts, unless it looks wrong.** A forgotten dinner would make your burn look lower than it is. So a day more than 30% above or below what you usually eat is left out. "Usually" means the middle one of your days in the two weeks before and after, measured against each day's target, so eating more on days you train isn't odd. Progress lists the days that are left out. Open one to fix it, or let it count if it was right. The rule is in [`src/lib/usual.ts`](../src/lib/usual.ts).
- **If you always log a bit low, it still works.** The burn comes out low by the same share, and so does your target.
- **Your workouts don't need counting.** Whatever they burn shows up in your weight.
- **Your target is checked every four weeks.** Weight swings by [about 0.35% within a normal week](https://pmc.ncbi.nlm.nih.gov/articles/PMC7192384/), more than most people gain in one, and a [study of this kind of estimate](https://pmc.ncbi.nlm.nih.gov/articles/PMC3127505) needed more than four weeks of daily weigh-ins to get within 300 kcal. A check needs 10 days of food and 10 weigh-ins, and leaves a target alone if it's within 100 kcal.

The estimate has been tested on 1,500 simulated people, not in a trial with real ones. They ate about 15% more or less from day to day, forgot a meal on one day in ten, and logged nothing on one in twenty. After four weeks, 9 in 10 of them were within 340 kcal, against 510 for the equation alone. After twelve weeks it was 170, and 230 if the odd days counted too.

## How much of each nutrient you need

The usual targets for fiber, vitamins, minerals and the two essential fats go by your age and sex. They're from the National Academies' [summary tables](https://nap.nationalacademies.org/read/25353/chapter/28), which the US and Canada share, and are in [`src/lib/nutrient-needs.ts`](../src/lib/nutrient-needs.ts). They're for healthy people of 19 and over, not for a pregnancy.

Some nutrients have a limit. Most of those are from the same tables. Vitamin E, niacin, folate and magnesium only have one for what's in pills or added to food, so the app shows none. Three are from elsewhere:

- **Sodium:** 2,300 mg, from the same report, as the amount to go below against long-term disease.
- **Saturated fat:** a tenth of your calories, from the [Dietary Guidelines for Americans](https://www.dietaryguidelines.gov).
- **Caffeine:** 400 mg, which the [FDA](https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much) says most adults handle well.

You can set your own for each of them. It counts from that day on.

A number with a plus means there's more: one of the foods doesn't say how much it has. What's left of a target is then less than it says, as in "<300 left". USDA lists about 65 nutrients for most everyday foods, but a US label only has 15. An average leaves out today and the days that look wrong, the way the burn estimate does.

"Foods with a lot of it" are the everyday foods with the most of a nutrient for their calories, in a portion of about 100 g.

The goal for water starts at 3 liters for men and 2.2 for women. That's what people who drink enough get from [drinks alone](https://www.nationalacademies.org/read/10925/chapter/6), next to the water in their food. It's an average, not a minimum, and thirst is a good guide for most people.

## Records, plates and warm-ups

- **Records.** A set is one when it beats your heaviest weight, your best one-rep max, your most reps without added weight, or your longest time or distance. The first time you do an exercise never counts. The one-rep max is an estimate from sets of up to 12, by Epley's formula: the weight times 1 plus a thirtieth for each rep.
- **Plates.** From the heaviest down, out of the ones you ticked in the settings. If they can't make a weight, the app says how much is missing. The bar is 45 lb or 20 kg until you pick another for an exercise.
- **Warm-ups.** The empty bar for 10, then half the weight for 5, 70% for 3 and 85% for 2, each rounded to what your plates can make. That's a common way to work up to a heavy set, and the app's own choice, not a rule from a study. The code is in [`src/lib/plates.ts`](../src/lib/plates.ts).

## Programs, and when to add weight

- **Programs.** They're the app's own. Each one trains every big muscle at least twice a week, with several sets. [A comparison of 178 studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC10579494/) found that any lifting beats none, that heavier weights did best for strength, and that several sets did best for muscle. So the big lifts come first with fewer reps, and the smaller ones after them with more. They're in [`src/lib/programs.ts`](../src/lib/programs.ts).
- **More weight.** With 6 to 8 reps to aim for, you keep a weight until you get to 8 in every set. Then the app suggests the next one: a smallest plate more on each side, or 5 lb or 2.5 kg for dumbbells and machines. Sets with different weights don't count, and nothing goes up by itself.
- **Next up.** In a program that's the workout you haven't done yet, or else the one you did longest ago. Outside of one, it's only about the templates you used in the last four weeks. One that you keep passing over stops coming up: once you've done another one three times since, it's left out until you do it again. The rules are in [`src/lib/next-up.ts`](../src/lib/next-up.ts).
- **A training week.** If you train on fixed days, you can put one of your templates on each of them. The ones in a folder can take turns too, for a program with an A and a B. It only changes what the app suggests first. A workout you do on another day counts all the same, and when it takes the place of another one, the two change places. One you didn't get to comes up on the free days after it, for as long as that day is nearer than its next one. Every week starts fresh. The rules are in [`src/lib/training-week.ts`](../src/lib/training-week.ts).

## Reports, a goal weight and measurements

- **A month or a year.** One that's still going is next to the same days of the one before. The records are the ones you set in that time, with your best set. A set counts fully for the main muscle of an exercise, and half for the ones that help.
- **When you'd be at a weight.** Your plan's pace is a percentage of your weight, so each week is that much of what you weigh by then. "At how it's going" does the same with the last four weeks. Within half a percent, you're there. More than two years away, it doesn't guess.
- **Measurements.** They don't change your targets or what the app thinks you burn. Body fat from a scale can be off by a lot, so what counts is where it goes over months.

## Where the food comes from

A search shows one line for each everyday food, such as chicken breast, raw or cooked. [`data/foods.txt`](../data/foods.txt) says which entry of USDA's that is, and the numbers are USDA's own. The rest of its list, with dozens of other kinds of chicken breast, is one tap further. If no everyday food fits, the app looks through packaged food too and then asks Open Food Facts, which also has food from restaurants. The search says where every food comes from, and a food's own page has the name that USDA lists it under.

A barcode is looked up in this order, and only the last step goes online:

1. **Food you typed in yourself.** What you copied from the pack in your hand wins from any list.
2. **The built-in list.** Makers send their US labels to USDA, which publishes them as [FoodData Central's branded foods](https://fdc.nal.usda.gov/download-datasets). The app says which year a label is from, since nearly half of them are from 2021.
3. **[Open Food Facts](https://world.openfoodfacts.org).** A free database that anyone can add to. It sees the barcode or the words you searched for, and your internet address, but nothing that you log. Food you pick is kept on the phone, so it's asked only once.

When a label or a recipe changes, only today and later get the new numbers. If the numbers on a label were wrong from the start, you can change the earlier days too.
