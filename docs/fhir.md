# Health records (FHIR)

Settings > Your data > Export > Health records writes what you logged as [FHIR](https://hl7.org/fhir/R4/), the standard that clinics, patient portals and their software use to exchange records. This page says what goes where. It's also the list of the app's own codes: a file names this page wherever it uses one, as `https://github.com/JAEKts/OpenFitness/blob/main/docs/fhir.md`. The code is in [`src/lib/fhir.ts`](../src/lib/fhir.ts).

## The files

| File | What it is |
| --- | --- |
| `.json` | FHIR Release 4 (4.0.1), as one [Bundle](https://hl7.org/fhir/R4/bundle.html) of the type `collection`. This is the one that most software reads |
| `.phr` | The same records with one on each line, the person first and then a cover (a [Composition](https://hl7.org/fhir/R4/composition.html) with LOINC 11503-0). HL7's [guide for personal health records](https://build.fhir.org/ig/HL7/personal-health-record-format-ig/) describes it, and that's still a draft |
| `.zip` and `.sphr` | The same two, locked with a password. [How that works](formats.md#passwords) |

## What goes where

| In the app | Record | Code | Value |
| --- | --- | --- | --- |
| You | Patient | | Your sex, and your name if you typed one |
| Your age | Observation | LOINC 30525-0 | Years, on the day of the export. The app doesn't ask for your birthday, so the file has none |
| Your height | Observation | LOINC 8302-2 | cm |
| A weigh-in | Observation, with FHIR's own [body weight profile](https://hl7.org/fhir/R4/bodyweight.html) | LOINC 29463-7 | lb or kg, as you typed it |
| A blood pressure | Observation, with FHIR's own [blood pressure profile](https://hl7.org/fhir/R4/bp.html) | LOINC 85354-9, with 8480-6 and 8462-4 | mmHg |
| A resting heart rate | Observation, with FHIR's own [heart rate profile](https://hl7.org/fhir/R4/heartrate.html) | LOINC 8867-4 and 40443-4 | Beats a minute |
| Your body fat | Observation | LOINC 41982-0 | % |
| Your waist | Observation | LOINC 8280-0 | in or cm, as you typed it |
| Any other place you measure | Observation | `neck`, `shoulders`, `chest`, `hips`, and `arm`, `forearm`, `thigh` or `calf` with `-left` or `-right` | in or cm, as you typed it |
| Something you added yourself | Observation | None, only the name you gave it | None, only the unit you gave it |
| A day of food | Observation | LOINC 75284-0 | A component for each [nutrient](#nutrients). The text lists every food with its meal and portion, because Release 4 has no record for a single food |
| Your weight goal | Goal | LOINC 90734-5 and `weight-change` | "Gain weight", "Stay at the same weight" or "Lose weight", and % of your weight a week. If you picked a weight to get to, that too, with LOINC 29463-7 |
| Your daily targets | Goal | The codes for nutrients | kcal and g a day |
| Your training days | CarePlan | | Days of the week |
| What you burn | Observation | LOINC 41979-6 | kcal a day, with `burn-low` and `burn-high`. [How it's worked out](how-it-works.md#how-your-real-burn-is-worked-out) |
| A day's note | Observation | LOINC 48767-8 | Your text |
| A workout | Observation | `PAPanel`, from the [US guide for physical activity](https://hl7.org/fhir/us/physical-activity/) | Points to the next three |
| That it was lifting | Observation | LOINC 73985-4 | LOINC LA33433-6 |
| How long it took | Observation | LOINC 55411-3 | Minutes |
| A set | Observation | IEEE 11073 8454344 | The exercise, as `exercise-` and its id, with the name beside it. The muscles are the body site |

The parts of a set:

| In the app | Code | Value |
| --- | --- | --- |
| Which set of the exercise it was | `set-number` | 1, 2, 3 |
| Reps | IEEE 11073 8454548 and LOINC 100298-9 | A whole number |
| Weight | IEEE 11073 8454552 | lb or kg. Below zero, it's how much a machine or band helped |
| Time | LOINC 55411-3 | Seconds |
| Distance | IEEE 11073 8454247 | Meters |
| Effort (RPE) | LOINC 82289-0 | Out of 10 |
| What kind of set it was | `set-kind` | `set-kind-warmup`, `set-kind-drop` or `set-kind-failure`. A normal set doesn't have one |
| Superset | `superset` | A number. Exercises of one workout with the same number were done in turns |
| Rest after the set | `rest` | Seconds |

Templates, recipes, photos and settings stay out. [A full copy](formats.md#a-full-copy) has them.

## Reading the files

- **`>=` means at least that much.** One of the day's foods doesn't list that nutrient, so the real amount is higher. A nutrient that none of them lists isn't there at all.
- **Ids stay the same.** A weigh-in, a day or a set has the same id in every file from the same phone. A program that already has it can replace it, and doesn't get it twice.
- **Days are the ones on your phone.** Times are in UTC.
- **Units are [UCUM](https://ucum.org) codes**, such as `[lb_av]` for pounds and `kcal/(24.h)` for calories a day.

## Nutrients

LOINC has a code for these:

| Nutrient | Unit | Code |
| --- | --- | --- |
| Energy | kcal | LOINC 75298-0 |
| Protein | g | LOINC 75299-8 |
| Carbohydrate | g | LOINC 75296-4 |
| Fat, total | g | LOINC 75297-2 |
| Dietary fiber | g | LOINC 81133-1 |
| Saturated fat | g | LOINC 81033-3 |
| Monounsaturated fat | g | LOINC 81897-1 |
| Polyunsaturated fat | g | LOINC 81131-5 |
| Cholesterol | mg | LOINC 81021-8 |
| EPA 20:5 n-3 | g | LOINC 81029-1 |
| DHA 22:6 n-3 | g | LOINC 81037-4 |
| Vitamin A, RAE | mcg | LOINC 81072-1 |
| Vitamin E (alpha-tocopherol) | mg | LOINC 81076-2 |
| Vitamin D (D2 + D3) | mcg | LOINC 81929-2 |
| Vitamin K1 (phylloquinone) | mcg | LOINC 81078-8 |
| Vitamin C | mg | LOINC 81074-7 |
| Thiamin (B1) | mg | LOINC 81927-6 |
| Riboflavin (B2) | mg | LOINC 81070-5 |
| Niacin (B3) | mg | LOINC 81135-6 |
| Vitamin B6 | mg | LOINC 81064-8 |
| Folate, total | mcg | LOINC 81066-3 |
| Vitamin B12 | mcg | LOINC 81062-2 |
| Calcium | mg | LOINC 81137-2 |
| Iron | mg | LOINC 81082-0 |
| Magnesium | mg | LOINC 81005-1 |
| Phosphorus | mg | LOINC 81132-3 |
| Potassium | mg | LOINC 81010-1 |
| Sodium | mg | LOINC 81011-9 |
| Zinc | mg | LOINC 81089-5 |
| Copper | mg | LOINC 81027-5 |
| Selenium | mcg | LOINC 81087-9 |
| Caffeine | mg | LOINC 80489-8 |
| Trans fat | g | LOINC 81034-1 |
| Pantothenic acid (B5) | mg | LOINC 81068-9 |
| Manganese | mg | LOINC 81007-7 |

It has none for the others, so they have the app's own code: `nutrient-` and [USDA's number](https://fdc.nal.usda.gov) for it.

| Nutrient | Unit | Code |
| --- | --- | --- |
| Alcohol | g | `nutrient-221` |
| Sugars, total | g | `nutrient-269` |
| Water | g | `nutrient-255` |
| Butyric acid 4:0 | g | `nutrient-607` |
| Caproic acid 6:0 | g | `nutrient-608` |
| Caprylic acid 8:0 | g | `nutrient-609` |
| Capric acid 10:0 | g | `nutrient-610` |
| Lauric acid 12:0 | g | `nutrient-611` |
| Myristic acid 14:0 | g | `nutrient-612` |
| Palmitic acid 16:0 | g | `nutrient-613` |
| Stearic acid 18:0 | g | `nutrient-614` |
| Palmitoleic acid 16:1 | g | `nutrient-626` |
| Oleic acid 18:1 | g | `nutrient-617` |
| Gadoleic acid 20:1 | g | `nutrient-628` |
| Erucic acid 22:1 | g | `nutrient-630` |
| Linoleic acid 18:2 | g | `nutrient-618` |
| Linolenic acid 18:3 | g | `nutrient-619` |
| Parinaric acid 18:4 | g | `nutrient-627` |
| Arachidonic acid 20:4 | g | `nutrient-620` |
| DPA 22:5 n-3 | g | `nutrient-631` |
| Retinol | mcg | `nutrient-319` |
| Alpha-carotene | mcg | `nutrient-322` |
| Beta-carotene | mcg | `nutrient-321` |
| Beta-cryptoxanthin | mcg | `nutrient-334` |
| Lycopene | mcg | `nutrient-337` |
| Lutein + zeaxanthin | mcg | `nutrient-338` |
| Vitamin E, added | mg | `nutrient-573` |
| Folate, DFE | mcg | `nutrient-435` |
| Folic acid | mcg | `nutrient-431` |
| Food folate | mcg | `nutrient-432` |
| Vitamin B12, added | mcg | `nutrient-578` |
| Choline, total | mg | `nutrient-421` |
| Theobromine | mg | `nutrient-263` |
| Sugars, added | g | `nutrient-539` |

## Check a file

"Check the health records" in the Actions tab makes files from made-up data with everything in them, and runs [HL7's own validator](https://github.com/hapifhir/org.hl7.fhir.core) on them. Run it after you change `src/lib/fhir.ts`. For a file with your own data, use the validator on your own computer, because the one on the web sends the file to a server:

```sh
java -jar validator_cli.jar openfitness-2026-12-30.json -version 4.0.1
```

## Notices

This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief Institute, Inc.

UCUM is copyright © Regenstrief Institute, Inc. and available under the license at https://ucum.org/license.
