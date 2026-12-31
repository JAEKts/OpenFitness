/**
 * Prints what the screen reader said, from the log of scripts/one-day-aloud.sh: a line for each thing it stopped at.
 * What it said by itself, such as that a set is ticked, has the reason in front. Fails when a button has no name.
 */
import { readFileSync } from 'node:fs';

const lines: string[] = [];
let byItself = '';

/** `why` is Android's name for what happened, such as TYPE_WINDOW_CONTENT_CHANGED. */
function add(why: string, id: string, words: string) {
  const line = `   (${why
    .replace(/^(EVENT_)?TYPE_/, '')
    .toLowerCase()
    .replaceAll('_', ' ')}) `;
  if (id === byItself) lines[lines.length - 1] += `. ${words}`;
  else lines.push(line + words);
  byItself = id;
}

for (const line of readFileSync(process.argv[2]!, 'utf8').split('\n')) {
  const step = /^\w\/aloud *\( *\d+\): (.*)/.exec(line)?.[1]?.trim();
  if (step !== undefined) {
    lines.push(step.startsWith('PAGE ') ? `\n${step.slice(5)}` : `   > ${step}`);
    byItself = '';
    continue;
  }
  const stop = /VIEW_ACCESSIBILITY_FOCUSED.*?ttsOutput= *(.*?) +queueMode/.exec(line)?.[1];
  if (stop !== undefined) {
    lines.push(`   ${stop || '(nothing)'}`);
    byItself = '';
    continue;
  }
  const said = /Speaking fragment text="(.*?)", utteranceId=(\S+?),.* subtype:(\S+)/.exec(line);
  if (said && said[3] !== 'TYPE_VIEW_ACCESSIBILITY_FOCUSED') add(said[3]!, said[2]!, said[1]!);
}

console.log(lines.join('\n'));
const nameless = lines.filter((line) => /unlabell?ed|\(nothing\)/i.test(line)).length;
if (nameless > 0) {
  console.log(`\n${nameless} without a name`);
  process.exitCode = 1;
}
