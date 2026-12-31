import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, createHash, createHmac, pbkdf2Sync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { crc32, inflateRawSync } from 'node:zlib';
import type * as fhir from 'fhir/r4';

import { countLogged } from '../src/db/export.ts';
import { type FileKind, makeFile } from '../src/db/export-file.ts';
import { pastWorkouts } from '../src/db/history.ts';
import { importWorkouts, planImport } from '../src/db/import.ts';
import { addMeasure, saveMeasurement } from '../src/db/measurements.ts';
import { setWeightUnit } from '../src/db/profile.ts';
import { getExercises } from '../src/db/sets.ts';
import { getSummary } from '../src/db/summary.ts';
import type { Db } from '../src/db/types.ts';
import { readCsv, writeCsv } from '../src/lib/csv.ts';
import { startOfLast } from '../src/lib/dates.ts';
import { fitText, textWidth, wrapText } from '../src/lib/pdf.ts';
import { readWorkouts } from '../src/lib/read-workouts.ts';
import { showSet } from '../src/lib/set-summary.ts';
import { unitsFor } from '../src/lib/units.ts';
import { freshPhone } from './helpers.ts';
import { last, month as madeUpMonth, now, on, start } from './made-up-month.ts';

const phones: { cleanUp: () => void }[] = [];
const kept = <T extends { cleanUp: () => void }>(made: T): T => {
  phones.push(made);
  return made;
};
const phone = () => kept(freshPhone());
const month = () => kept(madeUpMonth());
after(() => phones.forEach((p) => p.cleanUp()));

const make = (db: Db, kind: FileKind, password = '', name = 'Sam (Sample) Łuk') =>
  makeFile(db, { kind, from: start, to: last, name, password }, now);
const text = (data: Uint8Array) => Buffer.from(data).toString('utf8');

/** What's in a zip file, read by its index. With a password, it's unlocked with Node's own crypto. */
function unzip(zip: Uint8Array, password?: string): Record<string, string> {
  const file = Buffer.from(zip);
  const files: Record<string, string> = {};
  let at = file.readUInt32LE(file.length - 6);
  for (let i = 0; i < file.readUInt16LE(file.length - 12); i++) {
    assert.equal(file.readUInt32LE(at), 0x02014b50);
    const [method, crc, size, whole] = [
      file.readUInt16LE(at + 10),
      file.readUInt32LE(at + 16),
      file.readUInt32LE(at + 20),
      file.readUInt32LE(at + 24),
    ];
    const [name, extra, entry] = [file.readUInt16LE(at + 28), file.readUInt16LE(at + 30), file.readUInt32LE(at + 42)];
    const title = file.toString('utf8', at + 46, at + 46 + name);
    const from = entry + 30 + file.readUInt16LE(entry + 26) + file.readUInt16LE(entry + 28);
    let data = file.subarray(from, from + size);
    if (password === undefined) assert.equal(method, 8);
    else {
      assert.equal(method, 99);
      assert.equal(crc, 0, 'a checksum of what’s inside would give something away');
      const keys = pbkdf2Sync(password, data.subarray(0, 16), 1000, 66, 'sha1');
      assert.deepEqual(data.subarray(16, 18), keys.subarray(64), 'the password is right');
      const [locked, seal] = [data.subarray(18, -10), data.subarray(-10)];
      assert.deepEqual(createHmac('sha1', keys.subarray(32, 64)).update(locked).digest().subarray(0, 10), seal);
      const counters = Buffer.alloc(Math.ceil(locked.length / 16) * 16);
      for (let block = 0; block * 16 < counters.length; block++) counters.writeUInt32LE(block + 1, block * 16);
      const pad = createCipheriv('aes-256-ecb', keys.subarray(0, 32), null).setAutoPadding(false).update(counters);
      data = Buffer.from(locked.map((byte, j) => byte ^ pad[j]!));
    }
    const content = inflateRawSync(data);
    assert.equal(content.length, whole);
    if (password === undefined) assert.equal(crc32(content), crc);
    files[title] = content.toString('utf8');
    at += 46 + name + extra;
  }
  return files;
}

