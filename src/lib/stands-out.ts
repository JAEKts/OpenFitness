/** What the timeline's one line goes by. Null for anything there's too little of. */
export type Facts = {
  /** How body weight moved in the last four weeks, and the goal, in percent of body weight a week. */
  pace: number | null;
  goal: number | null;
  /** Of the latest full days of food, how many were under the protein target. */
  lowProtein: { days: number; of: number } | null;
  /** How much the strength line moved in the last four weeks, in percent. */
  strength: number | null;
};

/** Closer to the goal's pace than this, four weeks of weigh-ins can't tell the difference. */
const margin = 0.2;

/**
 * One line on what stands out. It says what the numbers did and leaves the reason to you, because
 * numbers that move together don't show what caused what.
 */
export function standsOut({ pace, goal, lowProtein, strength }: Facts): string | null {
  const offPace = pace !== null && goal !== null && Math.abs(pace - goal) > margin;
  if (offPace) {
    const moving = pace > 0.05 ? 'rising' : pace < -0.05 ? 'falling' : 'holding steady';
    if (goal === 0) return `Your weight is ${moving}, and your goal is to keep it the same.`;
    const right = goal > 0 ? 'rising' : 'falling';
    if (moving !== right) return `Your weight is ${moving}, and your goal is to ${goal > 0 ? 'gain' : 'lose'}.`;
    return `Your weight is ${moving} ${Math.abs(pace) > Math.abs(goal) ? 'faster' : 'more slowly'} than your goal.`;
  }
  if (lowProtein && lowProtein.of >= 4 && lowProtein.days > lowProtein.of / 2) {
    return `You were under your protein target on ${lowProtein.days} of your last ${lowProtein.of} full days.`;
  }
  if (strength !== null && Math.abs(strength) >= 1) {
    return `Your key lifts are ${strength > 0 ? 'up' : 'down'} ${Math.round(Math.abs(strength))}% in four weeks.`;
  }
  if (pace !== null && goal !== null) return 'Your weight is moving at your goal’s pace.';
  return null;
}
