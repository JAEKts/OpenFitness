import { addDays, addMonths, type Day, dayNumber, type Month, toMonth } from '../lib/dates.ts';
import { bestSet } from '../lib/set-summary.ts';
import { smooth } from '../lib/trend.ts';
import type { Tracking } from '../lib/tracking.ts';
import { records } from './history.ts';
import { loggedDays } from './logged-days.ts';
import { getNetCarbs } from './profile.ts';
import { foodDays, setsByMuscle, weighIns } from './progress.ts';
import { getExercises, type LoggedSet } from './sets.ts';
import { targetsByDay } from './training-plan.ts';
import type { Db } from './types.ts';

export type Span = { from: Day; to: Day };

/** A month as "2026-12", or a year as "2026". */
export type Period = Month | `${number}`;
export const isYear = (period: Period) => period.length === 4;
export const spanOf = (period: Period): Span =>
  isYear(period)
    ? { from: `${period}-01-01`, to: `${period}-12-31` }
    : { from: `${period}-01`, to: addDays(`${addMonths(period as Month, 1)}-01`, -1) };
export const stepPeriod = (period: Period, by: 1 | -1): Period =>
  isYear(period) ? `${Number(period) + by}` : addMonths(period as Month, by);

export type Training = { workouts: number; days: number; minutes: number; sets: number; volumeKg: number };

/** What the workouts of some days add up to. */
export function trainingIn(db: Db, { from, to }: Span): Training {
  return db.getFirstSync<Training>(
    `SELECT count(*) AS workouts, count(DISTINCT w.log_date) AS days,
            coalesce(sum(min(300, (julianday(w.finished_at) - julianday(w.started_at)) * 1440)), 0) AS minutes,
            coalesce(sum((SELECT count(*) FROM v_set v WHERE v.workout_id = w.id)), 0) AS sets,
            coalesce(sum((SELECT sum(volume_kg) FROM v_set v WHERE v.workout_id = w.id)), 0) AS volumeKg
     FROM workout w
     WHERE w.deleted_at IS NULL AND w.finished_at IS NOT NULL AND w.log_date BETWEEN ? AND ?`,
    from,
    to,
  )!;
}

export type Beaten = { exerciseId: string; name: string; tracking: Tracking; set: LoggedSet; day: Day };

/** The exercises with a new record in those days, each with its best set of them, the latest first. */
function recordsIn(db: Db, { from, to }: Span): Beaten[] {
  const beaten = records(db);
  const workouts = db.getAllSync<{ id: string; day: Day }>(
    `SELECT id, log_date AS day FROM workout
     WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date BETWEEN ? AND ? ORDER BY started_at DESC`,
    from,
    to,
  );
  const found = new Map<string, Beaten>();
  for (const { id, day } of workouts) {
    const ids = beaten.get(id);
    if (!ids) continue;
    for (const { exerciseId, name, tracking, sets } of getExercises(db, 'workout', id)) {
      if (found.has(exerciseId) || !ids.has(exerciseId)) continue;
      const set = bestSet(
        tracking,
        sets.filter(({ done, type }) => done && type !== 'warmup'),
      );
      if (set) found.set(exerciseId, { exerciseId, name, tracking, set, day });
    }
  }
  return [...found.values()];
}

export type Report = {
  training: Training;
  /** The period before it, up to the same day. Null when the log doesn't go back that far. */
  before: Training | null;
  records: Beaten[];
  muscles: { muscle: string; sets: number }[];
  /** An average of the days that count, and of their targets. Null without any. */
  food: { days: number; kcal: number; protein: number; target: { kcal: number; protein: number } | null } | null;
  /** The trend of body weight at the start and at the end, in kilograms. */
  weight: { from: number; to: number } | null;
  /** For a year, the workouts in each month. */
  months: { month: Month; workouts: number }[];
};

/** Everything about a month or a year, up to today. */
export function getReport(db: Db, period: Period, today: Day): Report {
  const whole = spanOf(period);
  const span = { from: whole.from, to: whole.to < today ? whole.to : today };
  // One that's over goes against the whole one before it, and this month against the same days of the last one.
  const earlier = spanOf(stepPeriod(period, -1));
  const sameDay = addDays(earlier.from, dayNumber(span.to) - dayNumber(span.from));
  const upTo = whole.to <= today || sameDay > earlier.to ? earlier.to : sameDay;
  // Hardly anyone's first workout is on the first of the month.
  const startedBy = addDays(earlier.from, isYear(period) ? 30 : 6);
  const first = db.getFirstSync<{ day: Day | null }>(
    'SELECT min(log_date) AS day FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL',
  )!.day;

  const net = getNetCarbs(db);
  const counting = new Set(loggedDays(db, today).flatMap(({ day, counts }) => (counts ? day : [])));
  const eaten = foodDays(db, span.from, span.to, net, counting).filter(({ counts }) => counts);
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  // Each day has the targets from its own time, and training days can have more.
  const steps = targetsByDay(db, span.from, span.to);
  const targets = eaten.flatMap(({ day }) => steps.findLast(({ from }) => from <= day) ?? []);

  const trend = smooth(weighIns(db)).filter(({ day }) => day >= span.from && day <= span.to);
  const months = new Map(
    db
      .getAllSync<{ month: Month; workouts: number }>(
        `SELECT substr(log_date, 1, 7) AS month, count(*) AS workouts FROM workout
         WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date BETWEEN ? AND ? GROUP BY 1`,
        span.from,
        span.to,
      )
      .map(({ month, workouts }) => [month, workouts]),
  );

  return {
    training: trainingIn(db, span),
    before: first !== null && first <= startedBy ? trainingIn(db, { from: earlier.from, to: upTo }) : null,
    records: recordsIn(db, span),
    muscles: setsByMuscle(db, span.from, span.to),
    food:
      eaten.length === 0
        ? null
        : {
            days: eaten.length,
            kcal: mean(eaten.map(({ kcal }) => kcal)),
            protein: mean(eaten.map(({ protein }) => protein)),
            target:
              targets.length === eaten.length
                ? {
                    kcal: mean(targets.map(({ kcal }) => kcal)),
                    protein: mean(targets.map(({ protein }) => protein)),
                  }
                : null,
          },
    weight: trend.length > 6 ? { from: trend[0]!.value, to: trend.at(-1)!.value } : null,
    months: isYear(period)
      ? Array.from({ length: 12 }, (_, i) => `${period}-${String(i + 1).padStart(2, '0')}` as Month).map((month) => ({
          month,
          workouts: months.get(month) ?? 0,
        }))
      : [],
  };
}

export const thisMonth = (today: Day): Period => toMonth(today);

/** The report that says the most now: the month or the year that just ended, or else this month so far. */
export function reportToShow(db: Db, today: Day): Period {
  const year = Number(today.slice(0, 4));
  const isNewYear = dayNumber(today) - dayNumber(`${today.slice(0, 4)}-01-01` as Day) < 14;
  const isNewMonth = Number(today.slice(8)) <= 7;
  const ended = isNewYear ? (`${year - 1}` as const) : isNewMonth ? stepPeriod(thisMonth(today), -1) : null;
  if (ended === null) return thisMonth(today);
  const { from, to } = spanOf(ended);
  const { has } = db.getFirstSync<{ has: number }>(
    `SELECT EXISTS (SELECT 1 FROM workout WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date BETWEEN ?1 AND ?2)
         OR EXISTS (SELECT 1 FROM diary_entry WHERE deleted_at IS NULL AND log_date BETWEEN ?1 AND ?2) AS has`,
    from,
    to,
  )!;
  return has ? ended : thisMonth(today);
}
