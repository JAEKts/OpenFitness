import type { Day } from '../lib/dates.ts';
import { nameKey, otherNameKey, wordsKey } from '../lib/exercise-names.ts';
import { type ImportedExercise, type ImportedWorkout, minuteOf } from '../lib/imported.ts';
import { plain } from '../lib/text.ts';
import { setFields, type Tracking } from '../lib/tracking.ts';
import { allExercises, createExercise, type Exercise } from './exercises.ts';
import { getTemplates, templateFromWorkout } from './templates.ts';
import type { Db } from './types.ts';

export type Match = {
  /** The name in the other app. */
  from: string;
  /** Null when it isn't in the list, so it will be added as your own. */
  exerciseId: string | null;
  name: string;
  tracking: Tracking;
};

/**
 * Made from the start time and name, so importing the same workout again never adds it twice. Hevy takes over
 * what someone logged in Strong before, so it's the same for both.
 */
const importId = ({ minute, name }: ImportedWorkout) => `strong:${minute}:${nameKey(name)}`;

/** The ids of workouts that are here already, found by when they started and their name. */
function findKnown(db: Db): (workout: ImportedWorkout) => string | undefined {
  const rows = db.getAllSync<{ id: string; name: string; at: string }>(
    'SELECT id, name, started_at AS at FROM workout WHERE deleted_at IS NULL',
  );
  const ids = new Set(rows.map(({ id }) => id));
  // One that was logged in this app, and exported, has another kind of id.
  const byStart = new Map(rows.map(({ id, name, at }) => [`${minuteOf(at)} ${nameKey(name)}`, id]));
  return (workout) => {
    const id = importId(workout);
    return ids.has(id) ? id : byStart.get(`${workout.minute} ${nameKey(workout.name)}`);
  };
}

/** What an exercise was measured in, going by what was logged for it. */
function trackingOf(sets: ImportedExercise['sets']): Tracking {
  if (sets.some((set) => set.distance_m)) return 'distance_duration';
  const withReps = sets.filter((set) => set.reps);
  if (withReps.length === 0 && sets.some((set) => set.duration_s)) return 'duration';
  return withReps.length > 0 && withReps.every((set) => set.weight) ? 'weight_reps' : 'bodyweight_reps';
}

/** Finds each exercise in the list by name. Two different exercises never end up as one. */
export function matchExercises(db: Db, workouts: ImportedWorkout[]): Match[] {
  const setsOf = new Map<string, ImportedExercise['sets']>();
  for (const { name, sets } of workouts.flatMap((workout) => workout.exercises)) {
    setsOf.set(name, [...(setsOf.get(name) ?? []), ...sets]);
  }
  const all = allExercises(db);
  const list = new Map(all.map((exercise) => [nameKey(exercise.name), exercise]));
  // Only for names that no other exercise has the same words in.
  const byWords = new Map<string, Exercise | null>();
  for (const exercise of all)
    byWords.set(wordsKey(exercise.name), byWords.has(wordsKey(exercise.name)) ? null : exercise);
  const taken = new Set<string>();
  const matches = new Map<string, Match>();

  // Exact names first, so they win over an exercise that goes by another name there.
  for (const find of [
    (name: string) => list.get(nameKey(name)),
    (name: string) => list.get(otherNameKey(name) ?? ''),
    (name: string) => byWords.get(wordsKey(name)),
  ]) {
    for (const [from, sets] of setsOf) {
      const found = find(from);
      if (!found || taken.has(found.id) || matches.has(from)) continue;
      // Ours has to have a box for everything that was logged, or numbers would go missing.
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

/** What both apps call a workout that was started empty. Hevy puts a symbol after it: "Evening workout 🏋️". */
const unplanned = /^(early |late )?(morning|midday|noon|lunch|afternoon|evening|night) workout$/;

export type TemplateChoice = { name: string; lastDay: Day; exists: boolean };
export type ImportPlan = {
  /** Workouts that aren't in the app yet. */
  fresh: number;
  known: number;
  sets: number;
  firstDay: Day;
  lastDay: Day;
  matches: Match[];
  /** Names worth keeping as a template, latest first. */
  templates: TemplateChoice[];
};

export function planImport(db: Db, workouts: ImportedWorkout[]): ImportPlan {
  const known = workouts.filter(findKnown(db)).length;
  const existing = new Set(getTemplates(db).map((template) => nameKey(template.name)));
  const latest = new Map<string, TemplateChoice>();
  const byDate = [...workouts].sort((a, b) => a.minute.localeCompare(b.minute));
  for (const { name, day } of byDate) {
    if (
      unplanned.test(
        plain(name)
          .replace(/[^a-z ]/g, '')
          .trim(),
      )
    )
      continue;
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
export function importWorkouts(db: Db, workouts: ImportedWorkout[], templateNames: string[]) {
  const known = findKnown(db);
  const idOf = (workout: ImportedWorkout) => known(workout) ?? importId(workout);
  // What was logged in this app has more to it than a file says, so that stays as it is.
  const others = workouts.filter((workout) => idOf(workout) === importId(workout));
  const exercises = new Map(
    matchExercises(db, others).map(({ from, exerciseId, name, tracking }) => [
      from,
      { id: exerciseId ?? createExercise(db, name, tracking), tracking },
    ]),
  );

  const rows = { workouts: [] as object[], exercises: [] as object[], sets: [] as object[] };
  for (const workout of others) {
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
    templateFromWorkout(db, idOf(latest), latest.name);
  }
}
