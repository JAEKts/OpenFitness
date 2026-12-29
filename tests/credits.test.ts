import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { type ByHand, type Credit, unwrap } from '../scripts/build-credits.ts';

const root = join(import.meta.dirname, '..');
const json = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const credits: Credit[] = json('assets/credits.json');
const listed = new Map(credits.flatMap(({ packages }) => Object.entries(packages)));

test('the credits match the packages in use', () => {
  const lock: { packages: Record<string, { version: string }> } = json('package-lock.json');
  for (const [name, version] of listed) {
    if (version === null) continue;
    const versions = Object.entries(lock.packages)
      .filter(([path]) => path.endsWith(`node_modules/${name}`))
      .map(([, entry]) => entry.version);
    assert.ok(versions.includes(version), `${name} is ${versions.join(' or ')} now. Run "npm run credits".`);
  }

  // These are only for the browser version, or are part of another name on the list.
  const elsewhere = ['react-dom', 'react-native-web'];
  for (const name of Object.keys(json('package.json').dependencies)) {
    assert.ok(listed.has(name) || elsewhere.includes(name), `${name} is new. Run "npm run credits".`);
  }
  for (const { name } of json('data/credits.json') as ByHand[]) {
    assert.ok(listed.has(name), `${name} was added by hand. Run "npm run credits".`);
  }
});

test('every credit has an open license, and its text', () => {
  const open = /^(MIT|ISC|Apache-2\.0|BSD-3-Clause|BSL-1\.0|OFL-1\.1|IJG|Zlib|libpng-2\.0|AGPL-3\.0-or-later)$/;
  for (const { license, packages, text } of credits) {
    const [first] = Object.keys(packages);
    if (first === 'SQLite') continue; // in the public domain
    for (const part of license.split(' AND ')) assert.match(part, open, first);
    assert.ok(text.length > 500, `${first} has no license text`);
  }
  assert.deepEqual(Object.keys(credits[0]!.packages), ['OpenFitness']);
  assert.match(credits[0]!.text, /App store exception/);
  assert.match(credits[0]!.text, /GNU AFFERO GENERAL PUBLIC LICENSE/);
});

test('license texts lose the line breaks of a printed page', () => {
  assert.equal(unwrap('  Title\r\n\r\n   one\n   two\n\n\nthree  \n'), 'Title\n\none two\n\nthree');
  assert.ok(existsSync(join(root, 'LICENSE')));
});
