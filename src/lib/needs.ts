/**
 * Works out what someone needs to eat in a day from the answers in the setup. It's a starting point:
 * even the best formula is a few hundred calories out for one person in three.
 */
export type Sex = 'male' | 'female';

type Equation = [base: number, perYear: number, perCm: number, perKg: number];

/**
 * What adults burn in a day, from the National Academies' Dietary Reference Intakes for Energy (2023),
 * used in the US and Canada. They come from people whose burn was measured in daily life. One equation
 * for each level of activity: inactive, low active, active and very active.
 */
const equations: Record<Sex, Equation[]> = {
  male: [
    [753.07, -10.83, 6.5, 14.1],
    [581.47, -10.83, 8.3, 14.94],
    [1004.82, -10.83, 6.52, 15.91],
    [-517.88, -10.83, 15.61, 19.11],
  ],
  female: [
    [584.9, -7.01, 5.72, 11.71],
    [575.77, -7.01, 6.6, 12.14],
    [710.25, -7.01, 6.54, 12.34],
    [511.83, -7.01, 9.07, 12.56],
  ],
};

/** Two people in three burn within this many calories of the equation: its typical error, to the nearest 10. */
export const typicalError: Record<Sex, number> = { male: 340, female: 250 };

/**
 * How active each level is, in minutes of brisk walking a day on top of ordinary moving around. The
 * report puts "low active" at 60 to 80 minutes. The two above it are its examples of cycling, tennis
 * and jogging, turned into walking by how much each one burns.
 */
const levels = [0, 70, 175, 225];

/** Ordinary moving around already has about this much walking in it. */
const everydayWalking = 30;

/** How much someone walks on a normal day, apart from workouts. `minutes` is the middle of each. */
export const walkKinds = [
  { minutes: 20, name: 'Under 30 minutes', example: 'Mostly at a desk or in a car, under 5,000 steps' },
  { minutes: 45, name: '30 to 60 minutes', example: 'A desk job and a daily walk, 5,000 to 8,000 steps' },
  { minutes: 90, name: '1 to 2 hours', example: 'On your feet part of the day, 8,000 to 12,000 steps' },
  { minutes: 180, name: '2 to 4 hours', example: 'Shop, kitchen or hospital work, 12,000 steps or more' },
  { minutes: 255, name: 'More, or heavy work', example: 'Building, farming or moving' },
];

/** An hour of lifting burns about as much as an hour of brisk walking. */
const minutesPerWorkout = 60;

/** A kilogram of body weight is worth about this much. A rule of thumb that works both ways. */
export const kcalPerKg = 7700;

/** Choices for how fast to go, in percent of body weight a week. The first one is the default. */
export const rates = { gain: [0.25, 0.5], maintain: [0], lose: [-0.5, -1] } as const;
export type GoalKind = keyof typeof rates;

type Body = { age: number; heightCm: number; weightKg: number };

export type Answers = Body & {
  /** Null for "rather not say", which goes down the middle. */
  sex: Sex | null;
  /** Minutes of walking on a normal day, one of `walkKinds`. */
  walkMinutes: number;
  workoutsWeek: number;
  /** Percent of body weight a week. Below zero is losing. */
  rate: number;
};

export type Needs = {
  /** What someone this size and age burns on a quiet day. */
  quiet: number;
  /** What walking and workouts add. */
  active: number;
  /** The two together. */
  burn: number;
  /** Two people in three burn between these. */
  low: number;
  high: number;
  /** What the goal adds or takes away. */
  change: number;
  kcal: number;
  /** Why losing was held back: it would go below resting needs, or below what's advised without a doctor. */
  held: 'rest' | 'advice' | null;
};

/** Every part is rounded to 10, so the sum on the screen always adds up. */
const tens = (kcal: number) => Math.round(kcal / 10) * 10;

/** What the equations give at each level of activity. */
export function burnAtLevels(sex: Sex, { age, heightCm, weightKg }: Body): number[] {
  return equations[sex].map(
    ([base, perYear, perCm, perKg]) => base + perYear * age + perCm * heightCm + perKg * weightKg,
  );
}

/** The burn at any amount of activity, on a straight line between the levels on either side. */
function burnAt(sex: Sex, body: Body, minutes: number): number {
  let [burn = 0, ...rest] = burnAtLevels(sex, body);
  for (const [i, next] of rest.entries()) {
    const [from, to] = [levels[i]!, levels[i + 1]!];
    const share = Math.min(1, Math.max(0, (minutes - from) / (to - from)));
    burn += share * Math.max(0, next - burn); // for small people, the equations cross at the top
    if (share < 1) break;
  }
  return burn;
}

/** The Mifflin-St Jeor formula for a body at rest. */
function atRest(sex: Sex | null, { age, heightCm, weightKg }: Body): number {
  const bySex = sex === 'male' ? 5 : sex === 'female' ? -161 : -78;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + bySex;
}

export function workOut({ sex, walkMinutes, workoutsWeek, rate, ...body }: Answers): Needs {
  const minutes = Math.max(0, walkMinutes - everydayWalking) + (workoutsWeek * minutesPerWorkout) / 7;
  const sexes: Sex[] = sex ? [sex] : ['male', 'female'];
  const average = (of: (sex: Sex) => number) => sexes.reduce((sum, one) => sum + of(one), 0) / sexes.length;

  const quiet = tens(average((one) => burnAt(one, body, 0)));
  const active = tens(average((one) => burnAt(one, body, minutes))) - quiet;
  const burn = quiet + active;
  const error = Math.max(...sexes.map((one) => typicalError[one]));
  return { quiet, active, burn, low: burn - error, high: burn + error, ...aimFor(burn, sex, body, rate) };
}

/** What to eat for a goal, once you know what someone burns. */
export function aimFor(
  burn: number,
  sex: Sex | null,
  body: Body,
  rate: number,
): Pick<Needs, 'change' | 'kcal' | 'held'> {
  const wanted = tens((((body.weightKg * rate) / 100) * kcalPerKg) / 7);
  // Losing never goes below resting needs, or below the low end of the US obesity guideline (AHA, ACC
  // and The Obesity Society, 2013): 1,500 kcal for men and 1,200 for women.
  const rest = tens(atRest(sex, body));
  const advised = sex === 'male' ? 1500 : 1200;
  const change = Math.max(wanted, Math.min(0, Math.max(rest, advised) - tens(burn)));
  const held = change === wanted ? null : rest >= advised ? 'rest' : 'advice';
  return { change, kcal: tens(burn) + change, held };
}

/** The equations are for people of 19 and over. Before that, the body is still growing. */
export const isAdult = (age: number) => age >= 19;

/** Under a body mass index of 18.5, losing weight isn't offered. */
export const isUnderweight = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2 < 18.5;
