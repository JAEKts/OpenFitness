import { addDays, type Day } from '../lib/dates.ts';
import { type DoneWorkout, lately, nextUp } from '../lib/next-up.ts';
import { readReminders, withReminder } from '../lib/reminders.ts';
import { planFits } from '../lib/training-days.ts';
import { type Planned, type PlannedDay, type Week, type WeekDay, weekOf, weeksInARow } from '../lib/training-week.ts';
import { getPlannedDays, plannedWeekdays } from './planned-days.ts';
import { changeSettings, getSettings } from './settings.ts';
import { getTargets } from './targets.ts';
import { getTemplates, type Template } from './templates.ts';
import { getTrainingPlan, setTrainingPlan } from './training-plan.ts';
import { now, type Db } from './types.ts';

const same = (some: number[], others: number[]) => some.join() === others.join();

/**
 * Changes the week. A workout reminder and extra calories that were on its days go along with it, and ones on days of
 * their own stay there. So do all of them once the week is empty, because then it's no longer about those days.
 */
function change(db: Db, today: Day, run: () => void) {
  const before = plannedWeekdays(db);
  run();
  const weekdays = plannedWeekdays(db);
  if (weekdays.length === 0 || same(before, weekdays)) return;

  const plan = getTrainingPlan(db, today);
  const kcal = getTargets(db, today)?.kcal ?? 0;
  if (plan && same(plan.weekdays, before) && planFits({ ...plan, weekdays }, kcal)) {
    setTrainingPlan(db, today, { ...plan, weekdays });
  }
  const { reminders } = getSettings(db);
  const reminder = readReminders(reminders).find(({ about }) => about === 'workout');
  if (reminder && same(reminder.weekdays, before)) {
    changeSettings(db, { reminders: withReminder(reminders, 'workout', { ...reminder, weekdays }) });
  }
}

/** Puts something on a day of the week, or with null takes it off again. */
export const planDay = (db: Db, today: Day, weekday: number, what: Planned | null) =>
  change(db, today, () => put(db, weekday, what));

function put(db: Db, weekday: number, what: Planned | null) {
  if (what === null) {
    db.runSync('UPDATE planned_day SET deleted_at = ? WHERE weekday = ? AND deleted_at IS NULL', now(), weekday);
    return;
  }
  db.runSync(
    `INSERT INTO planned_day (weekday, template_id, folder_id) VALUES (?, ?, ?)
     ON CONFLICT (weekday) DO UPDATE
       SET template_id = excluded.template_id, folder_id = excluded.folder_id, deleted_at = NULL`,
    weekday,
    what.templateId,
    what.folderId,
  );
}

/** Takes everything off the week. Then the app is as it was before there was one. */
export const clearWeek = (db: Db) =>
  db.runSync('UPDATE planned_day SET deleted_at = ? WHERE deleted_at IS NULL', now());

/** Puts a week back that was cleared. */
export const planWeek = (db: Db, week: PlannedDay[]) => week.forEach((one) => put(db, one.weekday, one));

/** The templates with something in them, which are the ones that can be done. */
export function fullTemplates(db: Db): Template[] {
  const full = new Set(
    db
      .getAllSync<{ id: string }>('SELECT DISTINCT template_id AS id FROM template_exercise WHERE deleted_at IS NULL')
      .map(({ id }) => id),
  );
  return getTemplates(db).filter(({ id }) => full.has(id));
}

/** The workouts of the last four weeks, the first one first. */
const recentWorkouts = (db: Db, today: Day): DoneWorkout[] =>
  db.getAllSync<DoneWorkout>(
    `SELECT log_date AS day, template_id AS templateId, name FROM workout
     WHERE finished_at IS NOT NULL AND deleted_at IS NULL AND log_date > ? ORDER BY log_date, started_at`,
    addDays(today, -lately),
  );

/**
 * The week around any day from today on, as if nothing else gets done until then. Null when nothing is planned, so
 * that everything that shows it knows to leave it out. It reads once, for as many days as you ask about.
 */
export function trainingWeek(db: Db, today: Day, weekStart: number): ((day: Day) => Week<Template>) | null {
  const planned = getPlannedDays(db);
  if (planned.length === 0) return null;
  const templates = fullTemplates(db);
  const done = recentWorkouts(db, today);
  const weekFor = (day: Day) => weekOf(planned, templates, done, day, weekStart);
  return weekFor(today).next ? weekFor : null;
}

export type UpNext = {
  /** `plannedFor` is null when nobody planned it, and it's just the one they did longest ago. */
  next: { plan: Template; plannedFor: Day | null } | null;
  week: WeekDay[] | null;
};

/** What comes first on any day from today on: what's planned, or for who doesn't plan, the one they did longest ago. */
export function upNext(db: Db, today: Day, weekStart: number): (day: Day) => UpNext {
  const week = trainingWeek(db, today, weekStart);
  if (week) {
    return (day) => {
      const { days, next } = week(day);
      return { next: next && { plan: next.plan, plannedFor: next.day }, week: days };
    };
  }
  const templates = fullTemplates(db);
  const done = recentWorkouts(db, today);
  return (day) => {
    const plan = nextUp(templates, done, day);
    return { next: plan && { plan, plannedFor: null }, week: null };
  };
}

/** For how many weeks in a row you trained. */
export const getWeeksInARow = (db: Db, today: Day, weekStart: number): number =>
  weeksInARow(
    db
      .getAllSync<{ day: Day }>(
        `SELECT DISTINCT log_date AS day FROM workout
         WHERE finished_at IS NOT NULL AND deleted_at IS NULL AND log_date <= ? ORDER BY log_date DESC`,
        today,
      )
      .map(({ day }) => day),
    today,
    weekStart,
  );
