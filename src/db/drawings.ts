import type { Db } from './types.ts';

/**
 * A drawing of an exercise, as SVG paths on a grid of 1000 by 1000: the lines, and what goes below them, each in a
 * color of its own. `dark` is the side that faces away from the light.
 * `wire` goes on top of the lines: the ones with nothing beside them. So does `bar`, the inside of a thick one.
 */
export type ExerciseDrawing = {
  line: string;
  body: string | null;
  cloth: string | null;
  weight: string | null;
  steel: string | null;
  pad: string | null;
  dark: string | null;
  wire: string | null;
  bar: string | null;
  /** The part of the grid that it takes up. */
  x: number;
  y: number;
  width: number;
  height: number;
};

const columns = 'd.line, d.body, d.cloth, d.weight, d.steel, d.pad, d.dark, d.wire, d.bar, d.x, d.y, d.width, d.height';

/** The drawings of how an exercise goes, in turn. They all line up. Most exercises have none. */
export const drawingsOf = (ref: Db, exerciseId: string): ExerciseDrawing[] =>
  ref.getAllSync<ExerciseDrawing>(
    `SELECT ${columns} FROM exercise_drawing e JOIN drawing d ON d.name = e.drawing
     WHERE e.exercise_id = ? ORDER BY d.position`,
    exerciseId,
  );

/** The one that says most about it, for in a list. */
export const mainDrawing = (ref: Db, exerciseId: string): ExerciseDrawing | null =>
  ref.getFirstSync<ExerciseDrawing>(
    `SELECT ${columns} FROM exercise_drawing e JOIN drawing d ON d.name = e.drawing
     WHERE e.exercise_id = ? AND d.position = 1`,
    exerciseId,
  ) ?? null;
