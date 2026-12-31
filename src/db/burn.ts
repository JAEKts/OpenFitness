import { checkDays, checkNeeds, estimateBurn, type Estimate, type LogDay, worthChanging } from '../lib/burn.ts';
import { addDays, type Day, today } from '../lib/dates.ts';
import { shiftMacros, suggestMacros } from '../lib/macros.ts';
import { aimFor, type Needs, workOut } from '../lib/needs.ts';
import { average } from '../lib/scale.ts';
import { weeklyChange } from '../lib/trend.ts';
import { getGoal } from './goals.ts';
import { type LoggedDay, loggedDays } from './logged-days.ts';
import { getAbout } from './profile.ts';
import { weighIns } from './progress.ts';
import { getTargets, hasOwnTargets, setTargets } from './targets.ts';
import { newId, now, type Db } from './types.ts';

/** Every day up to `until` with a weigh-in, with food that counts, or both. */
function getLog(db: Db, until: Day, logged: LoggedDay[]): LogDay[] {
  const log = new Map<Day, LogDay>();
  for (const { day, value } of weighIns(db)) if (day <= until) log.set(day, { day, kcal: null, weightKg: value });
  for (const { day, kcal, counts } of logged) {
    if (counts) log.set(day, { day, kcal, weightKg: log.get(day)?.weightKg ?? null });
  }
  return [...log.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** What the equation from the setup says at a body weight, and how far off it can be. */
function fromEquation(db: Db, weightKg: number): { burn: number; error: number } | null {
  const { sex, age, heightCm, walkMinutes, workoutsWeek } = getAbout(db);
  if (age === null || heightCm === null || walkMinutes === null || workoutsWeek === null) return null;
  const { burn, high } = workOut({ sex, age, heightCm, weightKg, walkMinutes, workoutsWeek, rate: 0 });
  return { burn, error: high - burn };
}

/** The days you went from gaining to losing, or any other change of direction. */
function newDirections(db: Db): Day[] {
  const goals = db.getAllSync<{ day: Day; kind: string }>(
    'SELECT starts_on AS day, kind FROM goal WHERE deleted_at IS NULL ORDER BY starts_on, created_at',
  );
  return goals.filter(({ kind }, i) => i > 0 && kind !== goals[i - 1]!.kind).map(({ day }) => day);
}

export type Check = {
  /** The end of the four weeks. Null until there's a weigh-in and a day of food. */
  on: Day | null;
  /** What the last four weeks have. Only days of food that count. */
  foodDays: number;
  weighIns: number;
  /** The four weeks are over, and there's enough to go by. */
  ready: boolean;
};

export type Burn = {
  /** One for each day since the first weigh-in. Empty without one, or without the setup. */
  estimates: Estimate[];
  equation: number | null;
  check: Check;
};

/** Everything about your burn up to a day. `logged` saves reading those days again, for who has them already. */
export function getBurn(db: Db, until: Day = today(), logged = loggedDays(db, until)): Burn {
  const log = getLog(db, until, logged);
  const first = log.find(({ weightKg }) => weightKg !== null);
  const equation = first ? fromEquation(db, first.weightKg!) : null;
  const estimates = equation ? estimateBurn(log, equation, until, newDirections(db)) : [];

  const recent = log.filter(({ day }) => day > addDays(until, -checkDays));
  const eaten = recent.filter(({ kcal }) => kcal !== null).length;
  const weighed = recent.filter(({ weightKg }) => weightKg !== null).length;
  const firstFood = log.find(({ kcal }) => kcal !== null);
  const last = db.getFirstSync<{ day: Day }>(
    'SELECT as_of AS day FROM burn_estimate WHERE deleted_at IS NULL ORDER BY as_of DESC LIMIT 1',
  );
  const from = last?.day ?? (first && firstFood ? (first.day > firstFood.day ? first.day : firstFood.day) : null);
  const on = from && equation ? addDays(from, checkDays) : null;
  const ready = on !== null && on <= until && eaten >= checkNeeds && weighed >= checkNeeds;
  return { estimates, equation: equation?.burn ?? null, check: { on, foodDays: eaten, weighIns: weighed, ready } };
}

/** Whether to point out on Today that a check is waiting. Quick on the days when it can't be. */
export function checkIsReady(db: Db, on: Day = today()): boolean {
  const since = db.getFirstSync<{ day: Day | null }>(
    `SELECT max(day) AS day FROM (
       SELECT max(as_of) AS day FROM burn_estimate WHERE deleted_at IS NULL
       UNION ALL SELECT min(log_date) FROM body_entry WHERE kind = 'weight' AND deleted_at IS NULL)`,
  )!.day;
  return since !== null && since <= addDays(on, -checkDays) && getBurn(db, on).check.ready;
}

/** What a check found: what it goes by, and whether your target still fits. */
export type Finding = {
  estimate: Estimate;
  equation: number;
  foodDays: number;
  weighIns: number;
  /** Calories a day, on average, on the days that count. */
  eaten: number;
  /** How much body weight changed in a week. Null with too few weigh-ins to tell. */
  weeklyKg: number | null;
  /** Your target now, or null without one. */
  target: number | null;
  /** What your goal asks for with this burn. Without a goal, it's enough to stay the same. */
  aim: Pick<Needs, 'change' | 'kcal' | 'held'>;
  /** The target is far enough off to be worth changing. */
  isOff: boolean;
};

export function getFinding(db: Db, on: Day = today()): Finding | null {
  const logged = loggedDays(db, on);
  const { estimates, equation, check } = getBurn(db, on, logged);
  const estimate = estimates.at(-1);
  const { sex, age, heightCm } = getAbout(db);
  if (!estimate || equation === null || age === null || heightCm === null) return null;

  const recent = getLog(db, on, logged).filter(({ day }) => day > addDays(on, -checkDays));
  const eaten = average(recent.flatMap(({ kcal }) => kcal ?? []));
  if (eaten === null) return null;
  const weights = recent.flatMap(({ day, weightKg }) => (weightKg === null ? [] : { day, value: weightKg }));
  const target = getTargets(db, on)?.kcal ?? null;
  const aim = aimFor(estimate.burn, sex, { age, heightCm, weightKg: estimate.weightKg }, getGoal(db)?.rate ?? 0);
  return {
    estimate,
    equation,
    foodDays: check.foodDays,
    weighIns: check.weighIns,
    eaten,
    weeklyKg: weeklyChange(weights),
    target,
    aim,
    isOff: target === null || Math.abs(target - aim.kcal) >= worthChanging,
  };
}

/** Files a check, so the next one is four weeks away, and changes the targets if you want that. */
export function finishCheck(db: Db, on: Day, finding: Finding, useTarget: boolean) {
  const { estimate, equation, foodDays, weighIns, eaten, weeklyKg, aim } = finding;
  db.runSync(
    `INSERT INTO burn_estimate (id, as_of, window_days, complete_days, weigh_ins, avg_intake_kcal, weight_kg_per_day,
                                formula_kcal, burn_kcal, low_kcal, high_kcal, target_kcal, accepted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    newId(db),
    on,
    checkDays,
    foodDays,
    weighIns,
    eaten,
    weeklyKg === null ? null : weeklyKg / 7,
    equation,
    estimate.burn,
    estimate.low,
    estimate.high,
    aim.kcal,
    useTarget ? now() : null,
  );
  if (!useTarget) return;
  const current = getTargets(db, on);
  const own = current !== null && hasOwnTargets(db, on);
  setTargets(
    db,
    on,
    own ? shiftMacros(current, aim.kcal) : { kcal: aim.kcal, ...suggestMacros(aim.kcal, estimate.weightKg) },
    own ? 'user' : 'auto',
  );
}