test('a period starts with the first thing that was logged', () => {
  assert.equal(startOfLast(28, '2026-03-31', '2025-01-01'), '2026-03-04');
  assert.equal(startOfLast(365, '2026-03-31', '2026-03-02'), '2026-03-02');
  assert.equal(startOfLast(Infinity, '2026-03-31', '2024-05-06'), '2024-05-06');
  assert.equal(startOfLast(Infinity, '2026-03-31', null), '2026-03-31');
});

test('the summary has averages of the days that count, and says how much is known', () => {
  const { db } = month();
  assert.deepEqual(countLogged(db, start, last), { weighIns: 30, foodDays: 30, workouts: 1 });
  const summary = getSummary(db, start, last, last);
  // Today isn't over, and one day had no lunch.
  assert.deepEqual([summary.daysLogged, summary.food.length], [29, 28]);
  const { kcal, protein, carbs, fat } = summary.eaten!;
  assert.deepEqual([kcal, protein, carbs, fat].map(Math.round), [3000, 220, 340, 85]);
  assert.ok(Math.abs(summary.targets!.kcal - 3000) < 40, 'training days and rest days even out');

  const [fiber] = summary.nutrients;
  assert.deepEqual([fiber!.name, fiber!.amount, Math.round(fiber!.known * 100)], ['Dietary fiber', 20, 67]);
  assert.deepEqual(
    summary.topFoods.map(({ name, times, kcal }) => [name, times, Math.round(kcal)]),
    [
      ['Chicken & rice <spicy>', 28, 2000],
      ['=Shake', 28, 1000],
    ],
  );
  assert.deepEqual([summary.training.workouts, Math.round(summary.training.minutes!)], [1, 60]);
  const bench = summary.training.lifts.find(({ name }) => name === 'Bench Press (Barbell)')!;
  assert.deepEqual([bench.sets, bench.best.weight, bench.best.reps], [2, 190, 5], 'warm-ups don’t count');
  assert.ok(summary.burn!.kcal > 2000 && summary.burn!.low < summary.burn!.kcal);

  // A period without anything in it is still a summary.
  const empty = getSummary(db, '2025-01-01', '2025-01-31', last);
  assert.deepEqual([empty.eaten, empty.burn, empty.training.workouts, empty.nutrients], [null, null, 0, []]);
});

/** Every object in a PDF, found by the index at its end, which has to be right to the byte. */
function readPdf(data: Uint8Array): { objects: string[]; trailer: string } {
  const file = Buffer.from(data).toString('latin1');
  const index = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(file)![1]);
  const [, count = '', rows = ''] = /^xref\n0 (\d+)\n0000000000 65535 f \n((?:\d{10} 00000 n \n)*)trailer/.exec(
    file.slice(index),
  )!;
  const places = rows.split('\n').filter(Boolean).map((row) => Number(row.slice(0, 10))); // prettier-ignore
  assert.equal(places.length + 1, Number(count));
  const objects = places.map((place, i) => {
    const [, number, body] = /^(\d+) 0 obj\n([\s\S]*?)\nendobj\n/.exec(file.slice(place))!;
    assert.equal(Number(number), i + 1);
    return body!;
  });
  return { objects, trailer: file.slice(file.indexOf('trailer', index)) };
}
const contentOf = (object: string) => /^<< \/Length (\d+) >>\nstream\n([\s\S]*)\nendstream$/.exec(object);
/** The words on a page, in the order they're drawn. */
const wordsOf = (page: string) =>
  [...page.matchAll(/Tm \(((?:\\.|[^\\)])*)\) Tj/g)].map(([, words]) => words!.replace(/\\(.)/g, '$1'));

