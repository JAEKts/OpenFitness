import { addDays, type Day } from '../lib/dates.ts';
import { guessWeekdays, targetsFor, type TrainingPlan, weekdayOf } from '../lib/training-days.ts';
import { getAbout } from './profile.ts';
import { getTargets, targetHistory, type Targets } from './targets.ts';
import { now, type Db } from './types.ts';

/** The plan that counts on a day. Like targets, a new one starts the day you make it. */
export function getTrainingPlan(db: Db, day: Day): TrainingPlan | null {
  const row = db.getFirstSync<{ weekdays: number; extra: number }>(
    `SELECT weekdays, extra_kcal AS extra FROM training_plan
     WHERE valid_from <= ? AND deleted_at IS NULL ORDER BY valid_from DESC LIMIT 1`,
    day,
  );
  if (!row || row.extra === 0 || row.weekdays === 0) return null;
  return { weekdays: [0, 1, 2, 3, 4, 5, 6].filter((weekday) => row.weekdays & (1 << weekday)), extra: row.extra };
}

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

/** Whether a day is one to train on: what you chose for it, or else a workout on it, or else the plan. */
function trainsOn(db: Db, day: Day, plan: TrainingPlan): boolean {
  const chosen = db.getFirstSync<{ type: string | null }>(
    'SELECT day_type AS type FROM day WHERE log_date = ? AND deleted_at IS NULL',
    day,
  )?.type;
  if (chosen) return chosen === 'training';
  return (
    plan.weekdays.includes(weekdayOf(day)) ||
    db.getFirstSync('SELECT 1 FROM workout WHERE log_date = ? AND deleted_at IS NULL', day) !== null
  );
}

export type DayTargets = {
  targets: Targets | null;
  /** Null when every day has the same target. */
  trains: boolean | null;
};

/** The targets for one day, with more on the days you train if that's how you set it up. */
export function getDayTargets(db: Db, day: Day): DayTargets {
  const targets = getTargets(db, day);
  const plan = getTrainingPlan(db, day);
  if (!targets || !plan) return { targets, trains: null };
  const trains = trainsOn(db, day, plan);
  return { targets: targetsFor(targets, plan, trains), trains };
}

/** The targets of each day, for charts with a bar for every day. Without a plan, only the days they changed. */
export function targetsByDay(db: Db, from: Day, to: Day): (Targets & { from: Day })[] {
  if (!db.getFirstSync('SELECT 1 FROM training_plan WHERE extra_kcal > 0 AND deleted_at IS NULL')) {
    return targetHistory(db);
  }
  const days: (Targets & { from: Day })[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const { targets } = getDayTargets(db, day);
    if (targets) days.push({ ...targets, from: day });
  }
  return days;
}

/** The days to suggest for a new plan. */
export function usualTrainingDays(db: Db, today: Day): number[] {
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
