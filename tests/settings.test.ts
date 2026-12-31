import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { changeSettings, getSettings } from '../src/db/settings.ts';
import { themeFor } from '../src/lib/palette.ts';
import { choices, defaults, folderName, isCopyDue, platesOf, readSettings } from '../src/lib/settings.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

test('only what someone changed is saved', () => {
  const { db } = phone();
  assert.deepEqual(getSettings(db), defaults);
  assert.equal(db.getAllSync('SELECT * FROM setting').length, 0);

  changeSettings(db, { theme: 'black', lockAfter: 10 });
  changeSettings(db, { theme: 'dark', copyFolder: 'content://somewhere/Documents' });
  assert.deepEqual(getSettings(db), {
    ...defaults,
    theme: 'dark',
    lockAfter: 10,
    copyFolder: 'content://somewhere/Documents',
  });
  changeSettings(db, { lockAfter: null });
  assert.equal(getSettings(db).lockAfter, null);
});

test('what a newer version saved doesn’t break this one', () => {
  const rows = [
    { name: 'theme', value: '"sepia"' },
    { name: 'highContrast', value: 'true' },
    { name: 'copyFolder', value: '5' },
    { name: 'constructor', value: '1' },
    { name: 'fromTheFuture', value: '{"a":1}' },
  ];
  assert.deepEqual(readSettings(rows), { ...defaults, highContrast: true });
  for (const [name, [first]] of Object.entries(choices)) assert.equal(defaults[name as keyof typeof choices], first);
});

test('a copy is saved when it’s time for one, and there’s a place for it', () => {
  const daily = { ...defaults, copies: 'day' as const, copyFolder: 'content://somewhere' };
  assert.equal(isCopyDue(defaults, '2026-12-31'), false, 'off');
  assert.equal(isCopyDue({ ...daily, copyFolder: null }, '2026-12-31'), false);
  assert.equal(isCopyDue(daily, '2026-12-31'), true, 'the first one');
  assert.equal(isCopyDue({ ...daily, lastCopy: '2026-12-31' }, '2026-12-31'), false);
  assert.equal(isCopyDue({ ...daily, lastCopy: '2026-12-31' }, '2027-01-01'), true);
  const weekly = { ...daily, copies: 'week' as const, lastCopy: '2026-12-31' };
  assert.deepEqual([isCopyDue(weekly, '2027-01-06'), isCopyDue(weekly, '2027-01-07')], [false, true]);
});

function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** How much two colours stand out from each other, from 1 to 21, by the rule of the accessibility guidelines. */
function contrast(a: string, b: string): number {
  const [light, dark] = [brightness(a), brightness(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

test('every look can be read', () => {
  for (const base of ['light', 'dark', 'black'] as const) {
    for (const highContrast of [false, true]) {
      for (const clearColors of [false, true]) {
        const theme = themeFor({ base, highContrast, clearColors });
        const look = `${base}${highContrast ? ', high contrast' : ''}${clearColors ? ', clear colours' : ''}`;
        const check = (wanted: number, front: keyof typeof theme, ...behind: (keyof typeof theme)[]) =>
          behind.forEach((back) => {
            const found = contrast(theme[front] as string, theme[back] as string);
            assert.ok(found >= wanted, `${look}: ${front} on ${back} is ${found.toFixed(2)}, not ${wanted}`);
          });
        const text = highContrast ? 7 : 4.5;
        check(text, 'ink', 'ground', 'field');
        check(text, 'quiet', 'ground', 'field');
        check(highContrast ? 7 : 4, 'problem', 'ground', 'field');
        check(highContrast ? 6 : 4.5, 'onPlate', 'red', 'blue', 'green');
        check(4.5, 'onYellow', 'yellow');
        check(highContrast ? 7 : 3, 'edge', 'ground', 'field');
        check(highContrast ? 4.5 : 3, 'yellowEdge', 'ground');
        for (const plate of ['red', 'blue', 'green'] as const) check(highContrast ? 4.5 : 3, plate, 'ground');
        assert.equal(themeFor({ base, highContrast, clearColors }), theme, 'the same object, so nothing draws twice');
      }
    }
  }
});

test('a folder on the phone goes by its name', () => {
  const phone = 'content://com.android.externalstorage.documents/tree/';
  assert.equal(folderName(`${phone}primary%3ADocuments/`), 'Documents');
  assert.equal(folderName(`${phone}primary%3ADownload%2FMy%20copies/`), 'Download/My copies');
  assert.equal(folderName(`${phone}1A2B-3C4D%3ABackups/document/1A2B-3C4D%3ABackups/`), 'Backups', 'on a card');
  assert.equal(folderName(`${phone}primary%3A/`), 'The phone’s storage');
  assert.equal(folderName('content://org.nextcloud.documents/tree/3f2a%2F12/'), null, 'in another app');
});

test('plates are the usual ones, until you say which you have', () => {
  assert.deepEqual(platesOf(defaults, 'lb'), [45, 35, 25, 10, 5, 2.5]);
  assert.deepEqual(platesOf({ ...defaults, platesLb: '45,25,10' }, 'lb'), [45, 25, 10]);
  assert.deepEqual(platesOf({ ...defaults, platesLb: '45,25,10' }, 'kg')[0], 25, 'kilograms have their own');
  assert.deepEqual(platesOf({ ...defaults, platesKg: '' }, 'kg'), []);
});
