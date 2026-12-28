import type { Day } from '../lib/dates.ts';
import { nameKey, otherNameKey, type StrongExercise, type StrongWorkout } from '../lib/strong.ts';
import { setFields, type Tracking } from '../lib/tracking.ts';
import { allExercises, createExercise } from './exercises.ts';
import { getTemplates, templateFromWorkout } from './templates.ts';
import type { Db } from './types.ts';

export type Match = {
  /** The name in Strong. */
  from: string;
  /** Null when it isn't in the list, so it will be added as your own. */
  exerciseId: string | null;
  name: string;
  tracking: Tracking;
};

/** Made from the start time and name, so importing the same workout again never adds it twice. */
const importId = ({ minute, name }: StrongWorkout) => `strong:${minute}:${nameKey(name)}`;

/** What an exercise was measured in, going by what was logged for it. */
function trackingOf(sets: StrongExercise['sets']): Tracking {
  if (sets.some((set) => set.distance_m)) return 'distance_duration';
  const withReps = sets.filter((set) => set.reps);
  if (withReps.length === 0 && sets.some((set) => set.duration_s)) return 'duration';
  return withReps.length > 0 && withReps.every((set) => set.weight) ? 'weight_reps' : 'bodyweight_reps';
}

/** Finds each exercise in the list by name. Two different exercises never end up as one. */
export function matchExercises(db: Db, workouts: StrongWorkout[]): Match[] {
  const setsOf = new Map<string, StrongExercise['sets']>();
  for (const { name, sets } of workouts.flatMap((workout) => workout.exercises)) {
    setsOf.set(name, [...(setsOf.get(name) ?? []), ...sets]);
  }
  const list = new Map(allExercises(db).map((exercise) => [nameKey(exercise.name), exercise]));
  const taken = new Set<string>();
  const matches = new Map<string, Match>();

  // Exact names first, so they win over an exercise that goes by another name in Strong.
  for (const keyOf of [nameKey, otherNameKey]) {
    for (const [from, sets] of setsOf) {
      const found = list.get(keyOf(from) ?? '');
      if (!found || taken.has(found.id) || matches.has(from)) continue;
      // Ours has to have a box for everything Strong logged, or numbers would go missing.
      const fields = setFields[found.tracking];
      const fits = sets.every((set) =>
        (['reps', 'distance_m', 'duration_s'] as const).every((field) => !set[field] || fields.includes(field)),
      );
      if (!fits) continue;
      taken.add(found.id);
      matches.set(from, { from, exerciseId: found.id, name: found.name, tracking: found.tracking });
    }
  }
  return [...setsOf].map(([from, sets]) => {
    const tracking = trackingOf(sets);
    // Only when the name is taken by one that's measured differently.
    const suffix = { duration: ' (time)', distance_duration: ' (distance)' }[tracking as string] ?? ' (reps)';
    const name = list.has(nameKey(from)) ? from + suffix : from;
    const known = list.get(nameKey(name));
    return matches.get(from) ?? { from, exerciseId: known?.id ?? null, name, tracking };
  });
}

export type TemplateChoice = { name: string; lastDay: Day; exists: boolean };
export type ImportPlan = {
  /** Workouts that aren't in the app yet. */
  fresh: number;
  known: number;
  sets: number;
  firstDay: Day;
  lastDay: Day;
  matches: Match[];
  /** Names worth keeping as a template, latest first. Strong names unplanned workouts by the time of day. */
  templates: TemplateChoice[];
};

export function planImport(db: Db, workouts: StrongWorkout[]): ImportPlan {
  const ids = JSON.stringify(workouts.map(importId));
  const known = db.getFirstSync<{ n: number }>(
    'SELECT count(*) AS n FROM workout WHERE deleted_at IS NULL AND id IN (SELECT value FROM json_each(?))',
    ids,
  )!.n;
  const existing = new Set(getTemplates(db).map((template) => nameKey(template.name)));
  const latest = new Map<string, TemplateChoice>();
  const byDate = [...workouts].sort((a, b) => a.minute.localeCompare(b.minute));
  for (const { name, day } of byDate) {
    if (/^(early |late )?(morning|midday|noon|afternoon|evening|night) workout$/i.test(name)) continue;
    latest.set(nameKey(name), { name, lastDay: day, exists: existing.has(nameKey(name)) });
  }
  return {
    fresh: workouts.length - known,
    known,
    sets: workouts.reduce((sum, { exercises }) => sum + exercises.reduce((n, { sets }) => n + sets.length, 0), 0),
    firstDay: byDate[0]?.day ?? '',
    lastDay: byDate.at(-1)?.day ?? '',
    matches: matchExercises(db, workouts),
    templates: [...latest.values()].sort((a, b) => b.lastDay.localeCompare(a.lastDay)),
  };
}

