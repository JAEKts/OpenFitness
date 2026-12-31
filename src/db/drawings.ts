import type { Db } from './types.ts';

/** The drawings of how an exercise goes, as SVG paths on a grid of 1000 by 1000. Most exercises have none. */
export const drawingsOf = (ref: Db, exerciseId: string): string[] =>
  ref
    .getAllSync<{ path: string }>(
      `SELECT d.path FROM exercise_drawing e JOIN drawing d ON d.name = e.drawing
       WHERE e.exercise_id = ? ORDER BY d.position`,
      exerciseId,
    )
    .map(({ path }) => path);

/** The one that says most about it, for in a list. */
export const mainDrawing = (ref: Db, exerciseId: string): string | null =>
  ref.getFirstSync<{ path: string }>(
    `SELECT d.path FROM exercise_drawing e JOIN drawing d ON d.name = e.drawing
     WHERE e.exercise_id = ? AND d.position = 1`,
    exerciseId,
  )?.path ?? null;
