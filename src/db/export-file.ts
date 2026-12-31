import { utf8 } from '../lib/bytes.ts';
import { makeCsvFiles, makeWorkoutsFile } from '../lib/csv-files.ts';
import { type Day, toDay } from '../lib/dates.ts';
import { toBundle, toFhir, toPhr } from '../lib/fhir.ts';
import { makePdf } from '../lib/pdf.ts';
import { makeSummary } from '../lib/summary.ts';
import { type Lock, makeZip } from '../lib/zip.ts';
import { getLogged, personId } from './export.ts';
import { getSummary } from './summary.ts';
import type { Db } from './types.ts';

/** A summary to read, tables, workouts for another app, or FHIR as one JSON file or as a personal health record. */
export type FileKind = 'pdf' | 'csv' | 'workouts' | 'json' | 'phr';
export type FileOptions = {
  kind: FileKind;
  from: Day;
  to: Day;
  /** Goes in the file and nowhere else. Empty for none. */
  name: string;
  /** Empty for none. Another app can't open a locked file with workouts, so there it does nothing. */
  password: string;
};
export type ExportedFile = { name: string; type: string; data: Uint8Array };

/** Makes the file that someone asked for. */
export function makeFile(db: Db, { kind, from, to, name, password }: FileOptions, now: Date): ExportedFile {
  const day = toDay(now);
  const lock: Lock | undefined = password ? { password, random: (length) => randomBytes(db, length) } : undefined;
  if (kind === 'pdf') {
    const data = makePdf(makeSummary(getSummary(db, from, to, day), name), now, lock);
    return { name: `openfitness-${day}.pdf`, type: 'application/pdf', data };
  }

  const logged = getLogged(db, from, to, day);
  if (kind === 'csv') {
    const files = Object.entries(makeCsvFiles(logged)).map(([title, text]) => [title, utf8(text)]);
    return {
      name: `openfitness-${day}.zip`,
      type: 'application/zip',
      data: makeZip(Object.fromEntries(files), now, lock),
    };
  }
  if (kind === 'workouts') {
    return { name: `openfitness-workouts-${day}.csv`, type: 'text/csv', data: utf8(makeWorkoutsFile(logged)) };
  }

  const records = toFhir(logged, personId(db), name, day);
  const data = utf8(kind === 'json' ? toBundle(records) : toPhr(records, now));
  const title = `openfitness-${day}.${kind}`;
  // Phones add an ending of their own to a type they know, so a .phr goes by one that says nothing.
  if (!lock) return { name: title, type: kind === 'json' ? 'application/json' : 'application/octet-stream', data };
  const locked = makeZip({ [title]: data }, now, lock);
  return kind === 'json'
    ? { name: `openfitness-fhir-${day}.zip`, type: 'application/zip', data: locked }
    : { name: `openfitness-${day}.sphr`, type: 'application/octet-stream', data: locked };
}

/** SQLite's own generator (ChaCha20), which starts from the phone's. It saves a package with native code. */
const randomBytes = (db: Db, length: number): Uint8Array =>
  Uint8Array.from(db.getFirstSync<{ bytes: Uint8Array }>('SELECT randomblob(?) AS bytes', length)!.bytes);
