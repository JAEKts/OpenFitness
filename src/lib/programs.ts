import { rangeText } from './progression.ts';

/** So many sets of an exercise, for so many reps or seconds. */
export type Planned = { exercise: string; sets: number } & ({ reps: [from: number, to: number] } | { seconds: number });
export type Program = {
  id: string;
  name: string;
  /** "3 days a week" */
  days: string;
  /** Who it's for, and in what order the workouts go. */
  about: string;
  needs: string;
  workouts: { name: string; exercises: Planned[] }[];
};

const reps = (exercise: string, sets: number, from: number, to = from): Planned => ({
  exercise,
  sets,
  reps: [from, to],
});
const hold = (exercise: string, sets: number, seconds: number): Planned => ({ exercise, sets, seconds });

/**
 * Plans to start from, put together for this app. Each one trains every big muscle at least twice a week with several
 * sets, which docs/how-it-works.md explains. The names have to be the ones in the exercise list.
 */
export const programs: Program[] = [
  {
    id: 'full-body',
    name: 'Full body',
    days: '3 days a week',
    about: 'A good start if you’re new to lifting. Do the two workouts in turn: A, B, A one week, then B, A, B.',
    needs: 'A barbell with a rack, dumbbells and a cable machine',
    workouts: [
      {
        name: 'Full body A',
        exercises: [
          reps('Squat (Barbell)', 3, 5, 8),
          reps('Bench Press (Barbell)', 3, 6, 10),
          reps('Seated Row (Cable)', 3, 8, 12),
          reps('Lateral Raise (Dumbbell)', 2, 12, 15),
          hold('Plank', 3, 30),
        ],
      },
      {
        name: 'Full body B',
        exercises: [
          reps('Deadlift (Barbell)', 3, 4, 6),
          reps('Overhead Press (Barbell)', 3, 6, 10),
          reps('Lat Pulldown (Cable)', 3, 8, 12),
          reps('Leg Press', 3, 10, 12),
          reps('Hanging Leg Raise', 3, 8, 12),
        ],
      },
    ],
  },
  {
    id: 'five-by-five',
    name: 'Five by five',
    days: '3 days a week',
    about:
      'Few exercises, for getting strong at the big lifts. Do the two workouts in turn, with a day off in between.',
    needs: 'A barbell with a rack',
    workouts: [
      {
        name: 'Five by five A',
        exercises: [
          reps('Squat (Barbell)', 5, 5),
          reps('Bench Press (Barbell)', 5, 5),
          reps('Bent Over Row (Barbell)', 5, 5),
        ],
      },
      {
        name: 'Five by five B',
        exercises: [
          reps('Squat (Barbell)', 5, 5),
          reps('Overhead Press (Barbell)', 5, 5),
          reps('Deadlift (Barbell)', 1, 5),
        ],
      },
    ],
  },
  {
    id: 'upper-lower',
    name: 'Upper and lower',
    days: '4 days a week',
    about: 'For when three days isn’t enough anymore. Upper A, lower A, a day off, upper B, lower B.',
    needs: 'A gym with a rack, dumbbells, cables and a few machines',
    workouts: [
      {
        name: 'Upper A',
        exercises: [
          reps('Bench Press (Barbell)', 4, 5, 8),
          reps('Bent Over Row (Barbell)', 4, 6, 10),
          reps('Shoulder Press (Dumbbell)', 3, 8, 12),
          reps('Lat Pulldown (Cable)', 3, 8, 12),
          reps('Bicep Curl (Dumbbell)', 2, 10, 12),
          reps('Triceps Pushdown (Cable)', 2, 10, 12),
        ],
      },
      {
        name: 'Lower A',
        exercises: [
          reps('Squat (Barbell)', 4, 5, 8),
          reps('Romanian Deadlift (Barbell)', 3, 8, 10),
          reps('Leg Press', 3, 10, 12),
          reps('Lying Leg Curl (Machine)', 3, 10, 12),
          reps('Standing Calf Raise (Machine)', 3, 10, 15),
        ],
      },
      {
        name: 'Upper B',
        exercises: [
          reps('Overhead Press (Barbell)', 4, 5, 8),
          reps('Pull-Up', 4, 5, 10),
          reps('Incline Bench Press (Dumbbell)', 3, 8, 12),
          reps('Seated Row (Cable)', 3, 8, 12),
          reps('Lateral Raise (Dumbbell)', 3, 12, 15),
          reps('Hammer Curl (Dumbbell)', 2, 10, 12),
        ],
      },
      {
        name: 'Lower B',
        exercises: [
          reps('Deadlift (Barbell)', 3, 4, 6),
          reps('Hip Thrust (Barbell)', 3, 8, 12),
          reps('Leg Extension (Machine)', 3, 10, 15),
          reps('Lying Leg Curl (Machine)', 2, 10, 15),
          reps('Standing Calf Raise (Machine)', 3, 10, 15),
          reps('Cable Crunch', 3, 10, 15),
        ],
      },
    ],
  },
  {
    id: 'push-pull-legs',
    name: 'Push, pull, legs',
    days: '6 days a week',
    about: 'Each workout twice a week, then a day off. Three days a week works too, at a slower pace.',
    needs: 'A gym with a rack, dumbbells, cables and a few machines',
    workouts: [
      {
        name: 'Push',
        exercises: [
          reps('Bench Press (Barbell)', 4, 5, 8),
          reps('Overhead Press (Barbell)', 3, 6, 10),
          reps('Incline Bench Press (Dumbbell)', 3, 8, 12),
          reps('Lateral Raise (Dumbbell)', 3, 12, 15),
          reps('Triceps Pushdown (Cable)', 3, 10, 12),
        ],
      },
      {
        name: 'Pull',
        exercises: [
          reps('Deadlift (Barbell)', 3, 4, 6),
          reps('Lat Pulldown (Cable)', 3, 8, 12),
          reps('Seated Row (Cable)', 3, 8, 12),
          reps('Face Pull (Cable)', 3, 12, 15),
          reps('Bicep Curl (Barbell)', 3, 8, 12),
        ],
      },
      {
        name: 'Legs',
        exercises: [
          reps('Squat (Barbell)', 4, 5, 8),
          reps('Romanian Deadlift (Barbell)', 3, 8, 10),
          reps('Leg Press', 3, 10, 12),
          reps('Lying Leg Curl (Machine)', 3, 10, 12),
          reps('Standing Calf Raise (Machine)', 4, 10, 15),
        ],
      },
    ],
  },
  {
    id: 'dumbbells',
    name: 'Dumbbells only',
    days: '3 days a week',
    about: 'The whole body, at home or in a small gym. Do the two workouts in turn.',
    needs: 'Dumbbells and a bench',
    workouts: [
      {
        name: 'Dumbbells A',
        exercises: [
          reps('Goblet Squat (Dumbbell)', 3, 8, 12),
          reps('Bench Press (Dumbbell)', 3, 8, 12),
          reps('One-Arm Row (Dumbbell)', 3, 8, 12),
          reps('Shoulder Press (Dumbbell)', 3, 8, 12),
          reps('Bicep Curl (Dumbbell)', 2, 10, 15),
        ],
      },
      {
        name: 'Dumbbells B',
        exercises: [
          reps('Romanian Deadlift (Dumbbell)', 3, 8, 12),
          reps('Bulgarian Split Squat (Dumbbell)', 3, 8, 12),
          reps('Chest Fly (Dumbbell)', 3, 10, 15),
          reps('Bent Over Row (Dumbbell)', 3, 8, 12),
          reps('Lateral Raise (Dumbbell)', 3, 12, 15),
          reps('Triceps Extension (Dumbbell)', 2, 10, 15),
        ],
      },
    ],
  },
  {
    id: 'no-weights',
    name: 'Without weights',
    days: '3 days a week',
    about: 'At home or on the road. Do the two workouts in turn, and go slower once the reps get easy.',
    needs: 'A sturdy table or a low bar to hang under',
    workouts: [
      {
        name: 'Without weights A',
        exercises: [
          reps('Squat (Bodyweight)', 3, 12, 20),
          reps('Push-Up', 3, 8, 15),
          reps('Inverted Row', 3, 6, 12),
          reps('Glute Bridge', 3, 12, 20),
          hold('Plank', 3, 30),
        ],
      },
      {
        name: 'Without weights B',
        exercises: [
          reps('Lunge (Bodyweight)', 3, 10, 15),
          reps('Pike Push-Up', 3, 6, 12),
          reps('Inverted Row', 3, 6, 12),
          reps('Bench Dip', 3, 8, 15),
          hold('Superman', 3, 20),
          hold('Side Plank', 2, 30),
        ],
      },
    ],
  },
];

/** "3 × 6–10" or "3 × 30 s". */
export const plannedText = (planned: Planned) =>
  `${planned.sets} × ${'seconds' in planned ? `${planned.seconds} s` : rangeText(planned.reps)}`;
