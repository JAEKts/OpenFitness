import type { Total } from '../db/diary.ts';
import { showNumber } from './numbers.ts';

/** A number, what comes behind it, and how a screen reader says it. */
export type Words = { number: string; word: 'left' | 'over' | ''; spoken: string };

/**
 * What's left of a target, or how far over it you are. When a food doesn't say how much it has, there's less left than
 * the number, or more over.
 */
export function leftOf(target: number, { amount, atLeast }: Total): Words {
  const left = Math.round(target) - Math.round(amount);
  const number = showNumber(Math.abs(left));
  const word = left < 0 ? 'over' : 'left';
  if (!atLeast || left === 0) return { number, word, spoken: number };
  return left < 0
    ? { number: `${number}+`, word, spoken: `at least ${number}` }
    : { number: `<${number}`, word, spoken: `less than ${number}` };
}

/** The same where there's no target, so it's what you ate. */
export function eaten({ amount, atLeast }: Total, decimals = 0): Words {
  if (!atLeast) return { number: showNumber(amount, decimals), word: '', spoken: showNumber(amount, decimals) };
  const number = showNumber(Math.floor(amount));
  return { number: `${number}+`, word: '', spoken: `at least ${number}` };
}
