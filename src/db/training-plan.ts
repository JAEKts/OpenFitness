import { addDays, type Day } from '../lib/dates.ts';
import { guessWeekdays, targetsFor, type TrainingPlan, weekdayOf } from '../lib/training-days.ts';
import { getAbout } from './profile.ts';
import { plannedWeekdays } from './planned-days.ts';
import { targetHistory, type Targets } from './targets.ts';
import { now, type Db } from './types.ts';

/** The plan that counts on a day. Like targets, a new one starts the day you make it. */
export function getTrainingPlan(db: Db, day: Day): TrainingPlan | null {
  const row = db.getFirstSync<PlanRow>(
    `SELECT weekdays, extra_kcal AS extra FROM training_plan
     WHERE valid_from <= ? AND deleted_at IS NULL ORDER BY valid_from DESC LIMIT 1`,
    day,
  );
  return row && toPlan(row);
}

type PlanRow = { weekdays: number; extra: number };

const toPlan = ({ weekdays, extra }: PlanRow): TrainingPlan | null =>
  extra === 0 || weekdays === 0
    ? null
    : { weekdays: [0, 1, 2, 3, 4, 5, 6].filter((weekday) => weekdays & (1 << weekday)), extra };

/** Starts a plan from a day on, or with null goes back to the same target every day. */
export function setTrainingPlan(db: Db, day: Day, plan: TrainingPlan | null) {
  if (plan === null && getTrainingPlan(db, day) === null) return;
  db.runSync('UPDATE training_plan SET deleted_at = ? WHERE valid_from > ? AND deleted_at IS NULL', now(), day);
  db.runSync(
    `INSERT INTO training_plan (valid_from, weekdays, extra_kcal) VALUES (?, ?, ?)
     ON CONFLICT (valid_from) DO UPDATE
       SET weekdays = excluded.weekdays, extra_kcal = excluded.extra_kcal, deleted_at = NULL`,
    day,
    plan ? plan.weekdays.reduce((bits, weekday) => bits | (1 << weekday), 0) : 0,
    plan?.extra ?? 0,
  );
}

/** What you chose for one day, over what the plan says. */
export function setTrains(db: Db, day: Day, trains: boolean) {
  db.runSync(
    `INSERT INTO day (log_date, day_type) VALUES (?, ?)
     ON CONFLICT (log_date) DO UPDATE SET day_type = excluded.day_type, deleted_at = NULL`,
    day,
    trains ? 'training' : 'rest',
  );
}

export type DayTargets = {
  targets: Targets | null;
  /** Null when every day has the same target. */
  trains: boolean | null;
};

/**
 * The targets of any day, with more on the days you train if that's how you set it up. It reads everything
 * once, so going through all your days is quick. A day is one to train on when you said so, or else when
 * there's a workout on it or it's in the plan.
 */
export function dayTargets(db: Db): (day: Day) => DayTargets {
  const history = targetHistory(db);
  const plans = db.getAllSync<PlanRow & { from: Day }>(
    `SELECT valid_from AS "from", weekdays, extra_kcal AS extra FROM training_plan
     WHERE deleted_at IS NULL ORDER BY valid_from`,
  );
  const hasPlan = plans.some((row) => toPlan(row) !== null);
  const chosen = new Map<Day, string>();
  const trained = new Set<Day>();
  if (hasPlan) {
    db.getAllSync<{ day: Day; type: string }>(
      'SELECT log_date AS day, day_type AS type FROM day WHERE day_type IS NOT NULL AND deleted_at IS NULL',
    ).forEach(({ day, type }) => chosen.set(day, type));
    db.getAllSync<{ day: Day }>('SELECT DISTINCT log_date AS day FROM workout WHERE deleted_at IS NULL').forEach(
      ({ day }) => trained.add(day),
    );
  }

  return (day) => {
    // Days before your first target are shown with that one. Zero means you stopped using them.
    const { from: _, ...targets } = history.findLast(({ from }) => from <= day) ?? history[0] ?? { from: day, kcal: 0 };
    if (!('protein' in targets) || targets.kcal <= 0) return { targets: null, trains: null };
    const row = plans.findLast(({ from }) => from <= day);
    const plan = row ? toPlan(row) : null;
    if (!plan) return { targets, trains: null };
    const trains = chosen.has(day)
      ? chosen.get(day) === 'training'
      : plan.weekdays.includes(weekdayOf(day)) || trained.has(day);
    return { targets: targetsFor(targets, plan, trains), trains };
  };
}

export const getDayTargets = (db: Db, day: Day): DayTargets => dayTargets(db)(day);

/** The targets of each day, for charts with a bar for every day. Without a plan, only the days they changed. */
export function targetsByDay(db: Db, from: Day, to: Day): (Targets & { from: Day })[] {
  if (!db.getFirstSync('SELECT 1 FROM training_plan WHERE extra_kcal > 0 AND deleted_at IS NULL')) {
    return targetHistory(db);
  }
  const targetsOn = dayTargets(db);
  const days: (Targets & { from: Day })[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const { targets } = targetsOn(day);
    if (targets) days.push({ ...targets, from: day });
  }
  return days;
}

/** The days to suggest for a new plan: the ones of your training week, or else the ones you've trained on lately. */
export function usualTrainingDays(db: Db, today: Day): number[] {
  const planned = plannedWeekdays(db);
  if (planned.length > 0 && planned.length < 7) return planned;
  const trained = db.getAllSync<{ day: Day }>(
    `SELECT DISTINCT log_date AS day FROM workout
     WHERE deleted_at IS NULL AND finished_at IS NOT NULL AND log_date > ? AND log_date <= ?`,
    addDays(today, -28),
    today,
  );
  return guessWeekdays(
    trained.map(({ day }) => day),
    getAbout(db).workoutsWeek,
  );
}