test('the PDF is one that any reader can open', () => {
  const { db } = month();
  const { name, type, data } = make(db, 'pdf');
  assert.deepEqual([name, type], ['openfitness-2026-03-31.pdf', 'application/pdf']);
  const { objects, trailer } = readPdf(data);
  assert.match(objects[0]!, /^<< \/Type \/Catalog \/Pages 2 0 R \/Lang \(en\)/);
  assert.match(trailer, /\/Root 1 0 R/);
  const pages = objects.flatMap((object) => {
    const [, length, content] = contentOf(object) ?? [];
    if (content !== undefined) assert.equal(content.length, Number(length));
    return content ?? [];
  });
  assert.equal(pages.length, 2);
  const words = pages.flatMap(wordsOf);
  for (const wanted of [
    'Sam (Sample) ?uk, male, 28 years old, 6 ft 1 in', // the font has no letter for the start of that name
    'March 2 to March 31, 2026, 30 days',
    '3,000 kcal',
    'Chicken & rice <spicy>',
    '=Shake, \xc4nn\xe4\x92s',
    '190 lb \xd7 5',
    'Page 2 of 2',
  ]) {
    assert.ok(words.includes(wanted), `${wanted} should be in ${words.join(' | ')}`);
  }

  // In kilograms, it's on A4, and an empty period doesn't break it.
  setWeightUnit(db, 'kg');
  assert.match(Buffer.from(make(db, 'pdf').data).toString('latin1'), /MediaBox \[0 0 595 842\]/);
  const nothing = makeFile(db, { kind: 'pdf', from: '2020-01-01', to: '2020-01-31', name: '', password: '' }, now);
  assert.equal(readPdf(nothing.data).objects.filter(contentOf).length, 1);
});

test('text is measured, cut and wrapped by how wide its letters are', () => {
  assert.equal(textWidth('Wi', { size: 100 }), 116.6);
  assert.ok(textWidth('Wi', { bold: true }) > textWidth('Wi'));
  assert.equal(fitText('Chicken breast', 1000), 'Chicken breast');
  const cut = fitText('Chicken breast, baked', 60);
  assert.ok(cut.endsWith('…') && textWidth(cut) <= 60, cut);
  const lines = wrapText('one two three four five', 45);
  assert.ok(lines.length > 1 && lines.every((line) => textWidth(line) <= 45));
  assert.equal(lines.join(' '), 'one two three four five');
});

test('a password locks the PDF, and only that password opens it', () => {
  const { db } = month();
  const file = make(db, 'pdf', 'four random words');
  const { objects, trailer } = readPdf(file.data);
  assert.doesNotMatch(Buffer.from(file.data).toString('latin1'), /Sample|kcal|OpenFitness/);
  const entry = objects.at(-1)!;
  assert.match(trailer, new RegExp(`/Encrypt ${objects.length} 0 R /ID \\[<\\w{32}> <\\w{32}>\\]`));
  const hex = (name: string) => Buffer.from(new RegExp(`/${name} <(\\w+)>`).exec(entry)![1]!, 'hex');

  /** The standard's algorithm 2.B again, with Node's own crypto. */
  const hash = (password: string, salt: Buffer, user = Buffer.alloc(0)) => {
    const secret = Buffer.from(password);
    let key = createHash('sha256').update(secret).update(salt).update(user).digest();
    for (let round = 0, end = 0; round < 64 || end > round - 32; round++) {
      const block = Buffer.concat(Array.from({ length: 64 }, () => Buffer.concat([secret, key, user])));
      const cipher = createCipheriv('aes-128-cbc', key.subarray(0, 16), key.subarray(16, 32)).setAutoPadding(false);
      const locked = cipher.update(block);
      const rest = Number(BigInt(`0x${locked.subarray(0, 16).toString('hex')}`) % 3n);
      key = createHash(['sha256', 'sha384', 'sha512'][rest]!).update(locked).digest();
      end = locked.at(-1)!;
    }
    return key.subarray(0, 32);
  };
  const user = hex('U');
  assert.notDeepEqual(hash('another password', user.subarray(32, 40)), user.subarray(0, 32));
  assert.deepEqual(hash('four random words', user.subarray(32, 40)), user.subarray(0, 32));
  const owner = hex('O');
  assert.deepEqual(hash('four random words', owner.subarray(32, 40), user), owner.subarray(0, 32));

  const unlock = (key: Buffer, iv: Buffer, data: Buffer, pad = false) => {
    const decipher = createDecipheriv('aes-256-cbc', key, iv).setAutoPadding(pad);
    return Buffer.concat([decipher.update(data), decipher.final()]);
  };
  const key = unlock(hash('four random words', user.subarray(40)), Buffer.alloc(16), hex('UE'));
  const rights = createDecipheriv('aes-256-ecb', key, null).setAutoPadding(false).update(hex('Perms'));
  assert.deepEqual([rights.readInt32LE(0), rights.toString('latin1', 8, 12)], [-4, 'Tadb']);
  const page = Buffer.from(contentOf(objects[6]!)![2]!, 'latin1');
  const words = wordsOf(unlock(key, page.subarray(0, 16), page.subarray(16), true).toString('latin1'));
  assert.equal(words[0], 'Weight, food and training');
  assert.notDeepEqual(make(db, 'pdf', 'four random words').data, file.data, 'the key is another one every time');
});

