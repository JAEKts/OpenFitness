import type { Program } from '../lib/programs.ts';
import { addFolder, getFolders } from './folders.ts';
import { addExercise, setRange } from './sets.ts';
import { createTemplate, getTemplates } from './templates.ts';
import type { Db } from './types.ts';

/** "Push 2" when there's a Push already, because a template is also found by its name. */
function freeName(name: string, taken: { name: string }[]): string {
  const names = new Set(taken.map((other) => other.name.toLowerCase()));
  let number = 1;
  const next = () => (number === 1 ? name : `${name} ${number}`);
  while (names.has(next().toLowerCase())) number++;
  return next();
}

/** Makes a template of each workout, in a folder with the program's name. Returns the folder. */
export function addProgram(db: Db, { name, workouts }: Program): string {
  const folder = addFolder(db, freeName(name, getFolders(db)));
  for (const workout of workouts) {
    const template = createTemplate(db, freeName(workout.name, getTemplates(db)), folder);
    for (const { exercise, sets, ...goal } of workout.exercises) {
      const found = db.getFirstSync<{ id: string }>(
        'SELECT id FROM exercise WHERE name = ? AND deleted_at IS NULL ORDER BY source LIMIT 1',
        exercise,
      );
      if (!found) continue; // someone deleted it
      const row = addExercise(
        db,
        'template',
        template,
        found.id,
        Array.from({ length: sets }, () => 'normal' as const),
      );
      if ('reps' in goal) setRange(db, 'template', row, goal.reps);
      else db.runSync('UPDATE template_set SET duration_s = ? WHERE template_exercise_id = ?', goal.seconds, row);
    }
  }
  return folder;
}
