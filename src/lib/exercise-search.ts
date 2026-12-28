import { plain, stem } from './text.ts';

/** Gym shorthand, and what the exercise list calls it. */
const shorthand: Record<string, string> = {
  bb: 'barbell',
  db: 'dumbbell',
  kb: 'kettlebell',
  ohp: 'overhead press',
  rdl: 'romanian deadlift',
  pullup: 'pull up',
  chinup: 'chin up',
  pushup: 'push up',
  situp: 'sit up',
};

/**
 * Everyday lifts, which get a head start. The list names plain versions at more length than unusual
 * ones, so without this "bench press" would open with the kind that uses chains.
 */
export const everyday = new Set([
  'Barbell Bench Press - Medium Grip',
  'Barbell Incline Bench Press - Medium Grip',
  'Dumbbell Bench Press',
  'Incline Dumbbell Press',
  'Dumbbell Flyes',
  'Pushups',
  'Dips - Chest Version',
  'Dips - Triceps Version',
  'Barbell Squat',
  'Barbell Full Squat',
  'Front Barbell Squat',
  'Goblet Squat',
  'Split Squat with Dumbbells',
  'Leg Press',
  'Leg Extensions',
  'Lying Leg Curls',
  'Seated Leg Curl',
  'Standing Calf Raises',
  'Barbell Lunge',
  'Dumbbell Lunges',
  'Barbell Hip Thrust',
  'Barbell Deadlift',
  'Romanian Deadlift',
  'Sumo Deadlift',
  'Bent Over Barbell Row',
  'One-Arm Dumbbell Row',
  'Seated Cable Rows',
  'Pullups',
  'Chin-Up',
  'Wide-Grip Lat Pulldown',
  'Face Pull',
  'Barbell Shrug',
  'Standing Military Press',
  'Barbell Shoulder Press',
  'Dumbbell Shoulder Press',
  'Side Lateral Raise',
  'Barbell Curl',
  'Dumbbell Bicep Curl',
  'Hammer Curls',
  'Triceps Pushdown',
  'EZ-Bar Skullcrusher',
  'Plank',
  'Crunches',
  'Hanging Leg Raise',
  'Running, Treadmill',
  'Rowing, Stationary',
  'Bicycling, Stationary',
]);

/** The search as typed, plus the list's own name for an overhead press. */
function readings(query: string): string[][] {
  const words = plain(query)
    .split(' ')
    .filter(Boolean)
    .flatMap((word) => (shorthand[stem(word)] ?? word).split(' '))
    .map(stem);
  const overhead = words.includes('overhead') && words.includes('press');
  return overhead ? [words, words.map((w) => (w === 'overhead' ? 'military' : w))] : [words];
}

/** Higher is better, null is no match. Spaces don't matter, so "pull up" finds "Pullups". */
function match(name: string, words: string[]): number | null {
  const parts = plain(name).split(' ');
  const phrase = words.join('');
  const phraseAt = parts.findIndex((_, i) => parts.slice(i).join('').startsWith(phrase));
  const everyWord = words.every((word) => parts.some((part) => part.startsWith(word)));
  if (phraseAt < 0 && !everyWord) return null;
  return (phraseAt === 0 ? 60 : 0) + (phraseAt >= 0 ? 40 : 0) - name.length;
}

type Searchable = { name: string; timesUsed: number };

/** Exercises you've used come first, then everyday lifts, then the closest and shortest names. */
export function searchExercises<T extends Searchable>(all: T[], query: string): T[] {
  const ways = readings(query).filter((words) => words.length > 0);
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  if (ways.length === 0) {
    const head = (item: T) => item.timesUsed * 2 + (everyday.has(item.name) ? 1 : 0);
    return [...all].sort((a, b) => head(b) - head(a) || byName(a, b));
  }
  const found: { item: T; score: number }[] = [];
  for (const item of all) {
    const scores = ways.map((words) => match(item.name, words)).filter((s) => s !== null);
    if (scores.length === 0) continue;
    const known = item.timesUsed > 0 ? 200 + item.timesUsed : 0;
    found.push({ item, score: Math.max(...scores) + known + (everyday.has(item.name) ? 100 : 0) });
  }
  return found.sort((a, b) => b.score - a.score || byName(a.item, b.item)).map((f) => f.item);
}
