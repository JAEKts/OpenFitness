/**
 * Works out what someone really burns, from the food they logged and how their weight moved.
 *
 * It keeps a running estimate (a Kalman filter). Each day it works out what the weight should do from
 * what was eaten and the estimate so far, then compares that with the weigh-in. Whoever keeps coming in
 * lighter than expected burns more than the estimate says, so it moves up a little.
 *
 * One weigh-in moves with water by more than a week of progress, so the estimate also keeps track of how
 * sure it is. It starts with the equation from the setup, and takes about four weeks to beat it.
 */
import { type Day, dayNumber, fromDayNumber } from './dates.ts';
import { kcalPerKg } from './needs.ts';

/** What was logged on a day. Null for no weigh-in, or for food that wasn't fully logged. */
export type LogDay = { day: Day; kcal: number | null; weightKg: number | null };

/** The estimate on the morning of a day. Two times out of three, the real burn is between low and high. */
export type Estimate = { day: Day; burn: number; low: number; high: number; weightKg: number };

/** Water moves first after a change of plan, so weigh-ins from the first days don't count. */
const waitDays = 7;
/** For this long after a change of plan, some of the weight gained or lost may still be water. */
const settleDays = 28;
const settlePerDay = 0.12;

/** The scale swings by about this share of body weight from one day to the next. It learns your own swing. */
const usualSwing = 0.0075;
/** How much of today's swing is still there tomorrow. */
const swingStays = 0.5;
/** Someone's burn drifts by about 5% in three months, going by people who were measured more than once. */
const driftPerDay = 0.05 / Math.sqrt(91);

/** How far off a fully logged day is, and a day that wasn't logged when it's taken for a usual one. */
const loggedError = 0.05;
const guessedError = 0.22;
/** A run of missing days can lean one way, such as a holiday, so together they're less sure still. */
const guessedLean = 0.15;

/** Weigh-ins further off than this many times the usual swing are most likely a typing mistake. */
const farOff = 4;

/**
 * The estimate for every day from the first weigh-in to `until`. `start` is what the equation says and
 * how far off it can be. `changes` are the days a goal of another kind began.
 */
export function estimateBurn(
  log: LogDay[],
  start: { burn: number; error: number },
  until: Day,
  changes: Day[] = [],
): Estimate[] {
  const first = log.find((row) => row.weightKg !== null);
  if (!first) return [];
  const begin = dayNumber(first.day);
  const rows = new Map(log.map((row) => [dayNumber(row.day), row]));
  const restarts = new Set(changes.map(dayNumber));

  // What it keeps track of: body weight, burn, and how far water has moved the scale today.
  let weight = first.weightKg!;
  let burn = start.burn;
  let water = 0;
  // How unsure it is about each of them, and how those are tied together.
  let vWeight = 1;
  let vBurn = start.error ** 2;
  let vWater = (usualSwing * weight) ** 2;
  let weightBurn = 0;
  let weightWater = 0;
  let burnWater = 0;

  const swing = usualSwing * weight;
  let misses = 0;
  let weighIns = 0;
  let usual: number | null = null;
  let fullDays = 0;
  let unknown = 0;
  let since = 0;
  const estimates: Estimate[] = [];

  for (let number = begin; number <= dayNumber(until); number++, since++) {
    const row = rows.get(number);
    if (number > begin && restarts.has(number)) since = 0;

    if (since === waitDays) {
      if (row?.weightKg != null) weight = row.weightKg - water;
      vWeight = 1;
      weightBurn = 0;
      weightWater = 0;
    }
    if (since >= waitDays && row?.weightKg != null) {
      const off = row.weightKg - weight - water;
      let spread = vWeight + 2 * weightWater + vWater + 0.01;
      misses += Math.min(9, off ** 2 / spread);
      weighIns++;
      spread *= Math.max(1, Math.abs(off) / (farOff * Math.sqrt(spread)));
      const [toWeight, toBurn, toWater] = [vWeight + weightWater, weightBurn + burnWater, weightWater + vWater];
      weight += (toWeight / spread) * off;
      burn += (toBurn / spread) * off;
      water += (toWater / spread) * off;
      vWeight -= toWeight ** 2 / spread;
      vBurn -= toBurn ** 2 / spread;
      vWater -= toWater ** 2 / spread;
      weightBurn -= (toWeight * toBurn) / spread;
      weightWater -= (toWeight * toWater) / spread;
      burnWater -= (toBurn * toWater) / spread;
    }

    const error = Math.sqrt(vBurn);
    estimates.push({ day: fromDayNumber(number), burn, low: burn - error, high: burn + error, weightKg: weight });

    // The day's food, or a usual day when it wasn't fully logged.
    let eaten = row?.kcal ?? null;
    let eatenError: number;
    if (eaten !== null) {
      fullDays++;
      usual = usual === null ? eaten : usual + (eaten - usual) / Math.min(fullDays, 28);
      eatenError = loggedError * usual;
      unknown = 0;
    } else {
      unknown++;
      eaten = usual ?? burn;
      eatenError = eaten * Math.sqrt(guessedError ** 2 + guessedLean ** 2 * (2 * unknown - 1));
    }

    // On to tomorrow: whatever wasn't burned stays on, and most of the water goes again.
    const swingNow = swing * Math.sqrt((misses + 15) / (weighIns + 15));
    weight += (eaten - burn) / kcalPerKg;
    water *= swingStays;
    vWeight += (vBurn / kcalPerKg - 2 * weightBurn) / kcalPerKg + (eatenError / kcalPerKg) ** 2;
    if (since < settleDays) vWeight += settlePerDay ** 2;
    weightWater = swingStays * (weightWater - burnWater / kcalPerKg);
    weightBurn -= vBurn / kcalPerKg;
    vBurn += (driftPerDay * (usual ?? burn)) ** 2;
    burnWater *= swingStays;
    vWater = swingStays ** 2 * vWater + swingNow ** 2 * (1 - swingStays ** 2);
  }
  return estimates;
}

/** The target is checked every four weeks, because a shorter wait would mostly follow water. */
export const checkDays = 28;
/** A check needs at least this many full days of food, and as many weigh-ins, from those four weeks. */
export const checkNeeds = 10;
/** Closer than this, a target is left alone. */
export const worthChanging = 100;
