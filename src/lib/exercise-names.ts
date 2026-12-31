import { plain, singular } from './text.ts';

/** Other apps' names for exercises on our list, so what comes over keeps its history and its muscles. */

/** Names match without spaces, punctuation or plurals: "Pull Up" is "Pull-Up", "Biceps" is "Bicep". */
export const nameKey = (name: string) => plain(name).split(' ').map(singular).join('');

/**
 * The same words in any order: "Lat Pulldown - Close Grip (Cable)" is "Close-Grip Lat Pulldown (Cable)", and
 * "Single Leg Press (Machine)" is "One-Leg Press (Machine)".
 */
export function wordsKey(name: string): string {
  const words = plain(name)
    .replace(/\bpush ?ups?\b/g, 'push up')
    .replace(/\bups\b/g, 'up')
    .replace(/\bsingle\b/g, 'one')
    .replace(/\breverse grip\b/g, 'underhand')
    .replace(/\b(smith) machine\b|\b(?:on|the|with|a|of)\b/g, '$1');
  return [...new Set(words.split(' ').filter(Boolean).map(singular))].sort().join(' ');
}

/** Theirs first, then ours. Only true matches: anything else becomes your own exercise. */
const strongNames: Record<string, string> = {
  'Bent Over One Arm Row (Dumbbell)': 'One-Arm Row (Dumbbell)',
  'Bent Over Row - Underhand (Barbell)': 'Underhand Bent Over Row (Barbell)',
  'Crunch (Stability Ball)': 'Crunch (Exercise Ball)',
  'Hack Squat': 'Hack Squat (Machine)',
  'Incline Bench Press (Cable)': 'Incline Chest Press (Cable)',
  'Inverted Row (Bodyweight)': 'Inverted Row',
  'Knee Raise (Captain’s Chair)': 'Knee Raise on Parallel Bars',
  'Lat Pulldown (Single Arm)': 'One-Arm Lat Pulldown (Cable)',
  'Overhead Press (Cable)': 'Shoulder Press (Cable)',
  'Single Leg Bridge': 'One-Leg Glute Bridge',
  'Triceps Pushdown (Cable - Straight Bar)': 'Triceps Pushdown (Cable)',
};
/** The same for Hevy. Where it has two for one of ours, the first is what goes in a file for Hevy. */
const hevyNames: Record<string, string> = {
  'Around The World': 'Around the World (Dumbbell)',
  'Back Extension (Hyperextension)': 'Back Extension',
  'Back Extension (Weighted Hyperextension)': 'Back Extension',
  'Ball Slams': 'Overhead Slam (Medicine Ball)',
  'Band Pullaparts': 'Pull Apart (Band)',
  'Bench Press (Cable)': 'Chest Press (Cable)',
  'Bench Press - Close Grip (Barbell)': 'Close-Grip Bench Press (Barbell)',
  'Bench Press - Wide Grip (Barbell)': 'Wide-Grip Bench Press (Barbell)',
  'Chest Fly (Machine)': 'Pec Deck (Machine)',
  'Butterfly (Pec Deck)': 'Pec Deck (Machine)',
  'Cable Core Pallof Press': 'Pallof Press (Cable)',
  'Cable Fly Crossovers': 'Cable Crossover',
  'Cable Pull Through': 'Pull Through (Cable)',
  'Calf Extension (Machine)': 'Calf Press (Machine)',
  'Concentration Curl': 'Concentration Curl (Dumbbell)',
  'Cross Body Hammer Curl': 'Cross Body Hammer Curl (Dumbbell)',
  'Crunch (Weighted)': 'Weighted Crunch',
  'Deadlift (Trap bar)': 'Trap Bar Deadlift',
  'Decline Bench Press (Machine)': 'Decline Chest Press (Plate Loaded)',
  'Dumbbell Row': 'One-Arm Row (Dumbbell)',
  'Dumbbell Step Up': 'Step-Up (Dumbbell)',
  'Elliptical Trainer': 'Elliptical (Machine)',
  'EZ Bar Biceps Curl': 'Bicep Curl (EZ Bar)',
  'Face Pull': 'Face Pull (Cable)',
  'Farmers Walk': 'Farmer’s Walk',
  'Glute Kickback on Floor': 'Glute Kickback',
  'Goblet Squat': 'Goblet Squat (Dumbbell)',
  'Heel Taps': 'Alternate Heel Touchers',
  'Hip Abduction (Machine)': 'Hip Abductor (Machine)',
  'Hip Adduction (Machine)': 'Hip Adductor (Machine)',
  'Hip Thrust': 'Hip Thrust (Bodyweight)',
  'Incline Push Ups': 'Incline Push-Up',
  'Iso-Lateral Chest Press (Machine)': 'Chest Press (Plate Loaded)',
  'Iso-Lateral High Row (Machine)': 'High Row (Plate Loaded)',
  'Iso-Lateral Low Row': 'Low Row (Plate Loaded)',
  'Iso-Lateral Row (Machine)': 'Row (Plate Loaded)',
  'Jumping Lunge': 'Split Jump',
  'Kettlebell Clean': 'One-Arm Clean (Kettlebell)',
  'Kettlebell Curl': 'Bicep Curl (Kettlebell)',
  'Kettlebell Goblet Squat': 'Goblet Squat (Kettlebell)',
  'Kettlebell Halo': 'Halo (Kettlebell)',
  'Kettlebell High Pull': 'High Pull (Kettlebell)',
  'Kettlebell Shoulder Press': 'Shoulder Press (Kettlebell)',
  'Kettlebell Snatch': 'One-Arm Snatch (Kettlebell)',
  'Kettlebell Swing': 'Swing (Kettlebell)',
  'Kettlebell Turkish Get Up': 'Turkish Get-Up, Lunge Style (Kettlebell)',
  'Knee Raise Parallel Bars': 'Knee Raise on Parallel Bars',
  'Kneeling Push Up': 'Push-Up (Knees)',
  'Landmine 180': 'Landmine 180’s (Barbell)',
  'Lat Pulldown - Close Grip (Cable)': 'Close-Grip Lat Pulldown (Cable)',
  'Leg Press (Machine)': 'Leg Press',
  'Leg Raise Parallel Bars': 'Leg Raise on Parallel Bars',
  'Low Cable Fly Crossovers': 'Low Cable Crossover',
  'Low Row (Suspension)': 'Suspended Row',
  Lunge: 'Lunge (Bodyweight)',
  'One Arm Push Up': 'Single-Arm Push-Up',
  'Overhead Press (Dumbbell)': 'Standing Shoulder Press (Dumbbell)',
  'Overhead Press (Smith Machine)': 'Shoulder Press (Smith Machine)',
  'Pike Pushup': 'Pike Push-Up',
  'Plate Front Raise': 'Front Raise (Plate)',
  'Plate Squeeze (Svend Press)': 'Svend Press',
  'Power Clean': 'Power Clean (Barbell)',
  'Pull Up (Band)': 'Pull-Up (Band Assisted)',
  'Pull Up (Weighted)': 'Weighted Pull-Up',
  'Push Press': 'Push Press (Barbell)',
  'Push Up - Close Grip': 'Close-Grip Push-Up',
  'Rear Delt Reverse Fly (Cable)': 'Reverse Fly (Cable)',
  'Rear Delt Reverse Fly (Dumbbell)': 'Reverse Fly (Dumbbell)',
  'Rear Delt Reverse Fly (Machine)': 'Reverse Fly (Machine)',
  'Reverse Grip Lat Pulldown (Cable)': 'Underhand Lat Pulldown (Cable)',
  'Reverse Grip Triceps Pushdown': 'Underhand Triceps Pushdown (Cable)',
  'Ring Dips': 'Ring Dip',
  'Rope Straight Arm Pulldown': 'Rope Straight-Arm Pulldown (Cable)',
  'Rowing Machine': 'Rowing (Machine)',
  'Russian Twist (Bodyweight)': 'Russian Twist',
  'Scapular Pull Ups': 'Scapular Pull-Up',
  'Seated Cable Row - V Grip (Cable)': 'Seated Row (Cable)',
  'Seated Calf Raise': 'Seated Calf Raise (Machine)',
  'Seated Dip Machine': 'Dip (Machine)',
  'Seated Incline Curl (Dumbbell)': 'Incline Curl (Dumbbell)',
  'Seated Incline Hammer Curl (Dumbbell)': 'Incline Hammer Curl (Dumbbell)',
  'Seated Overhead Press (Dumbbell)': 'Seated Shoulder Press (Dumbbell)',
  'Seated Palms Up Wrist Curl': 'Seated Palms-Up Wrist Curl (Dumbbell)',
  'Seated Shoulder Press (Machine)': 'Shoulder Press (Machine)',
  'Seated Triceps Press': 'Seated Triceps Press (Dumbbell)',
  'Seated Wrist Curl (Barbell)': 'Seated Palm-Up Wrist Curl (Barbell)',
  'Seated Wrist Extension (Barbell)': 'Seated Palms-Down Wrist Curl (Barbell)',
  'Shoulder Press (Machine Plates)': 'Shoulder Press (Plate Loaded)',
  'Single Arm Cable Crossover': 'Single-Arm Crossover (Cable)',
  'Single Arm Curl (Cable)': 'Standing One-Arm Curl (Cable)',
  'Single Arm Lat Pulldown': 'One-Arm Lat Pulldown (Cable)',
  'Single Arm Tricep Extension (Dumbbell)': 'One-Arm Triceps Extension (Dumbbell)',
  'Single Leg Glute Bridge': 'One-Leg Glute Bridge',
  'Single Leg Press (Machine)': 'One-Leg Press (Machine)',
  'Sissy Squat (Weighted)': 'Weighted Sissy Squat (Barbell)',
  'Standing Calf Raise': 'Standing Calf Raise (Bodyweight)',
  'Standing Calf Raise (Smith)': 'Standing Calf Raise (Smith Machine)',
  'Standing Leg Curls': 'Standing Leg Curl (Machine)',
  'Standing Military Press (Barbell)': 'Overhead Press (Barbell)',
  'Step Up': 'Step-Up (Bodyweight)',
  'Sternum Pull up (Gironda)': 'Gironda Sternum Chins',
  'Straight Arm Lat Pulldown (Cable)': 'Straight-Arm Pulldown (Cable)',
  'Straight Leg Deadlift': 'Stiff-Leg Deadlift (Barbell)',
  'Sumo Squat (Dumbbell)': 'Plie Squat (Dumbbell)',
  'T Bar Row': 'T-Bar Row',
  'Triceps Pushdown': 'Triceps Pushdown (Cable)',
  'Triceps Pressdown': 'Triceps Pushdown (Cable)',
  'Triceps Rope Pushdown': 'Triceps Rope Pushdown (Cable)',
  'Walking Lunge': 'Walking Lunge (Bodyweight)',
};
/** Hevy says what a lift is done with, except for these, which are with a barbell. */
const withBarbell =
  'Clean, Clean and Jerk, Clean and Press, Clean Pull, Drag Curl, Front Squat, Full Squat, Hang Clean, Hang Snatch, ' +
  'Jump Shrug, Overhead Squat, Power Snatch, Rack Pull, Snatch, Split Jerk, Sumo Deadlift, Zercher Squat';