/** Adds the workouts, and makes a template from the latest workout with each of `templateNames`. */
export function importWorkouts(db: Db, workouts: StrongWorkout[], templateNames: string[]) {
  const exercises = new Map(
    matchExercises(db, workouts).map(({ from, exerciseId, name, tracking }) => [
      from,
      { id: exerciseId ?? createExercise(db, name, tracking), tracking },
    ]),
  );

  const rows = { workouts: [] as object[], exercises: [] as object[], sets: [] as object[] };
  for (const workout of workouts) {
    const id = importId(workout);
    const { name, day, startedAt, seconds, notes } = workout;
    const finishedAt = new Date(Date.parse(startedAt) + (seconds ?? 0) * 1000).toISOString();
    rows.workouts.push({ id, name, day, startedAt, finishedAt, notes });
    const groups = [...new Set(workout.exercises.map(({ group }) => group).filter(Boolean))];

    workout.exercises.forEach((exercise, i) => {
      const { id: exerciseId, tracking } = exercises.get(exercise.name)!;
      const row = `${id}:${i}`;
      const group = exercise.group ? groups.indexOf(exercise.group) + 1 : null;
      rows.exercises.push({
        id: row,
        workoutId: id,
        exerciseId,
        position: i + 1,
        group,
        rest: exercise.restSeconds,
        notes: exercise.notes,
      });
      exercise.sets.forEach((set, j) => {
        // Older files write 0 for "no weight".
        const weight = set.weight === 0 && tracking !== 'weight_reps' ? null : set.weight;
        const unit = weight === null ? null : set.weightUnit;
        rows.sets.push({ ...set, id: `${row}:${j}`, row, position: j + 1, weight, unit, at: startedAt });
      });
    });
  }

  // All rows of a kind go in with one statement, so years of workouts take seconds, not minutes.
  // A workout you deleted comes back, and one that came from shared text gains the time it took.
  db.runSync(
    `INSERT INTO workout (id, name, log_date, started_at, finished_at, notes)
     SELECT value ->> 'id', value ->> 'name', value ->> 'day', value ->> 'startedAt', value ->> 'finishedAt',
            value ->> 'notes'
     FROM json_each(?) WHERE true
     ON CONFLICT (id) DO UPDATE SET
       deleted_at = NULL,
       started_at = CASE WHEN finished_at = started_at THEN excluded.started_at ELSE started_at END,
       finished_at = CASE WHEN finished_at = started_at THEN excluded.finished_at ELSE finished_at END`,
    JSON.stringify(rows.workouts),
  );
  db.runSync(
    `INSERT INTO workout_exercise (id, workout_id, exercise_id, position, superset_group, rest_seconds, notes)
     SELECT value ->> 'id', value ->> 'workoutId', value ->> 'exerciseId', value ->> 'position', value ->> 'group',
            value ->> 'rest', value ->> 'notes'
     FROM json_each(?) WHERE true
     ON CONFLICT (id) DO UPDATE SET rest_seconds = coalesce(rest_seconds, excluded.rest_seconds)`,
    JSON.stringify(rows.exercises),
  );
  db.runSync(
    `INSERT INTO workout_set (id, workout_exercise_id, position, set_type, weight, weight_unit, reps, distance_m,
                              duration_s, rpe, completed_at)
     SELECT value ->> 'id', value ->> 'row', value ->> 'position', value ->> 'type', value ->> 'weight',
            value ->> 'unit', value ->> 'reps', value ->> 'distance_m', value ->> 'duration_s', value ->> 'rpe',
            value ->> 'at'
     FROM json_each(?) WHERE true
     ON CONFLICT (id) DO NOTHING`,
    JSON.stringify(rows.sets),
  );

  for (const name of templateNames) {
    const latest = workouts
      .filter((workout) => nameKey(workout.name) === nameKey(name))
      .reduce((a, b) => (b.minute > a.minute ? b : a));
    templateFromWorkout(db, importId(latest), latest.name);
  }
}
