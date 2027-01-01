# For developers

OpenFitness is written in TypeScript with [Expo](https://expo.dev), so most of it can be tried in a browser.

## Get started

You need [Node](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm run foods     # downloads USDA's plain foods (about 10 MB) and builds the app's list
npm run products  # the same for packaged food (about 450 MB). Without it, barcodes are only looked up online
npm run web       # opens the app in your browser
```

The browser is the quickest way to look around. Skip both downloads and everything but food search works.

## Try your changes on a phone

This runs the app inside Expo Go, Expo's free test app. Your computer has to stay on.

**Android, including GrapheneOS**

1. Install adb. On a Mac that's `brew install --cask android-platform-tools`, and on Arch Linux `sudo pacman -S android-tools`.
2. On the phone, open Settings > About phone and tap Build number seven times. Then turn on USB debugging in Settings > System > Developer options.
3. Unlock the phone, plug it in, and allow USB debugging. GrapheneOS ignores new USB connections while it's locked.
4. Run `npm start` and press `a`. Expo installs Expo Go over USB, so you don't need the Play Store.

## Build it yourself

You only need this to test a change on a real phone before you push it. The result works without your computer and keeps its own data, separate from Expo Go's.

Android won't install your own build over one from the Releases page, or the other way round, because the two are signed with different keys. You'd have to uninstall the app first, which deletes its data.

**Android** needs JDK 17 and Android's SDK, on a Mac or Linux.

On a Mac, run `brew install --cask zulu@17 android-studio` and follow [Expo's setup guide](https://docs.expo.dev/get-started/set-up-your-environment/).

On Arch Linux, download "Command line tools only" from [Android's site](https://developer.android.com/studio#command-line-tools-only), then:

```sh
sudo pacman -S --needed nodejs npm jdk17-openjdk unzip
mkdir -p ~/Android/Sdk/cmdline-tools
unzip ~/Downloads/commandlinetools-linux*.zip -d ~/Android/Sdk/cmdline-tools
mv ~/Android/Sdk/cmdline-tools/cmdline-tools ~/Android/Sdk/cmdline-tools/latest
```

Add these to `~/.bashrc` or `~/.zshrc`, and open a new terminal:

```sh
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools
```

Accept the licenses with `sdkmanager --licenses`, then run `sdkmanager platform-tools`. The first build downloads the rest.

Fish doesn't read those files. Run this once instead, which covers the licenses and `platform-tools` too:

```fish
set -Ux JAVA_HOME /usr/lib/jvm/java-17-openjdk
set -Ux ANDROID_HOME ~/Android/Sdk
fish_add_path ~/Android/Sdk/cmdline-tools/latest/bin
sdkmanager --licenses
sdkmanager platform-tools
fish_add_path ~/Android/Sdk/platform-tools # last, because fish skips folders that don't exist yet
```

On either system, connect the phone as in steps 2 and 3 of "Try your changes on a phone", then run:

```sh
npm run android -- --variant release
```

## How releases work

Pushing to `main` starts [the build](../.github/workflows/android.yml). GitHub runs the tests, builds the food lists from USDA's files, builds the app, signs it and publishes it. Build 12 becomes version 0.3.12. What a release says about itself is at the top of [`src/lib/whats-new.ts`](../src/lib/whats-new.ts), which the app shows too, so write it there first. Pull requests are tested and built, but never signed or published. Changes to `.md` files and to `docs` alone don't start a build.

### Try a change first

In the Actions tab, choose "Try it on a virtual phone", then Run workflow. GitHub starts three virtual Android phones with no Google services and uses the app on them, which takes about 25 minutes. Every file in [`.maestro`](../.maestro) is one test, and starts with a line about what it does. [One of them](../.maestro/rest-timer.yaml) closes the app during a rest, to check that the phone still ends it. The phones save a picture of every step, at the bottom of the run's page. Use the branch menu there to try a branch before you merge it.

"Listen to it with a screen reader" goes through the app with TalkBack, Android's own, and shows what it says on every page. Run it after you make a page or change what's on one, and read whether you'd find your way without the picture. It fails when a button has no name, a page doesn't start with its title, or going back leaves you somewhere else on it.

"Check the health records", in the same place, runs HL7's own validator on [the FHIR files](fhir.md). Run it after you change them.

### The signing key

Android only accepts an update signed with the same key as the app it replaces. Make the key once, on your own computer, and give GitHub a copy. This needs [GitHub's command line tool](https://cli.github.com) and works from any folder:

```sh
gh auth login --web --git-protocol https &&
openssl req -x509 -newkey rsa:4096 -days 10000 -nodes -subj /CN=OpenFitness -keyout ~/openfitness-key.pem -out ~/openfitness-key.pem &&
gh secret set ANDROID_SIGNING_KEY --repo JAEKts/OpenFitness < ~/openfitness-key.pem &&
gh workflow run android.yml --repo JAEKts/OpenFitness
```

The last line starts a build, which publishes the first release.

Keep `openfitness-key.pem` in your password manager, and never in this repository. If it's lost, updates stop: everyone has to uninstall the app, which deletes their data. If someone else gets it, they can sign an update that phones will accept. Making a second key overwrites the first, so do this only once.

## Find your way around

| Folder | What's in it |
| --- | --- |
| `src/app` | The screens. Each file is one screen, and its path is its address |
| `src/components` | Pieces the screens share, such as the loaded bar and the set rows |
| `src/db` | The database design and every query |
| `src/lib` | Plain functions with no screens or database: dates, units, barcodes, search, wording |
| `src/state` | Connects screens to the database, and tracks which day and meal you're logging and the rest that's running |
| `modules/rest-timer` | The phone's side of the rest timer, in Kotlin like the other modules. The phone keeps the countdown going while the app sleeps |
| `modules/reminders` | Shows the reminders, also when the app isn't running |
| `modules/home-widget` | The widgets for the home screen |
| `modules/health-connect` | Shares with other health apps on the phone |
| `modules/shared-text` | Takes in what other apps share, such as a workout from Strong or a link to a recipe |
| `modules/app-window` | The app's picture in the list of recent apps, the color of the phone's own buttons below the app, and where a screen reader goes on when you come back to a page |
| `modules/barcode-camera` | The camera that reads barcodes. It uses [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) in place of Google's reader. It never saves a picture |
| `modules/photo-camera` | The camera for photos of yourself, with a timer. They stay in the app |
| `docs` | This guide, how the numbers are worked out, every file format, and the README's pictures |
| `data` | The everyday foods, each tied to an entry of USDA's. The exercise lists: the public one as it comes, and the common ones it lacks. Also the credits that are kept by hand |
| `scripts` | Builds the lists in `assets`: `reference.db` with foods and exercises, and `products.db` with packaged food. Also runs the tests on virtual phones |
| `tests` | Run with `npm test`. They use the app's real queries on a real SQLite database. `node tests/demo-data.ts` makes a month of made-up data to restore in the app, for trying the charts |
| `.maestro` | What the virtual phone does with the app |

Three rules keep the data trustworthy:

- **Never edit a migration that has shipped.** Add a new step to the end of `src/db/schema.ts`.
- **No value means unknown, not zero.** Totals then show a plus sign, as in "120+ g", and what's left of a target says "<30 g".
- **Foods are copied, not linked.** The first time you log one, it moves into your own database, so a new food list never changes old days. Changing a food makes a new version of it, for the same reason.

## Fix a food or exercise

A better name for an exercise goes in `scripts/exercise-names.ts`, and a missing exercise in `data/more-exercises.json`. If a food search misses something or starts with something silly, fix it in `data/foods.txt`, which explains itself at the top. Phones pick up the change with the next update, and keep everything you logged.

## The exercise drawings

`data/drawings.json` has up to three drawings for each of 207 exercises, which take turns in the app. They come from [workout-guide](https://github.com/bryllim/workout-guide), and a few that it doesn’t have straight from [Everkinetic](https://github.com/everkinetic/data). [`data/drawings-used.json`](../data/drawings-used.json) says which of their drawings goes with which exercise, and [`scripts/drawings.py`](../scripts/drawings.py) makes the lines equally thick and puts the person in the same spot in all of them. To add or change one, edit the first file and run the second, which says at the top what it needs.

Then [`scripts/fill-drawings.py`](../scripts/fill-drawings.py) colors them in. It finds the areas between the lines, and [`data/drawings-parts.json`](../data/drawings-parts.json) says by a point in it which ones are cloth, a weight, steel, a pad or the background. All the rest is the body. What doesn't move between the positions gets the same color in all of them, so a mark in one counts for the others. `python3 docs/pictures/exercises.py` then draws the moving row in the README again.

## Add or update a package

Run `npm run credits` afterwards. It bundles the app, looks at what's in there, and lists each package with its license on the app's Credits page. The tests fail if you forget. What doesn't come from npm, such as Android's own libraries, is in `data/credits.json`.

That page is also the place to look when `npm audit` reports something. A package that isn't on it isn't in the app, only in the tools that build it, or in a part of another package that the app doesn't use.

Expo Router asks for three animation libraries that this app doesn't use. `package.json` keeps them out of the phone builds, under `expo.autolinking.exclude`.

## Rename the app

The name and the ID are in `app.json`. You can change the name whenever you like. Leave the ID (`io.github.jaekts.openfitness`) alone: with a new one, phones treat it as a different app that has none of the old data.

## The pictures in the README

They come from a virtual Android phone with [made-up data](pictures/data.ts). When the app changes its looks, choose "Take pictures for the README" in the Actions tab and run it. Then download the pictures at the bottom of that page and put them in `docs/pictures`, over the old ones.

## License

Copyright © 2026 the OpenFitness contributors.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It comes with no warranty. See [LICENSE](../LICENSE).

**App store exception.** As an additional permission under section 7 of that license, you may distribute this program through an app store whose terms add restrictions the license doesn't allow, as long as the complete source code of that version is also available under the license from somewhere without those restrictions.

By contributing, you agree to license your work on these same terms, including the exception.

**The exercise drawings** in `data/drawings.json`, and the two files next to it that start with the same word, have a license of their own, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), because they're adapted from other people's work. The exception above doesn't go for them, and their license doesn't allow copy protection. That matters for app stores that add some.
