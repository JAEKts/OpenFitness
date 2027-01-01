import type { Day } from './dates.ts';

export type Version = { name: string; day: Day; changes: string[] };

/**
 * What each version brought, the newest first, in words for the people who use it. The app shows it under
 * Settings > About, and the top one goes with the release on GitHub.
 */
export const versions: Version[] = [
  {
    name: '0.10',
    day: '2026-12-31',
    changes: [
      'A new Workouts page: the workout that’s next comes first, with one button to start it',
      'Templates take two lines each, and once you have a few, you can search them by name or exercise',
      'Drawings that show how 203 of the exercises go, and a search for videos of all of them',
      'A new Food page for what you keep: recipes, your own foods, favorites and foods that repeat',
      'Everyday foods with a lot of a nutrient, starting with the one you’re shortest of',
      'Measure anything you like, such as your sleep or your wrist',
      'All measurements on one page, saved together',
      'A shorter Progress: one low chart for each thing, and more about it behind its title',
      'Your own choice of charts on Progress',
      'Finish a workout from the top of its page',
      'Shorter menus, and buttons that stay in sight below a long list',
      'Fixed: with large text, the start of a workout and its length were on top of each other',
      'Fixed: a search for an exercise that isn’t there showed an empty page',
      'Fixed: in January, every date from December had its year, and a chart cut those off',
    ],
  },
  {
    name: '0.9',
    day: '2026-12-31',
    changes: [
      'A calmer Today: what’s left of the day at the top, below it only what you logged, and every number once',
      'The plus is between the tabs, so you can log from all four of them',
      'Your food, weight and measurements from Cronometer',
      'Recipes from a web page, or from a list of ingredients that you paste',
      'Workouts, food, weight and water for the other health apps on your phone, through Health Connect',
      'Your weight and body fat from a smart scale’s app, the same way',
      'Reminders, only for what isn’t logged yet',
      'A widget for your home screen with what’s left of today’s calories and macros',
      'What a portion would leave of today’s calories, while you pick it',
      'A screen reader starts every page with its title, and goes on where you were when you go back',
      'Fixed: in the options of an exercise, the first tap on the next box did nothing while the keyboard was up',
    ],
  },
  {
    name: '0.8',
    day: '2026-12-31',
    changes: [
      'A report for every month and year: workouts, records, food and weight',
      'The muscles you trained, drawn on a body',
      'A weight to get to, and when you’d be there',
      'Measurements such as your waist, body fat and blood pressure, which you can bring over from Hevy',
      'Photos of yourself, with a timer and the last one over it to stand the same way, and two days side by side',
      'Your own choice of what Progress shows, and in what order',
      'Measurements in the files for a doctor, a spreadsheet and health records',
      'A page now scrolls when your finger starts on a box with a number',
    ],
  },
  {
    name: '0.7',
    day: '2026-12-31',
    changes: [
      'Programs for three to six days a week, with a gym, dumbbells or nothing at all',
      'Folders for your templates',
      'A range of reps to aim for, and a hint when it’s time for more weight',
      'The exercise list for just the equipment you have',
      'Your best weight for every number of reps, on an exercise’s page',
      'Workouts and templates as text, to share. Another phone can import a workout from it',
    ],
  },
  {
    name: '0.6',
    day: '2026-12-31',
    changes: [
      'Hold a food on Today to pick several, and copy, move or remove them together',
      'Copy a meal or a whole day from another day',
      'Save foods you often have together, and log them with one tap',
      'Foods that log themselves on the days you choose, such as a vitamin every morning',
      'Water, with a goal for the day',
      'The time you ate, if you turn it on',
      'Your own choice of what Today shows, and in what order',
      'Fixed: a plank asked how many more reps you could have done',
    ],
  },
  {
    name: '0.5',
    day: '2026-12-31',
    changes: [
      'Which plates go on each side, under the next set with a barbell',
      'Warm-up sets worked out for you, in an exercise’s options',
      'Notes for a workout and an exercise, and ones that show every time, such as how high the seat goes',
      'Another exercise in place of one, with the sets you had left',
      'How hard a set was, in reps left or RPE, if you turn it on',
      'A stopwatch for planks and other timed sets',
      'In a superset, the page goes along to the next exercise',
      'New records say so right away',
      'Workouts from days gone by, and another day, time or length for any workout',
      'On Today, a plate for protein, carbs and fat each, that fills up as you get closer to that goal',
      'A new icon, with more detail and three plates of the same size',
      'Fixed: a time such as 9:00 turned into 13:00 while you typed it, and a search for an exercise could break the page',
    ],
  },
  {
    name: '0.4',
    day: '2026-12-30',
    changes: [
      'Every vitamin, mineral and fat of a day, against what someone of your age and sex needs',
      'What you get on average, over 7 days or 4 weeks',
      'A page for each nutrient: which food it came from, the last 4 weeks, your own target, and foods with a lot of it',
      'The nutrients you care about on Today, under your macros',
      'What else is in a food, on its page',
      'The rest of a label when you type one in, such as added sugars, vitamins and caffeine',
      'A balanced bar, with the same plates on both ends, and whole rings on phones with a larger display size',
      'Foods start at a usual portion, such as a tablespoon of butter instead of a cup',
    ],
  },
  {
    name: '0.3',
    day: '2026-12-30',
    changes: [
      'Settings have pages of their own, each with what it’s set to now',
      'Light, dark or black, whatever the phone is set to',
      'High contrast, and colors that are easier to tell apart',
      'Miles, feet and the first day of the week, apart from pounds',
      'Copies that save themselves, every day or every week',
      'A lock with your fingerprint, face or PIN',
      'The rest timer can play a sound, and the screen can stay on during a workout',
      'Last time’s numbers from the same template, if you’d rather have those',
      'Delete everything, in one place',
    ],
  },
  {
    name: '0.2.18',
    day: '2026-12-30',
    changes: [
      'Export: a PDF for a doctor or coach, tables for a spreadsheet or an AI, workouts for Hevy and other apps, and health records',
      'A password on exported files, if you want one',
      'Import from Hevy, next to Strong',
      'Eight more exercises, such as goblet squats with a dumbbell',
    ],
  },
  {
    name: '0.2.17',
    day: '2026-12-30',
    changes: ['The search says where every food comes from'],
  },
  {
    name: '0.2.16',
    day: '2026-12-30',
    changes: ['Restaurant food has the right numbers, and the current menu comes first'],
  },
  {
    name: '0.2.15',
    day: '2026-12-30',
    changes: [
      'One line for each everyday food in the search, with all the other kinds one tap further',
      'Food from Open Food Facts by its name, not only by its barcode',
    ],
  },
  {
    name: '0.2.13',
    day: '2026-12-30',
    changes: [
      'A plus button on Today, to add food now and sort it into a meal later',
      'Every day with food counts towards your burn, except for days that look wrong',
      'Bigger buttons, clearer labels and better support for large text on every page',
    ],
  },
  {
    name: '0.2.10',
    day: '2026-12-29',
    changes: ['Supersets, favorite foods and meals of your own', 'More to eat on the days you train'],
  },
  {
    name: '0.2.9',
    day: '2026-12-29',
    changes: ['What you really burn, from your food and weigh-ins', 'Charts of your strength, food and weight'],
  },
  {
    name: '0.2.8',
    day: '2026-12-29',
    changes: ['Barcodes, foods of your own and recipes'],
  },
];
