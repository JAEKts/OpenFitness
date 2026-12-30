import assert from 'node:assert/strict';
import { test } from 'node:test';

import { estimateBurn, type LogDay } from '../src/lib/burn.ts';
import { addDays, dayNumber, fromDayNumber } from '../src/lib/dates.ts';
import { ticks, startOf, stepsBetween } from '../src/lib/scale.ts';
import { strengthLine } from '../src/lib/strength.ts';
import { smooth, weeklyChange } from '../src/lib/trend.ts';
import { isTooFar, usualDays } from '../src/lib/usual.ts';

const start = '2026-03-02'; // a Monday
const on = (days: number) => addDays(start, days);

/** Random numbers that come out the same every time. */
function dice(seed: number) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  return { next, normal };
}

/** Someone who eats, burns and steps on a scale the way people do: unevenly, with days missing. */
function someone(seed: number, days: number) {
  const { next, normal } = dice(seed);
  let weight = 62 + next() * 36;
  const burn = (28 + next() * 10) * weight;
  const equation = burn + normal() * 340;
  const startWeight = weight;
  let water = 0;
  let swing = normal() * 0.6;
  const log: LogDay[] = [];
  for (let day = 0; day < days; day++) {
    const weighed = next() > 0.15;
    const complete = next() > 0.12;
    const rhythm = 0.00175 * startWeight * Math.cos((2 * Math.PI * day) / 7);
    const eaten = Math.max(800, (burn + 250) * (1 + 0.2 * normal()));
    log.push({
      day: on(day),
      kcal: complete ? eaten * (1 + 0.05 * normal()) : null,
      weightKg: weighed ? weight + water + swing + rhythm : null,
    });
    weight += (eaten - burn - 22 * (weight - startWeight)) / 7700;
    water += (0.6 - water) / 6;
    swing = 0.5 * swing + 0.6 * Math.sqrt(0.75) * normal();
  }
  return { log, equation, burnOn: () => burn + 22 * (weight - startWeight) };
}

test('eating more than you burn while gaining what that comes to gives your burn', () => {
  const log = Array.from({ length: 90 }, (_, i) => ({ day: on(i), kcal: 3000, weightKg: 80 + (i * 300) / 7700 }));
  const estimates = estimateBurn(log, { burn: 3000, error: 340 }, on(89));
  assert.equal(estimates.length, 90);
  assert.equal(estimates[0]!.burn, 3000, 'it starts from the equation');
  assert.equal(Math.round(estimates[0]!.high - estimates[0]!.low), 680);
  const { burn, low, high } = estimates.at(-1)!;
  assert.ok(Math.abs(burn - 2700) < 15, `${burn} should be about 2,700`);
  assert.ok(low < 2700 && high > 2700 && high - low < 250);
});

test('it gets close to what people really burn, and knows how close', () => {
  const people = Array.from({ length: 400 }, (_, i) => {
    const { log, equation, burnOn } = someone(i + 1, 113);
    const estimates = estimateBurn(log, { burn: equation, error: 340 }, on(112));
    // Counted from the end, because not everyone weighed in on the first day.
    return { at: (day: number) => estimates.at(day - 113)!, burn: burnOn() };
  });
  const offAt = (day: number) => people.map(({ at, burn }) => Math.abs(at(day).burn - burn)).sort((a, b) => a - b);
  const share = (list: number[], part: number) => Math.round(list[Math.floor(list.length * part)]!);
  const [first, month, quarter] = [offAt(6), offAt(28), offAt(84)];
  assert.ok(share(month, 0.9) < share(first, 0.9) * 0.75, `${share(month, 0.9)} against ${share(first, 0.9)}`);
  assert.ok(share(month, 0.5) < 190 && share(month, 0.9) < 420, `${share(month, 0.5)}, ${share(month, 0.9)}`);
  assert.ok(share(quarter, 0.5) < 80 && share(quarter, 0.9) < 180, `${share(quarter, 0.5)}, ${share(quarter, 0.9)}`);
  for (const day of [28, 56, 84, 112]) {
    const inside = people.filter(({ at, burn }) => {
      const { low, high } = at(day);
      return low <= burn && burn <= high;
    }).length;
    assert.ok(inside / people.length > 0.6 && inside / people.length < 0.88, `day ${day}: ${inside} of 400 inside`);
  }
});

test('a typing mistake, missing weeks and an empty log don’t throw it off', () => {
  const { log, equation } = someone(7, 80);
  const last = (rows: LogDay[], until = on(79)) => estimateBurn(rows, { burn: equation, error: 340 }, until).at(-1)!;
  const right = last(log).burn;
  const mistyped = log.map((row, i) => (i === 60 ? { ...row, weightKg: 800 } : row));
  assert.ok(Math.abs(last(mistyped).burn - right) < 120, `${last(mistyped).burn} against ${right}`);

  const later = last(log, on(140));
  assert.ok(Math.abs(later.burn - right) < 1, 'nothing logged, nothing learned');
  assert.ok(later.high - later.low > last(log).high - last(log).low, 'but it does get less sure');
  const back = [...log, ...someone(8, 3).log.map((row, i) => ({ ...row, day: on(140 + i), weightKg: 95 }))];
  assert.ok(Math.abs(last(back, on(142)).burn - right) < 350, 'coming back 10 kg heavier says little about the burn');

  assert.deepEqual(estimateBurn([], { burn: 2500, error: 340 }, on(5)), []);
  assert.deepEqual(estimateBurn([{ day: start, kcal: 2000, weightKg: null }], { burn: 2500, error: 340 }, on(5)), []);
});

