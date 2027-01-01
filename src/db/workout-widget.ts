import { drawingShapes } from '../lib/art.ts';
import type { Shape } from '../lib/barbell-art.ts';
import { addDays, type Day, dayLetter } from '../lib/dates.ts';
import type { Theme } from '../lib/palette.ts';
import { nextTextShort, type WeekDay, weekText } from '../lib/training-week.ts';
import { weekMarks } from '../lib/week-marks.ts';
import { mainDrawing } from './drawings.ts';
import { upNext } from './training-week.ts';
import type { Db } from './types.ts';
import { currentWorkout } from './workouts.ts';

type Looks = { light: Theme; dark: Theme };
type Pair<T> = { light: T; dark: T };
/** An exercise, as paths with a color for each. `box` is the part of the grid that it takes up: x, y, width, height. */
type Figure = { box: [number, number, number, number]; paths: string[]; fills: Pair<string[]> };
type WidgetDay = {
  day: Day;
  /** What stands above the name. */
  text: string;
  name: string;
  /** Which of `figures` it has. */
  figure: number | null;
  /** The page that a tap opens. */
  page: string;
  /** The seven days of a training week. Null for who doesn't have one. */
  week: {
    letters: string[];
    /** Which of those is today. */ today: number;
    marks: Pair<Shape[]>;
    spoken: string;
  } | null;
};
/** Everything the workout widget shows, worked out. It has no way to look anything up. */
export type WorkoutWidgetData = {
  colors: Pair<{ ground: string; ink: string; quiet: string }>;
  figures: Figure[];
  days: WidgetDay[];
};

/** Android only reads #AARRGGBB, and not rgba(), which is how the app writes a color you can see through. */
export function forAndroid(color: string): string {
  const [red, green, blue, alpha] =
    color
      .match(/^rgba\((.*)\)$/)?.[1]!
      .split(',')
      .map(Number) ?? [];
  if (alpha === undefined) return color;
  return `#${[alpha * 255, red!, green!, blue!].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
}

/** The next workout today and on the seven days after it, for a morning before the app was opened. */
export function workoutWidgetData(db: Db, ref: Db, today: Day, weekStart: number, looks: Looks): WorkoutWidgetData {
  const figures: Figure[] = [];
  const places = new Map<string, number | null>();
  const pair = <T>(make: (theme: Theme) => T): Pair<T> => ({ light: make(looks.light), dark: make(looks.dark) });

  /** Where the drawing of an exercise is in `figures`. Each one only goes in once. */
  function place(exerciseId: string): number | null {
    const saved = places.get(exerciseId);
    if (saved !== undefined) return saved;
    const drawing = mainDrawing(ref, exerciseId);
    const at = drawing
      ? figures.push({
          box: [drawing.x, drawing.y, drawing.width, drawing.height],
          paths: drawingShapes(drawing, looks.light).map(({ d }) => d),
          fills: pair((theme) => drawingShapes(drawing, theme).map(({ fill }) => forAndroid(fill!))),
        }) - 1
      : null;
    places.set(exerciseId, at);
    return at;
  }
  /** The first exercise of a template that has one. */
  function figureOf(templateId: string): number | null {
    const exercises = db.getAllSync<{ id: string }>(
      'SELECT exercise_id AS id FROM template_exercise WHERE template_id = ? AND deleted_at IS NULL ORDER BY position',
      templateId,
    );
    for (const { id } of exercises) {
      const at = place(id);
      if (at !== null) return at;
    }
    return null;
  }
  const weekFor = (week: WeekDay[], day: Day) => ({
    letters: week.map((one) => dayLetter(one.day)),
    today: week.findIndex((one) => one.day === day),
    marks: pair((theme) => weekMarks(week, theme)),
    spoken: weekText(week, day),
  });

  const running = currentWorkout(db);
  const on = upNext(db, today, weekStart);
  const days = Array.from({ length: 8 }, (_, i): WidgetDay => {
    const day = addDays(today, i);
    const { next, week } = on(day);
    const more = { day, week: week && weekFor(week, day) };
    if (running && i === 0) {
      const { id, name, templateId } = running;
      const figure = templateId === null ? null : figureOf(templateId);
      return { ...more, text: 'Going on now', name, figure, page: `workout/${id}` };
    }
    return next
      ? {
          ...more,
          text: nextTextShort(next.plannedFor, day),
          name: next.plan.name,
          figure: figureOf(next.plan.id),
          page: 'workouts',
        }
      : { ...more, text: '', name: 'Start a workout', figure: place('fed:Barbell_Deadlift'), page: 'workouts' };
  });
  return { colors: pair(({ ground, ink, quiet }) => ({ ground, ink, quiet })), figures, days };
}