test('tables have a row for each day, food and set', () => {
  const { db } = month();
  const { name, data } = make(db, 'csv');
  assert.equal(name, 'openfitness-2026-03-31.zip');
  const files = unzip(data);
  assert.deepEqual(Object.keys(files), ['days.csv', 'food.csv', 'workouts.csv', 'measurements.csv', 'about.txt']);
  assert.ok(files['days.csv']!.startsWith('\uFEFFDate,'), 'spreadsheets see that it’s UTF-8');

  const table = (file: string) => {
    const [heading = [], ...rows] = readCsv(files[file]!.replace('\uFEFF', ''));
    return rows.map((row) => Object.fromEntries(heading.map((title, i) => [title, row[i]])));
  };
  const days = table('days.csv');
  assert.equal(days.length, 30);
  assert.deepEqual(
    [days[0]!['Body weight (lb)'], days[0]!['Eaten (kcal)'], days[0]!['Counts for averages'], days[0]!['Workouts']],
    ['200', '3000', 'yes', '0'],
  );
  assert.deepEqual([days[10]!['Eaten (kcal)'], days[10]!['Counts for averages']], ['1000', 'no']);
  assert.equal(days[29]!['Counts for averages'], 'no', 'today isn’t over');
  assert.equal(days[5]!['Note'], 'Slept badly,\n"very"');
  assert.deepEqual([days[8]!['Workouts'], days[8]!['Minutes'], days[8]!['Working sets']], ['1', '60', '7']);

  const food = table('food.csv');
  assert.equal(food.length, 59);
  assert.deepEqual([food[0]!['Food'], food[0]!['Dietary fiber (g)']], ['Chicken & rice <spicy>', '20']);
  assert.equal(food[1]!['Food'], "'=Shake", 'a spreadsheet would run that as a formula');
  assert.equal(food[1]!['Dietary fiber (g)'], '', 'unknown isn’t zero');
  assert.equal(writeCsv([['a;b', -5, null, 1 / 3]], ';'), '"a;b";-5;;0.3333333\r\n');
});

test('measurements are in every kind of file', () => {
  const { db } = month();
  const take = (kind: string, day: number, value: number, unit: string, second: number | null = null) =>
    saveMeasurement(db, on(day), { kind, value, second, unit });
  take('waist', 1, 35, 'in');
  take('waist', 15, 88, 'cm');
  take('body_fat', 3, 18.4, '%');
  take('neck', 3, 15.5, 'in');
  take('heart_rate', 4, 58, 'bpm');
  for (const [i, upper] of [124, 118, 121].entries()) take('blood_pressure', 5 + i, upper, 'mmHg', 80);
  take(addMeasure(db, 'Sleep', 'hours'), 9, 7.5, 'hours');

  const rows = readCsv(unzip(make(db, 'csv').data)['measurements.csv']!.replace('\uFEFF', ''));
  assert.equal(rows.length, 1 + 9);
  assert.deepEqual([rows[1]![0], ...rows[1]!.slice(2)], [on(1), 'Waist', '35', '', 'in']);
  assert.deepEqual(rows.at(-3)!.slice(2), ['Blood pressure', '121', '80', 'mmHg']);
  assert.deepEqual(rows.at(-2)!.slice(2), ['Sleep', '7.5', '', 'hours']);

  const summary = wordsOf(text(make(db, 'pdf').data)).join('\n');
  assert.match(summary, /Measurements/);
  assert.match(summary, /121\/80 mmHg/, 'the average of 124, 118 and 121');
  assert.match(summary, /Sleep/);

  const { entry } = JSON.parse(text(make(db, 'json').data)) as { entry: { resource: Record<string, unknown> }[] };
  const found = entry.map(({ resource }) => JSON.stringify(resource));
  const has = (...parts: string[]) => found.some((resource) => parts.every((part) => resource.includes(part)));
  assert.ok(has('"8280-0"', '"value":35', '"[in_i]"'));
  assert.ok(has('"41982-0"', '"value":18.4', '"%"'));
  assert.ok(has('"code":"neck"', 'Neck circumference'));
  assert.ok(has('"code":{"text":"Sleep"}', '"valueQuantity":{"value":7.5,"unit":"hours"}'));
  assert.ok(has('"8867-4"', '"40443-4"', '"/min"', 'StructureDefinition/heartrate'));
  assert.ok(has('"85354-9"', '"8480-6"', '"value":124', '"8462-4"', '"mm[Hg]"', 'StructureDefinition/bp'));
});

