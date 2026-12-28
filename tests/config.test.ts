import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';

import config from '../app.config.ts';

const app = JSON.parse(readFileSync('app.json', 'utf8')).expo;
const resolve = () => config({ config: app } as Parameters<typeof config>[0]);

afterEach(() => {
  delete process.env.APP_BUILD;
});

test('a build on GitHub gets its own rising version', () => {
  process.env.APP_BUILD = '12';
  const { version, android, ios } = resolve();
  assert.equal(version, app.version.replace(/\d+$/, '12'));
  assert.equal(android?.versionCode, 12);
  assert.equal(ios?.buildNumber, '12');
  assert.equal(android?.package, app.android.package, 'the rest of app.json is kept');
});

test('a build on your own computer uses app.json as it is', () => {
  delete process.env.APP_BUILD;
  assert.deepEqual(resolve(), app);
});
