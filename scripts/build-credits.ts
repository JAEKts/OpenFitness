/**
 * Builds assets/credits.json, which the Credits page shows: the work of others that's in the app, each
 * with its license.
 *
 *   npm run credits
 *
 * Run it after adding or updating a package. The tests say when that's needed. It bundles the app and
 * looks at what ended up in there, so tools that only build the app aren't on the list. What doesn't
 * come from npm, such as Android's own libraries, is kept by hand in data/credits.json.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/**
 * What data/credits.json has. The text is a file in data/licenses, or an npm package with the same one.
 * Without it, it's the standard text of the license, which goes with a line about who made it.
 */
export type ByHand = { name: string; license: string; text?: string; copyright?: string };
/** What the app reads: packages that share a license text, with their versions. Those kept by hand have none. */
export type Credit = { license: string; packages: Record<string, string | null>; text: string };

/** Comes first in the list. */
const own = 'OpenFitness';
const root = join(import.meta.dirname, '..');
const modules = join(root, 'node_modules');
const read = (...path: string[]) => readFileSync(join(...path), 'utf8');
const npx = (...args: string[]) => execFileSync('npx', args, { cwd: root, encoding: 'utf8', maxBuffer: 1e9 });

/** License files break their lines for a page. This takes those out, and the space in front of lines. */
export const unwrap = (text: string) =>
  text
    .replaceAll('\r', '')
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim().replace(/\s*\n\s*/g, ' '))
    .join('\n\n');

/** Every file from npm that Metro puts in the app, on both kinds of phone. */
function bundledFiles(): string[] {
  const out = mkdtempSync(join(tmpdir(), 'openfitness-'));
  try {
    npx('expo', 'export', '-p', 'android', '-p', 'ios', '--source-maps', '--no-bytecode', '--output-dir', out);
    type Map = { sources?: string[]; sections?: { map: { sources: string[] } }[] };
    return readdirSync(out, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.map'))
      .flatMap((file) => {
        const { sources, sections } = JSON.parse(read(out, file)) as Map;
        return sources ?? sections!.flatMap(({ map }) => map.sources);
      })
      .filter((file) => file.includes('/node_modules/'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** The packages with native code that go into the Android and iPhone apps. */
function linkedPackages(): string[] {
  const linking = (command: string, platform: string) =>
    JSON.parse(npx('expo-modules-autolinking', command, '--json', '--platform', platform));
  return ['android', 'ios'].flatMap((platform) => [
    ...(
      linking('resolve', platform === 'ios' ? 'apple' : platform) as { modules: { packageName: string }[] }
    ).modules.map(({ packageName }) => packageName),
    ...Object.keys((linking('react-native-config', platform) as { dependencies: object }).dependencies),
  ]);
}

const licenseFiles = (folder: string) =>
  readdirSync(folder)
    .filter((file) => /^(licen[cs]e|copying|notice)/i.test(file))
    .map((file) => join(folder, file));

const inOrder = (a: string, b: string) => a.replace('@', '').localeCompare(b.replace('@', ''), 'en');

function build(): Credit[] {
  /** The license files of each package, with those of code it took from elsewhere. */
  const packages = new Map<string, Set<string>>();
  const add = (folder: string) => {
    if (!packages.has(folder)) packages.set(folder, new Set(licenseFiles(folder)));
    return packages.get(folder)!;
  };
  for (const name of linkedPackages()) {
    if (existsSync(join(modules, name))) add(join(modules, name)); // our own are in the "modules" folder
  }
  for (const file of new Set(bundledFiles())) {
    const folder = join(root, /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file)![1]!);
    const files = add(folder);
    for (let at = dirname(join(root, file)); at !== folder; at = dirname(at)) {
      licenseFiles(at).forEach((license) => files.add(license));
    }
  }

  const credits = new Map<string, Credit>();
  const list = (name: string, version: string | null, license: string, text: string) => {
    if (!credits.has(text)) credits.set(text, { license, packages: {}, text });
    credits.get(text)!.packages[name] = version;
  };
  const byHand = JSON.parse(read(root, 'data/credits.json')) as ByHand[];
  for (const { name, license, text = license, copyright } of byHand) {
    const file = name === own ? join(root, 'LICENSE') : join(root, `data/licenses/${text}.txt`);
    const whole = unwrap(read(existsSync(file) ? file : licenseFiles(join(modules, text))[0]!));
    list(name, null, license, copyright ? `${copyright}\n\n${whole}` : whole);
  }
  const missing: string[] = [];
  for (const [folder, files] of packages) {
    const { name, version, license } = JSON.parse(read(folder, 'package.json')) as Record<string, string>;
    if (byHand.some((credit) => credit.name === name)) continue;
    // These come without the file, but they're made in the same place as one that has it.
    const from = name!.startsWith('@react-native/') ? 'react-native' : name === 'expo-router' ? 'expo' : null;
    const all = files.size > 0 ? [...files] : from ? licenseFiles(join(modules, from)) : [];
    if (all.length === 0 || !license) missing.push(name!);
    list(name!, version!, license ?? '', [...new Set(all.map((file) => unwrap(read(file))))].join('\n\n'));
  }
  if (missing.length > 0) throw new Error(`Add these to data/credits.json: ${missing.join(', ')}`);

  return [...credits.values()]
    .map((credit) => ({
      ...credit,
      packages: Object.fromEntries(Object.entries(credit.packages).sort(([a], [b]) => inOrder(a, b))),
    }))
    .sort(
      (a, b) =>
        Number(own in b.packages) - Number(own in a.packages) ||
        inOrder(Object.keys(a.packages)[0]!, Object.keys(b.packages)[0]!),
    );
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const credits = build();
  writeFileSync(join(root, 'assets/credits.json'), `${JSON.stringify(credits, null, 1)}\n`);
  const names = credits.flatMap(({ packages }) => Object.keys(packages));
  console.log(`${names.length} packages under ${credits.length} license texts`);
}
