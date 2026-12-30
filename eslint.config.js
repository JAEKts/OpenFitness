const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

// Browsers and Node have these, but Hermes, which runs the app on a phone, doesn't. There, using one closes the app.
const notOnPhones = [
  { property: 'toSorted' },
  { property: 'getOrInsert' },
  { property: 'getOrInsertComputed' },
  { object: 'Array', property: 'fromAsync' },
  { object: 'Promise', property: 'withResolvers' },
  ...['PluralRules', 'RelativeTimeFormat', 'ListFormat', 'DisplayNames', 'Segmenter', 'DurationFormat'].map(
    (property) => ({ object: 'Intl', property }),
  ),
].map((name) => ({ ...name, message: 'It works in a browser, but a phone doesn’t have it.' }));

module.exports = defineConfig([
  expo,
  { files: ['src/**'], rules: { 'no-restricted-properties': ['error', ...notOnPhones] } },
  { ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*'] },
]);
