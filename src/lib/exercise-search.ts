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

/** Everyday lifts, which get a head start over the hundreds of unusual ones. */
export const everyday = new Set([
  'Bench Press (Barbell)',
  'Bench Press (Dumbbell)',
  'Incline Bench Press (Barbell)',
  'Incline Bench Press (Dumbbell)',
  'Chest Press (Machine)',
  'Chest Fly (Dumbbell)',
  'Pec Deck (Machine)',
  'Push-Up',
  'Chest Dip',
  'Triceps Dip',
  'Squat (Barbell)',
  'Front Squat (Barbell)',
  'Goblet Squat (Kettlebell)',
  'Bulgarian Split Squat',
  'Leg Press',
  'Leg Extension (Machine)',
  'Lying Leg Curl (Machine)',
  'Seated Leg Curl (Machine)',
  'Standing Calf Raise (Machine)',
  'Lunge (Barbell)',
  'Lunge (Dumbbell)',
  'Hip Thrust (Barbell)',
  'Deadlift (Barbell)',
  'Romanian Deadlift (Barbell)',
  'Sumo Deadlift (Barbell)',
  'Bent Over Row (Barbell)',
  'One-Arm Row (Dumbbell)',
  'Seated Row (Cable)',
  'Pull-Up',
  'Chin-Up',
  'Lat Pulldown (Cable)',
  'Face Pull (Cable)',
  'Shrug (Barbell)',
  'Shrug (Dumbbell)',
  'Overhead Press (Barbell)',
  'Shoulder Press (Dumbbell)',
  'Shoulder Press (Machine)',
  'Shoulder Press (Plate Loaded)',
  'Lateral Raise (Dumbbell)',
  'Front Raise (Dumbbell)',
  'Bicep Curl (Barbell)',
  'Bicep Curl (Dumbbell)',
  'Hammer Curl (Dumbbell)',
  'Triceps Pushdown (Cable)',
  'Skullcrusher (EZ Bar)',
  'Skullcrusher (Barbell)',
  'Triceps Extension (Dumbbell)',
  'Plank',
  'Crunch',
  'Hanging Leg Raise',
  'Running',
  'Running (Treadmill)',
  'Rowing (Machine)',
  'Cycling (Indoor)',
]);

/** Other words for an exercise, so either one finds it. Matched against the start of its name. */
const alsoCalled: [name: string, words: string][] = [
  ['Overhead Press (', 'military shoulder'],
  ['Shoulder Press (', 'overhead military'],
  ['Seated Shoulder Press (', 'overhead military'],
  ['Standing Shoulder Press (', 'overhead military'],
  ['Triceps Extension (', 'overhead french press'],
  ['Skullcrusher (', 'lying triceps extension'],
  ['Pec Deck (', 'chest fly butterfly'],
  ['Reverse Fly (', 'rear delt'],
  ['Lateral Raise (', 'side'],
  ['Bicep Curl (', 'biceps standing'],
  ['Bulgarian Split Squat', 'rear foot elevated'],
  ['Glute Bridge', 'butt lift hip'],
  ['Back Extension', 'hyperextension'],
  ['Hip Abductor (', 'thigh outer'],
  ['Hip Adductor (', 'thigh inner'],
  ['Pull Through (', 'cable'],
  ['Cycling', 'bike bicycle bicycling'],
  ['Stair Climber (', 'stairmaster'],
  ['Jump Rope', 'skipping'],
  ['Side Plank', 'bridge'],
  ['Bicycle Crunch', 'air bike'],
];

function readQuery(query: string): string[] {
  return plain(query)
    .split(' ')
    .filter(Boolean)
    .flatMap((word) => (shorthand[stem(word)] ?? word).split(' '))
    .map(stem);
}

/** Higher is better, null is no match. Spaces don't matter, so "pullup" finds "Pull-Up". */
function match(name: string, words: string[]): number | null {
  const parts = plain(name).split(' ');
  const phrase = words.join('');
  const phraseAt = parts.findIndex((_, i) => parts.slice(i).join('').startsWith(phrase));
  const startsIn = (list: string[]) => (word: string) => list.some((part) => part.startsWith(word));
  if (phraseAt < 0 && !words.every(startsIn(parts))) {
    const extra = alsoCalled.filter(([start]) => name.startsWith(start)).flatMap(([, more]) => more.split(' '));
    return words.every(startsIn([...parts, ...extra])) ? 30 - name.length : null;
  }
  return (phraseAt === 0 ? 60 : 0) + (phraseAt >= 0 ? 40 : 0) - name.length;
}

type Searchable = { name: string; timesUsed: number };

/** Exercises you've used come first, then everyday lifts, then the closest and shortest names. */
export function searchExercises<T extends Searchable>(all: T[], query: string): T[] {
  const words = readQuery(query);
  const found: { item: T; score: number }[] = [];
  for (const item of all) {
    const score = match(item.name, words);
    if (score === null) continue;
    const known = item.timesUsed > 0 ? 200 + item.timesUsed : 0;
    found.push({ item, score: score + known + (everyday.has(item.name) ? 100 : 0) });
  }
  return found.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name)).map((f) => f.item);
}
