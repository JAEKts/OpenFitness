import type { Day } from './dates.ts';

export type Version = { name: string; day: Day; changes: string[] };

/**
 * What each version brought, the newest first, in words for the people who use it. The app shows it under
 * Settings > About, and the top one goes with the release on GitHub.
 */
export const versions: Version[] = [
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