test('the first week after a new goal doesn’t count, because water moves first', () => {
  const steady = Array.from({ length: 60 }, (_, i) => ({ day: on(i), kcal: 2500, weightKg: 80 }));
  const jump = steady.map((row, i) => (i >= 41 ? { ...row, weightKg: 81.2 } : row));
  const burnOn = (changes: string[]) => estimateBurn(jump, { burn: 2500, error: 340 }, on(55), changes).at(-1)!.burn;
  assert.ok(Math.abs(burnOn([on(40)]) - 2500) < Math.abs(burnOn([]) - 2500) / 2);
});

test('the trend runs through the swings, and gives the change in a week', () => {
  const { normal } = dice(3);
  const points = Array.from({ length: 40 }, (_, i) => i)
    .filter((i) => i % 3 !== 1)
    .map((i) => ({ day: on(i), value: 80 + i * 0.05 + 0.5 * normal() }));
  const line = smooth(points);
  assert.equal(line.length, 40, 'one point a day, also for days without a weigh-in');
  for (const { day, value } of line.slice(5, 35)) {
    const real = 80 + (dayNumber(day) - dayNumber(start)) * 0.05;
    assert.ok(Math.abs(value - real) < 0.5, `${day}: ${value} against ${real}`);
  }
  assert.ok(Math.abs(weeklyChange(points)! - 0.35) < 0.15);
  assert.equal(weeklyChange(points.slice(0, 7)), null, 'too few to tell');
  assert.equal(weeklyChange(points.slice(0, 9)), null, 'too short a time to tell');
  assert.deepEqual(smooth(points.slice(0, 1)), points.slice(0, 1));
  const gap = smooth([
    { day: on(0), value: 80 },
    { day: on(60), value: 82 },
  ]);
  assert.ok(Math.abs(gap[30]!.value - 81) < 0.01, 'a straight line across a gap');
});

test('the strength line moves by the average change, and a new lift can’t make it jump', () => {
  const week = (day: string) => startOf(day, 'week', 1);
  const lift = (exerciseId: string, days: number, kg: number) => ({ exerciseId, day: on(days), kg });
  const line = strengthLine(
    [
      lift('squat', 0, 100),
      lift('squat', 2, 95), // only the best of a week counts
      lift('bench', 1, 80),
      lift('squat', 7, 110), // 10% up, and the bench press wasn't done
      lift('curl', 14, 30),
      lift('squat', 15, 110),
      lift('bench', 15, 84), // 5% up
      lift('curl', 21, 33), // 10% up
      lift('bench', 100, 200), // far too long ago to compare, so it starts over
    ],
    week,
  );
  assert.deepEqual(
    line.map(({ day, value }) => [day, Math.round(value * 100) / 100]),
    [
      [on(0), 100],
      [on(7), 105],
      [on(14), 107.62],
      [on(21), 111.21],
      [on(98), 111.21],
    ],
  );
});

test('axes get round numbers, and bars get whole days, weeks and months', () => {
  assert.deepEqual(ticks(0, 2987), [0, 1000, 2000, 3000]);
  assert.deepEqual(ticks(199.2, 203.4), [198, 200, 202, 204]);
  assert.deepEqual(ticks(0, 0.4), [0, 0.2, 0.4]);
  assert.deepEqual(ticks(100, 100), [100, 100.5, 101]);
  assert.equal(startOf('2026-12-29', 'week', 0), '2026-12-27');
  assert.equal(startOf('2026-12-29', 'week', 1), '2026-12-28');
  assert.equal(startOf('2026-12-27', 'week', 1), '2026-12-21');
  assert.deepEqual(stepsBetween('2026-11-15', '2027-01-03', 'month', 1), ['2026-11-01', '2026-12-01', '2027-01-01']);
  assert.deepEqual(stepsBetween('2026-12-20', '2026-12-29', 'week', 1), ['2026-12-14', '2026-12-21', '2026-12-28']);
  assert.equal(fromDayNumber(dayNumber('2028-02-29')), '2028-02-29');
});

test('leaving out the odd days beats counting every one, when people forget to log', () => {
  /** How far off the estimate is for nine in ten people after twelve weeks. */
  const offBy = (leaveOut: boolean) => {
    const off = Array.from({ length: 300 }, (_, seed) => {
      const { log, equation, burnOn } = someone(seed + 1, 85);
      const { next } = dice(seed + 5000);
      const eaten = log.flatMap(({ day, kcal }) =>
        // One day in ten misses a part of what was eaten.
        kcal === null ? [] : { day, kcal: next() < 0.1 ? kcal * (0.4 + 0.4 * next()) : kcal, target: null },
      );
      const usual = usualDays(eaten);
      const counts = new Map(
        eaten.flatMap(({ day, kcal }, i) => (leaveOut && isTooFar(kcal, usual[i]!) ? [] : [[day, kcal] as const])),
      );
      const rows = log.map((row) => ({ ...row, kcal: counts.get(row.day) ?? null }));
      return Math.abs(estimateBurn(rows, { burn: equation, error: 340 }, on(84)).at(-1)!.burn - burnOn());
    });
    return off.sort((a, b) => a - b)[Math.floor(off.length * 0.9)]!;
  };
  const [without, withRule] = [offBy(false), offBy(true)];
  assert.ok(withRule < without * 0.95 && withRule < 240, `${withRule} against ${without}`);
});