test('other apps get their own layouts, and what goes out comes back in', () => {
  const { db } = month();
  const outline = (from: Db) =>
    getExercises(from, 'workout', pastWorkouts(from)[0]!.id).map(
      ({ name, tracking, sets }) =>
        `${name}: ${sets.map((set) => `${showSet(tracking, set, unitsFor('lb'))} ${set.type}`).join(', ')}`,
    );
  const before = outline(db);
  const { name, data } = make(db, 'workouts', 'ignored, or the other app couldn’t read it');
  assert.equal(name, 'openfitness-workouts-2026-03-31.csv');
  assert.deepEqual(text(data).split('\r\n').slice(0, 4), [
    'Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration',
    '2026-03-10 18:30:00;"Push, ""heavy""";Bench Press (Barbell);W;20.41166;kg;10;;;;0;;Good one;60m',
    '2026-03-10 18:30:00;"Push, ""heavy""";Bench Press (Barbell);1;86.18255;kg;5;8.5;;;0;;Good one;60m',
    '2026-03-10 18:30:00;"Push, ""heavy""";Bench Press (Barbell);D;61.23497;kg;8;;;;0;;Good one;60m',
  ]);
  assert.match(text(data), /;Chest Dip \(Weighted\);1;/, 'Hevy has another one for dips with a weight');
  assert.match(text(data), /;Pull Up \(Assisted\);1;18\.14369;kg;6;/, 'it counts help up, not down');

  for (const layout of [text(data), unzip(make(db, 'csv').data)['workouts.csv']!]) {
    const other = phone().db;
    setWeightUnit(other, 'lb');
    const { workouts } = readWorkouts(layout, 'kg');
    assert.deepEqual([workouts[0]!.name, workouts[0]!.seconds], ['Push, "heavy"', 3600]);
    const added = planImport(other, workouts).matches.filter(({ exerciseId }) => exerciseId === null);
    assert.deepEqual(
      added.map(({ from }) => from),
      ['Garage Press'],
      'only what someone made up is new',
    );
    importWorkouts(other, workouts, []);
    // Strong writes how much a machine helps as a plain number, so there it can't be told from a weight.
    const expected = layout.startsWith('Date') ? before.map((line) => line.replace('-40', '+40')) : before;
    assert.deepEqual(outline(other), expected);
    assert.equal(planImport(db, workouts).fresh, 0, 'on the phone it came from, it’s there already');
    importWorkouts(db, workouts, []);
    assert.deepEqual(outline(db), before);
    assert.equal(pastWorkouts(db).length, 1);
  }
});

type Coded = { coding?: fhir.Coding[]; text?: string };
const codeOf = (concept: Coded) => concept.coding?.[0]?.code;

