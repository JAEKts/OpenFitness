# The files that come in and go out

What you log is yours. Whatever goes into this app can come out again, in a format that something else reads, and every format is written down here.

| Where it goes | File | In the app |
| --- | --- | --- |
| [Another phone, or this one again](#a-full-copy) | `.db` | Settings > Your data > Save a copy |
| [A doctor, dietitian or coach](#the-summary) | `.pdf` | Settings > Your data > Export |
| [A spreadsheet or an AI](#csv-files) | `.zip` with CSV files | The same page |
| [Another workout app](#workouts-for-another-app) | `.csv` | The same page |
| [Health records](fhir.md) | `.json` or `.phr` | The same page |
| [Other health apps on the phone](#health-connect) | None, Android passes it on | Settings > Health Connect |

## What the app reads

| From | File | Where it comes from |
| --- | --- | --- |
| Strong | `.csv`, in its newest layout and three older ones | Strong's Settings > Export Data |
| Strong | The text of a workout you share | Pasted, one or several at a time |
| Hevy | `.csv` | Hevy's Settings > Export & Import Data > Export Data > Export Workouts |
| Hevy | `.csv` with your measurements | The same place > Export Measurements |
| Cronometer | `.csv` with your food | Its website, in your account's settings > Export Data > Export Servings |
| Cronometer | `.csv` with your weight and measurements | The same place > Export Biometrics |
| A web page | Any page that describes its recipe with [schema.org/Recipe](https://schema.org/Recipe) | A link that you paste, or share from your browser |
| A recipe | Its ingredients as text, each on a line of its own | Pasted or shared |
| Anything else | `.csv` with a column for the date and one for each measurement, such as `waist (in)` | A spreadsheet of your own |
| OpenFitness | A full copy, or either of its own workout files | Settings > Your data |

Reading the same file twice adds nothing the second time, and neither does reading a workout from Strong that Hevy had taken over. Exercises are matched by name with the ones the app knows, and one that it doesn't know becomes your own. For measurements, a day that has one already keeps its own. What Cronometer measures and the app doesn't, such as sleep, becomes a measurement of your own.

Each food from Cronometer becomes one of your own, with everything that's known about it, so your days keep the totals they had. Plain water goes with the water. A day that you've already logged food on here stays the way it is.

An ingredient such as "1 (14.5 ounce) can diced tomatoes, drained" is matched with a food in the app's list and gets a weight: the one it says itself, or the one that the list has for a cup, a clove or a large one. What's a guess is at the top, to look at before you save. The page's own numbers aren't used, and its instructions stay where they are, behind a link.

The code is in [`src/lib/strong.ts`](../src/lib/strong.ts), [`src/lib/hevy.ts`](../src/lib/hevy.ts), [`src/lib/exercise-names.ts`](../src/lib/exercise-names.ts), [`src/lib/cronometer.ts`](../src/lib/cronometer.ts), [`src/lib/read-measurements.ts`](../src/lib/read-measurements.ts), [`src/lib/recipe-page.ts`](../src/lib/recipe-page.ts) and [`src/lib/ingredient.ts`](../src/lib/ingredient.ts).

## A full copy

`openfitness-2026-12-30.db` is the app's own database with everything in it, and restoring it puts all of it back. It's an SQLite 3 file, so [DB Browser for SQLite](https://sqlitebrowser.org) and most programming languages open it. [`src/db/schema.ts`](../src/db/schema.ts) explains every table and column.

Your photos are in it as well, as JPEGs in the table `photo`, unless you leave them out. They'd fill up the backup that your phone makes by itself, so on the phone they have a file of their own that it skips. Without a copy, a lost phone means lost photos.

The app can also save one by itself, every day or every week, in a folder you pick. Those are called `openfitness-auto-2026-12-30.db`, and it keeps the latest five.

A copy has no password. Keep it somewhere only you can open, or leave the photos out.

## The summary

`openfitness-2026-12-30.pdf` has two pages, or a few more if there's a lot to list: body weight, measurements, food, energy burned, training, other nutrients next to the US Daily Values, and the foods with the most calories. It says how many days it's based on, and the days that [look wrong](how-it-works.md#how-your-real-burn-is-worked-out) are left out of the averages. It's on US Letter paper if you use pounds and on A4 if you use kilograms.

## CSV files

`openfitness-2026-12-30.zip` has five files. `days.csv`, `food.csv` and `measurements.csv` are for spreadsheets and an AI, and start with a mark that tells Excel they're UTF-8. An empty cell means that it isn't known, which is not the same as zero. Weights are in your own unit, and the heading says which.

**`days.csv`** has a row for each day with something on it:

| Column | What it is |
| --- | --- |
| Date | As year-month-day, on your phone's clock |
| Body weight | What you typed in |
| Weight trend | The same without most of the daily swings |
| Eaten, Protein, Carbs, Fiber, Fat | The day's total |
| Counts for averages | "no" for today, and for days so far from your usual that something is probably missing |
| Water | What you drank, if you keep track of it |
| Target, Target protein, Target carbs, Target fat | What you aimed for that day, training days included |
| Burned, Burned at least, Burned at most | What the app thinks you burn a day, and its likely range |
| Workouts, Minutes | How many you finished, and how long they took together |
| Working sets, Weight lifted | Without warm-ups. Weight lifted is weight times reps |
| Note | Your note on that day |

**`food.csv`** has a row for each food:

| Column | What it is |
| --- | --- |
| Date, Time logged, Meal | Time logged is when you added it, not when you ate it |
| Food, Brand | |
| Portion, Amount, Unit | As you logged it, then in g or ml |
| Source | USDA, USDA (label), Open Food Facts or Typed in |
| A column for each nutrient | For the amount you ate. Only the nutrients that at least one of the foods has |
| Has more of | Nutrients that an ingredient of a recipe doesn't list, so the real amount is higher |

**`workouts.csv`** has a row for each set, with the columns that Hevy exports: `title`, `start_time`, `end_time`, `description`, `exercise_title`, `superset_id`, `exercise_notes`, `set_index`, `set_type`, `weight_kg` or `weight_lbs`, `reps`, `distance_km` or `distance_miles`, `duration_seconds` and `rpe`. OpenFitness reads it too.

**`measurements.csv`** has a row for each measurement, with its date, time, name, value and unit. A blood pressure has its second number under "Lower number". Body weight is in `days.csv`.

**`about.txt`** says the same as this page in a few lines, for an AI that only gets the file.

A text that a spreadsheet would run as a formula, such as a food called `=Shake`, gets a `'` in front.

## Workouts for another app

`openfitness-workouts-2026-12-30.csv` is laid out like a file from Strong, because most workout apps import that. It's the only layout that Hevy takes. Semicolons separate the columns: `Date`, `Workout Name`, `Exercise Name`, `Set Order`, `Weight`, `Weight Unit`, `Reps`, `RPE`, `Distance`, `Distance Unit`, `Seconds`, `Notes`, `Workout Notes` and `Workout Duration`.

- **Weights are always in kilograms**, with enough digits that pounds come out exact again.
- **Set Order** is a number, or `W` for a warm-up, `D` for a drop set and `F` for a set to failure.
- **Exercises have the names that Hevy uses**, where it has the same one.
- **Help from a machine is a plain number.** Strong writes 40 lb of help on an assisted pull-up as 40, and only the exercise's name says which way it counts.

Supersets don't fit in this layout. They're in the other files.

## Passwords

A password locks a file with AES-256. The app doesn't keep it, so nobody can open the file without it, and that includes you.

- **PDF:** any current PDF reader asks for the password (PDF 2.0, revision 6).
- **The others** go in a zip file with WinZip's AE-2 encryption. [7-Zip](https://www.7-zip.org) opens it on Windows and Linux, and [Keka](https://www.keka.io) on a Mac. The names of the files in it stay readable. A locked `.phr` ends in `.sphr`.

A password can only have letters, digits and signs without accents, since programs disagree on how to read the others. The key is made from random numbers that SQLite's generator gives, which starts from the phone's own. The code is in [`src/lib/pdf-lock.ts`](../src/lib/pdf-lock.ts) and [`src/lib/zip.ts`](../src/lib/zip.ts), on top of [noble's](https://paulmillr.com/noble/) ciphers.

## Health Connect

The part of Android 14 and newer where health apps share with each other, on the phone itself. Nothing goes in until you turn it on, and Android asks you as well. Once it's on, everything you've logged goes in, and every change follows within seconds. Turn it off, and the app takes it all out again.

| What you turn on | What it becomes there | What's in it |
| --- | --- | --- |
| Workouts | Exercise session, as strength training | Name, start and end, and your note with all working sets below it |
| Food | Nutrition, one for each food | Name, meal, calories, and up to 33 nutrients. One that isn't known stays out |
| Weight and body fat | Weight, body fat | The number and when you typed it in |
| Water | Hydration | How much |

The other way around, the app can take over weight and body fat that another app put there, such as the one of a smart scale. It takes the first of each day, from the last 30 days, on days without a number of your own. Those don't go back in.

The code is in [`src/db/health.ts`](../src/db/health.ts) and [`modules/health-connect`](../modules/health-connect).
