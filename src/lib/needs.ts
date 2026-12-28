/**
 * Works out what someone needs to eat in a day from the answers in the setup. It's a starting point:
 * a formula can be a few hundred calories out for any one person.
 */
export type Sex = 'male' | 'female';

/**
 * A normal day apart from workouts, as a multiple of what the body burns at rest. The European Food
 * Safety Authority uses these four for sedentary, moderately active, active and very active lives.
 */
export const dayKinds = [
  { factor: 1.4, name: 'Mostly sitting', example: 'Desk work, driving, evenings on the couch' },
  { factor: 1.6, name: 'Some walking and standing', example: 'Teaching, or desk work and a long daily walk' },
  { factor: 1.8, name: 'On your feet most of the day', example: 'Shop, kitchen or hospital work' },
  { factor: 2, name: 'Hard physical work', example: 'Building, farming or moving' },
];

/**
 * What an hour of lifting burns for each kilogram you weigh, on top of the day around it. The
 * Compendium of Physical Activities puts lifting at 3.5 to 5 times resting, and the day already
 * counts 1.4 of that.
 */
const kcalPerWorkout = 3;

/** A kilogram of body weight is worth about this much. A rule of thumb that works both ways. */
const kcalPerKg = 7700;

/** Choices for how fast to go, in percent of body weight a week. The first one is the default. */
export const rates = { gain: [0.25, 0.5], maintain: [0], lose: [-0.5, -1] } as const;
export type GoalKind = keyof typeof rates;

export type Answers = {
  /** Null for "rather not say", which goes down the middle. */
  sex: Sex | null;
  age: number;
  heightCm: number;
  weightKg: number;
  dayFactor: number;
  workoutsWeek: number;
  /** Percent of body weight a week. Below zero is losing. */
  rate: number;
};

export type Needs = {
  rest: number;
  day: number;
  workouts: number;
  /** The three together. */
  burn: number;
  /** What the goal adds or takes away. */
  change: number;
  kcal: number;
  /** Why losing was held back: it would go below resting needs, or below what's advised without a doctor. */
  held: 'rest' | 'advice' | null;
};

/** Every part is rounded to 10, so the sum on the screen always adds up. */
const tens = (kcal: number) => Math.round(kcal / 10) * 10;

export function workOut({ sex, age, heightCm, weightKg, dayFactor, workoutsWeek, rate }: Answers): Needs {
  // The Mifflin-St Jeor formula for a body at rest
  const bySex = sex === 'male' ? 5 : sex === 'female' ? -161 : -78;
  const atRest = 10 * weightKg + 6.25 * heightCm - 5 * age + bySex;

  const rest = tens(atRest);
  const day = tens(atRest * (dayFactor - 1));
  const workouts = tens((workoutsWeek * kcalPerWorkout * weightKg) / 7);
  const burn = rest + day + workouts;

  const wanted = tens((((weightKg * rate) / 100) * kcalPerKg) / 7);
  // Losing never goes below resting needs, or below the low end of the US obesity guideline (AHA, ACC
  // and The Obesity Society, 2013): 1,500 kcal for men and 1,200 for women.
  const advised = sex === 'male' ? 1500 : 1200;
  const change = Math.max(wanted, Math.min(0, Math.max(rest, advised) - burn));
  const held = change === wanted ? null : rest >= advised ? 'rest' : 'advice';
  return { rest, day, workouts, burn, change, kcal: burn + change, held };
}

/** The formula was made from adults, so it says nothing about someone who's still growing. */
export const isAdult = (age: number) => age >= 18;

/** Under a body mass index of 18.5, losing weight isn't offered. */
export const isUnderweight = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2 < 18.5;