test('health records say what was logged, in codes that others know', () => {
  const { db, workout } = month();
  const file = make(db, 'json');
  assert.deepEqual([file.name, file.type], ['openfitness-2026-03-31.json', 'application/json']);
  const bundle = JSON.parse(text(file.data)) as fhir.Bundle;
  assert.deepEqual([bundle.resourceType, bundle.type], ['Bundle', 'collection']);
  const records = bundle.entry!.map(({ fullUrl, resource }) => {
    assert.equal(fullUrl, `https://github.com/JAEKts/OpenFitness/fhir/${resource!.resourceType}/${resource!.id}`);
    return resource!;
  });

  // Every id is one that the standard allows, there's one of each, and nothing points to something that isn't there.
  const ids = records.map(({ resourceType, id }) => `${resourceType}/${id}`);
  assert.equal(new Set(ids).size, ids.length);
  for (const { id } of records) assert.match(id!, /^[A-Za-z0-9.-]{1,64}$/);
  const references = [...text(file.data).matchAll(/"reference":"([^"]+)"/g)].map(([, reference]) => reference!);
  assert.ok(references.length > records.length && references.every((reference) => ids.includes(reference)));
  assert.doesNotMatch(text(file.data), /null|undefined|NaN/);

  const [person] = records as [fhir.Patient];
  assert.deepEqual([person.name![0]!.text, person.gender], ['Sam (Sample) Łuk', 'male']);
  assert.equal(person.birthDate, undefined, 'the app only knows an age');
  const all = records.filter((record): record is fhir.Observation => record.resourceType === 'Observation');
  const find = (code: string) => all.filter((observation) => codeOf(observation.code) === code);
  assert.deepEqual(find('30525-0')[0]!.valueQuantity!.value, 28);
  assert.deepEqual(find('8302-2')[0]!.valueQuantity!.value, 185);
  assert.equal(find('29463-7').length, 30);
  const { value, code } = find('29463-7')[0]!.valueQuantity!;
  assert.deepEqual([value, code], [200, '[lb_av]']);

  // A day of food is one record. Where a label left something out, the amount is a minimum.
  const days = find('75284-0');
  assert.equal(days.length, 30);
  const [first] = days;
  assert.match(first!.text!.div, /<li>lunch: Chicken &amp; rice &lt;spicy&gt;, 1,000 g<\/li>/i);
  const amounts = first!.component!.map(({ code, valueQuantity: amount }) => [
    codeOf(code),
    `${amount!.comparator ?? ''}${amount!.value} ${amount!.code}`,
  ]);
  assert.deepEqual(amounts, [
    ['75298-0', '3000 kcal/(24.h)'],
    ['75299-8', '220 g/(24.h)'],
    ['75296-4', '340 g/(24.h)'],
    ['75297-2', '85 g/(24.h)'],
    ['81133-1', '>=20 g/(24.h)'],
  ]);

  // A workout is a group, and everything in it is a record of its own.
  const [group] = find('PAPanel');
  assert.deepEqual([group!.id, group!.code.text, group!.note![0]!.text], [workout, 'Push, "heavy"', 'Good\none']);
  const members = group!.hasMember!.map(({ reference }) => all.find(({ id }) => `Observation/${id}` === reference)!);
  assert.deepEqual([...new Set(members.map((member) => codeOf(member.code)))], ['73985-4', '55411-3', '8454344']);
  const sets = members.filter((member) => codeOf(member.code) === '8454344');
  assert.equal(sets.length, 8);
  const said = (set: fhir.Observation) =>
    Object.fromEntries(
      set.component!.map((part) => [
        part.code.text ?? codeOf(part.code),
        part.valueQuantity ? `${part.valueQuantity.value} ${part.valueQuantity.code}` : (part.valueInteger ?? part.valueCodeableConcept!.text), // prettier-ignore
      ]),
    );
  assert.deepEqual(said(sets[0]!), {
    'Which set': 1,
    Repetitions: 10,
    Weight: '45 [lb_av]',
    'Kind of set': 'Warm-up',
  });
  assert.deepEqual(said(sets[1]!), { 'Which set': 2, Repetitions: 5, Weight: '190 [lb_av]', '82289-0': '8.5 {score}' });
  assert.deepEqual(said(sets[4]!), { 'Which set': 1, Repetitions: 6, Weight: '-40 [lb_av]', Superset: 2 });
  assert.deepEqual(said(sets[7]!), { 'Which set': 1, '55411-3': '1500 s', Distance: '5000 m' });

  const goals = records.filter((record): record is fhir.Goal => record.resourceType === 'Goal');
  assert.deepEqual(goals.map(({ description }) => description.text).sort(), ['Gain weight', 'What to eat in a day']);
});