for (const name of withBarbell.split(', ')) hevyNames[name] = `${name} (Barbell)`;

const theirNames = new Map<string, string>();
for (const [theirs, ours] of Object.entries(hevyNames)) {
  if (!theirNames.has(nameKey(ours))) theirNames.set(nameKey(ours), theirs);
}
/** Hevy has two of these, with a weight and without. Here, the weight is up to you. */
const maybeWeighted = ['Chest Dip', 'Chin Up', 'Decline Crunch', 'Push Up', 'Russian Twist', 'Sit Up', 'Triceps Dip'];
for (const name of maybeWeighted) hevyNames[`${name} (Weighted)`] = name;

/** What Hevy calls one of our exercises. It takes any other name for an exercise that you made yourself. */
export function hevyName(name: string, hasWeight: boolean): string {
  const bare = name.replace(/-Up\b/g, ' Up');
  return hasWeight && maybeWeighted.includes(bare) ? `${bare} (Weighted)` : (theirNames.get(nameKey(name)) ?? bare);
}

const ourKeys = new Map(
  [...Object.entries(strongNames), ...Object.entries(hevyNames)].map(([theirs, ours]) => [
    nameKey(theirs),
    nameKey(ours),
  ]),
);
export const otherNameKey = (name: string) => ourKeys.get(nameKey(name));