test('a personal health record has a line for each record, the person and a cover first', () => {
  const { db } = month();
  const { name, type, data } = make(db, 'phr');
  assert.deepEqual([name, type], ['openfitness-2026-03-31.phr', 'application/octet-stream']);
  const lines = text(data).trimEnd().split('\n').map((line) => JSON.parse(line) as fhir.FhirResource); // prettier-ignore
  assert.deepEqual(
    lines.slice(0, 2).map(({ resourceType }) => resourceType),
    ['Patient', 'Composition'],
  );
  const { subject, author } = lines[1] as fhir.Composition;
  assert.deepEqual([subject!.reference, author[0]!.reference], [`Patient/${lines[0]!.id}`, `Patient/${lines[0]!.id}`]);
  const { entry } = JSON.parse(text(make(db, 'json').data)) as fhir.Bundle;
  assert.deepEqual(lines.toSpliced(1, 1), entry!.map(({ resource }) => resource)); // prettier-ignore

  // Two files from the same phone are about the same person, also when they cover other days.
  const earlier = makeFile(db, { kind: 'phr', from: on(3), to: on(5), name: '', password: '' }, now);
  assert.equal(JSON.parse(text(earlier.data).split('\n')[0]!).id, lines[0]!.id);
});

test('a password locks the other files too', () => {
  const { db } = month();
  const password = 'long "enough"';
  for (const [kind, name, inside] of [
    ['csv', 'openfitness-2026-03-31.zip', ['days.csv', 'food.csv', 'workouts.csv', 'measurements.csv', 'about.txt']],
    ['json', 'openfitness-fhir-2026-03-31.zip', ['openfitness-2026-03-31.json']],
    ['phr', 'openfitness-2026-03-31.sphr', ['openfitness-2026-03-31.phr']],
  ] as const) {
    const file = make(db, kind, password);
    assert.equal(file.name, name);
    assert.doesNotMatch(Buffer.from(file.data).toString('latin1'), /Chicken|Bench|Patient/);
    const files = unzip(file.data, password);
    assert.deepEqual(Object.keys(files), inside);
    assert.throws(() => unzip(file.data, 'not it'), /password is right/);
    const open = make(db, kind).data;
    if (kind === 'csv') assert.deepEqual(files, unzip(open));
    // The date a cover was made is the only thing in it that can differ, and here that's the same too.
    else assert.equal(files[inside[0]!], text(open));
  }
});

test('the docs have every column and every code', () => {
  const doc = (name: string) => readFileSync(join(import.meta.dirname, '../docs', name), 'utf8');
  const { db } = month();
  const formats = doc('formats.md');
  const files = unzip(make(db, 'csv').data);
  const headings = (file: string) => readCsv(file.split('\r\n')[0]!.replace('\uFEFF', ''))[0]!;
  for (const heading of headings(files['days.csv']!)) {
    const [name] = heading.split(' (');
    assert.match(formats, new RegExp(`^\\| (?:[^|]*, )?${name}(?:,[^|]*)? \\|`, 'm'), name);
  }
  const columns = [...headings(files['workouts.csv']!), ...headings(text(make(db, 'workouts').data))];
  for (const column of columns) assert.ok(formats.includes(`\`${column}\``), column);

  // The files name docs/fhir.md as the place where the app's own codes are explained.
  const records = doc('fhir.md');
  const source = readFileSync(join(import.meta.dirname, '../src/lib/fhir.ts'), 'utf8');
  const listed = new Set([...source.matchAll(/^ {2}(\d+): \['([\d-]+)'/gm)].map(([, nutrient]) => Number(nutrient)));
  assert.equal(listed.size, 35);
  for (const { id, name, unit } of db.getAllSync<{ id: number; name: string; unit: string }>(
    'SELECT * FROM nutrient',
  )) {
    const code = listed.has(id) ? 'LOINC [\\d-]+' : `\`nutrient-${id}\``;
    const start = `| ${name} | ${unit === 'ug' ? 'mcg' : unit} |`.replace(/[|()+]/g, '\\$&');
    assert.match(records, new RegExp(`^${start} ${code} \\|$`, 'm'), name);
  }
  const codes = [...source.matchAll(/(?:'|\b)(\d{5,7}-\d)'|own\('([a-z-]+)'|device\('(\d+)'/g)].map(
    (m) => m[1] ?? m[2] ?? m[3],
  );
  assert.ok(codes.length > 50);
  for (const code of codes) assert.ok(records.includes(code!), code);
});
