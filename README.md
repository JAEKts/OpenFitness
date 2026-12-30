# OpenFitness

An open source app for iPhone and Android that logs workouts, food and body weight in one place. From your food and your weigh-ins it works out how many calories you really burn, and checks every four weeks whether your target still fits. It works offline, needs no account and uses no Google services. Only one thing goes online, a barcode that isn't on the built-in list, and you can switch that off.

What works now:

- **Workouts.** Templates with their own weights and reps, last time's numbers beside every set, supersets, warm-up, drop and failure sets, and a history with a calendar and your records.
- **Rest timer.** Starts when you tick a set and vibrates when it's over. The time left also shows on the lock screen and beside the camera, in the Dynamic Island on an iPhone, so the phone can stay locked.
- **Exercises.** 950 of them, from A to Z or by muscle group, most with instructions, and each with every set you've done. You can add your own.
- **Calories.** A short setup works out how much to eat from your size, your walking, your workouts and your goal, and shows the sum. Or enter your own number. If you like, the days you train get more and the others less, with the same total for the week.
- **Food.** 13,000 plain foods and 433,000 US products from USDA, stars for your favorites, meals you can name and order yourself, and a day measured against your calorie and macro targets, with total or net carbs.
- **Barcodes.** Point the camera at a pack, or type the number under the bars.
- **Your own foods.** Type in a label once, and its barcode finds it from then on. The app says so when the calories don't fit the rest of the label.
- **Recipes.** Add up what goes in, weigh the finished dish, and log your plate in grams.
- **Body weight.** One weigh-in a day, and a line through the daily swings.
- **Your real burn.** A running estimate from what you eat and how your weight moves, with the range it's likely to be in.
- **Progress.** Strength, calories, protein, body weight and burn on one timeline, then a chart for each, down to the sets every muscle got. You pick the key lifts that make up your strength.
- **Your data.** Import your workouts from [Strong](https://www.strong.app). Save a copy of everything as one SQLite file, and restore it on any phone.

The app keeps your data on the phone, so save a copy now and then, under Settings. If your phone makes backups of its own, they can include what you log.

## Get started

You need [Node](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm run foods     # downloads USDA's plain foods (about 10 MB) and builds the app's list
npm run products  # the same for packaged food (about 450 MB). Without it, barcodes are only looked up online
npm run web       # opens the app in your browser
```

The browser is the quickest way to look around. Skip both downloads and everything but food search works.

## Install it on Android

GitHub builds the app after every change and publishes it on the [Releases page](https://github.com/JAEKts/OpenFitness/releases/latest). You don't need a computer. Open that page on the phone, download the file that ends in `.apk`, open it and tap Install. The first time, Android asks whether your browser may install apps.

To update, do the same with the newest release. Updates keep your data. Uninstalling deletes it, so never do that first.

Versions up to 0.2.11 had another ID, so newer ones install beside them, as a separate app. To move, save a copy in the old one, under Settings. Then open the new one, choose "Restore a copy from another phone", and delete the old one once everything is there.

[Obtainium](https://obtainium.imranr.dev), a free app, can do this for you: choose Add app and enter `https://github.com/JAEKts/OpenFitness`.

## Install it on an iPhone

There's no App Store version yet, so a Mac builds the app and puts it on the phone. That works with a free Apple account, but then only on your own iPhones, and [for 7 days at a time](https://developer.apple.com/support/compare-memberships). After that the app doesn't open until you install it again. What you logged stays on the phone.

The Mac needs an M1 chip or newer and macOS 26.6 or later, and the iPhone needs iOS 17 or later. That's what Xcode 27 asks for.

1. Install [Xcode](https://apps.apple.com/us/app/xcode/id497799835) from the Mac App Store and open it once. If it asks which platforms to install, pick iOS.
2. In Xcode, go to Settings > Apple Accounts and sign in. Select your account and its team, click Manage Certificates, and add an Apple Development certificate with the + button.
3. Connect the iPhone with a cable and tap Trust. On the Mac, go to Xcode > Open Developer Tool > Device Hub, select the phone and follow what it says.
4. On the iPhone, turn on Developer Mode, in Settings under Privacy & Security. It only shows up there after step 3.
5. Install [Homebrew](https://brew.sh), then run this in Terminal. At the end, pick your iPhone from the list. If "codesign" asks for a password, it's the one you log in to the Mac with.

```sh
sudo xcode-select -s /Applications/Xcode.app
sudo xcodebuild -license accept
sudo xcodebuild -runFirstLaunch
brew install node cocoapods
git clone --branch iphone https://github.com/JAEKts/OpenFitness.git
cd OpenFitness
npm install
npm run foods
npm run products
npm run ios -- --device --configuration Release
```

There's no project to open in Xcode yourself. The last command creates it, in the folder `ios`.

The first time, the iPhone refuses to open the app. Allow it in Settings, under General > VPN & Device Management.

To install a new version, or the same one after 7 days, run this in the project's folder. The signature is only renewed when the folder `ios` is made anew.

```sh
git pull
npm install
rm -rf ios
npm run ios -- --device --configuration Release
```

## Try your changes on a phone

This runs the app inside Expo Go, Expo's free test app. Your computer has to stay on.

**Android, including GrapheneOS**

1. Install adb. On a Mac that's `brew install --cask android-platform-tools`, and on Arch Linux `sudo pacman -S android-tools`.
2. On the phone, open Settings > About phone and tap Build number seven times. Then turn on USB debugging in Settings > System > Developer options.
3. Unlock the phone, plug it in, and allow USB debugging. GrapheneOS ignores new USB connections while it's locked.
4. Run `npm start` and press `a`. Expo installs Expo Go over USB, so you don't need the Play Store.

**iPhone simulator**

Install Xcode from the Mac App Store, run `npm start` and press `i`.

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

For an iPhone, see [Install it on an iPhone](#install-it-on-an-iphone).

## How releases work

Pushing to `main` starts [the build](.github/workflows/android.yml). GitHub runs the tests, builds the food lists from USDA's files, builds the app, signs it and publishes it. Build 12 becomes version 0.2.12. Pull requests are tested and built, but never signed or published. Changes to `.md` files alone don't start a build.

### Try a change first

In the Actions tab, choose "Try it on a virtual phone", then Run workflow. GitHub starts a virtual Android phone with no Google services and uses the app on it: it goes through the setup, logs [one day](.maestro/one-day.yaml) and restarts the app to check that nothing was lost, then [imports a Strong file](.maestro/bring-your-data.yaml) and restores a saved copy, [scans a barcode, types in a label and makes a recipe](.maestro/packaged-food.yaml), [goes through a month of charts](.maestro/progress.yaml), [sets up training days, meals and a superset](.maestro/your-own-way.yaml), and [closes the app during a rest](.maestro/rest-timer.yaml) to check that the phone still ends it. It saves a picture of every step. Use the branch menu there to try a branch before you merge it.

"Try it on a virtual iPhone" does the same on an iPhone, except for scanning a barcode, because a virtual iPhone has no camera. It runs on one of GitHub's Macs, so it can take a while to start.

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

## How the calories are worked out

The setup adds up three parts and shows each one. The sum is in [`src/lib/needs.ts`](src/lib/needs.ts).

- **A quiet day at your age and size.** This is the "inactive" equation from the US National Academies' [Dietary Reference Intakes for Energy](https://www.nationalacademies.org/read/26818/chapter/2), published in 2023 and also used in Canada. It comes from people whose burn was measured in daily life. A [test](tests/setup.test.ts) checks the app against the numbers the report prints. It's for people of 19 and over, so the app gives no number before that.
- **Your walking and workouts.** The report has three more equations, for people who are more active. It puts the first one at [60 to 80 minutes of brisk walking a day](https://www.nationalacademies.org/read/26818/chapter/9) on top of ordinary moving around. The app counts your minutes and lands on a straight line between two equations. That line is the app's own step, not the report's. An hour of lifting counts as an hour of walking.
- **Your goal.** 7,700 kcal for each kilogram to gain or lose. Losing never goes below what your body needs at rest (the [Mifflin-St Jeor formula](https://pubmed.ncbi.nlm.nih.gov/2305711/)), or the [1,500 kcal for men and 1,200 for women](https://pmc.ncbi.nlm.nih.gov/articles/PMC5819889/table/T4) at the low end of the US obesity guideline.

Protein is 1.6 g for each kilogram, because [49 pooled studies](https://pubmed.ncbi.nlm.nih.gov/28698222/) found no extra muscle above that. It stops at 35% of the calories. Fat at 30% and carbs as the rest are the app's own choice.

It's a starting point. One person in three burns more than 340 kcal above or below the equation for men, or 250 for women, which is why the app shows a range. After four weeks, your own food and weigh-ins do better.

## How your real burn is worked out

Eat more than you burn and you gain weight, about a kilogram for every 7,700 kcal. So your food and your weigh-ins together say what you burn. Nutrition researchers use [the same sum](https://pmc.ncbi.nlm.nih.gov/articles/PMC4135491) to work out what people really ate. The code is in [`src/lib/burn.ts`](src/lib/burn.ts).

The app keeps a running estimate, starting from the equation above. Every day it works out what your weight should do, compares that with your weigh-in, and moves the estimate a little. It keeps track of how sure it is, and shows that as a range.

- **Only fully logged days count.** A forgotten dinner would make your burn look lower than it is.
- **If you always log a bit low, it still works.** The burn comes out low by the same share, and so does your target.
- **Your workouts don't need counting.** Whatever they burn shows up in your weight.
- **Your target is checked every four weeks.** Weight swings by [about 0.35% within a normal week](https://pmc.ncbi.nlm.nih.gov/articles/PMC7192384/), more than most people gain in one, and a [study of this kind of estimate](https://pmc.ncbi.nlm.nih.gov/articles/PMC3127505) needed more than four weeks of daily weigh-ins to get within 300 kcal. A check needs 10 full days of food and 10 weigh-ins, and leaves a target alone if it's within 100 kcal.

The estimate has been tested on simulated people, not in a trial with real ones. After four weeks, 9 in 10 of them were within 340 kcal, against 560 for the equation alone. After twelve weeks it was 150.

## Where packaged food comes from

A barcode is looked up in this order, and only the last step goes online:

1. **Food you typed in yourself.** What you copied from the pack in your hand wins from any list.
2. **The built-in list.** Makers send their US labels to USDA, which publishes them as [FoodData Central's branded foods](https://fdc.nal.usda.gov/download-datasets). The app says which year a label is from, since nearly half of them are from 2021.
3. **[Open Food Facts](https://world.openfoodfacts.org).** A free database that anyone can add to. It sees the barcode and your internet address, and nothing else that you log. Each product is kept on the phone, so it's asked only once.

When a label or a recipe changes, only today and later get the new numbers. If the numbers on a label were wrong from the start, you can change the earlier days too.

## Find your way around

| Folder | What's in it |
| --- | --- |
| `src/app` | The screens. Each file is one screen, and its path is its address |
| `src/components` | Pieces the screens share, such as the loaded bar and the set rows |
| `src/db` | The database design and every query |
| `src/lib` | Plain functions with no screens or database: dates, units, barcodes, search, wording |
| `src/state` | Connects screens to the database, and tracks which day and meal you're logging and the rest that's running |
| `modules/rest-timer` | The phone's side of the rest timer, in Kotlin and Swift. The phone keeps the countdown going while the app sleeps. On an iPhone, `widget` is what the lock screen and the Dynamic Island show |
| `modules/barcode-camera` | The camera that reads barcodes, in Kotlin and Swift. On Android it uses [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) in place of Google's reader, and on an iPhone the one in iOS. It never saves a picture |
| `data` | The exercise lists: the public one as it comes, and the common ones it lacks. Also the credits that are kept by hand |
| `scripts` | Builds the lists in `assets`: `reference.db` with foods and exercises, and `products.db` with packaged food. Also runs the virtual phone test |
| `tests` | Run with `npm test`. They use the app's real queries on a real SQLite database. `node tests/demo-data.ts` makes a month of made-up data to restore in the app, for trying the charts |
| `.maestro` | What the virtual phone does with the app |

Three rules keep the data trustworthy:

- **Never edit a migration that has shipped.** Add a new step to the end of `src/db/schema.ts`.
- **No value means unknown, not zero.** Totals then show a plus sign, as in "120+ g".
- **Foods are copied, not linked.** The first time you log one, it moves into your own database, so a new food list never changes old days. Changing a food makes a new version of it, for the same reason.

## Fix a food or exercise

A better name for an exercise goes in `scripts/exercise-names.ts`, and a missing exercise in `data/more-exercises.json`. If a food search starts with something silly, fix it in `scripts/everyday-foods.ts`. Phones pick up the change with the next update, and keep everything logged under the old name.

## Add or update a package

Run `npm run credits` afterwards. It bundles the app, looks at what's in there, and lists each package with its license on the app's Credits page. The tests fail if you forget. What doesn't come from npm, such as Android's own libraries, is in `data/credits.json`.

Expo Router asks for three animation libraries that this app doesn't use. `package.json` keeps them out of the phone builds, under `expo.autolinking.exclude`.

## Rename the app

The name and the ID are in `app.json`. You can change the name whenever you like. Leave the ID (`io.github.jaekts.openfitness`) alone: with a new one, phones treat it as a different app that has none of the old data.

## License

Copyright © 2026 the OpenFitness contributors.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It comes with no warranty. See [LICENSE](LICENSE).

**App store exception.** As an additional permission under section 7 of that license, you may distribute this program through an app store whose terms add restrictions the license doesn't allow, as long as the complete source code of that version is also available under the license from somewhere without those restrictions.

By contributing, you agree to license your work on these same terms, including the exception.

## Credits

- Foods and US products: [USDA FoodData Central](https://fdc.nal.usda.gov), public domain
- Other products: [Open Food Facts](https://world.openfoodfacts.org), [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/)
- Exercises: [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public domain, with friendlier names from `scripts/exercise-names.ts`
- Barcode reader: [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) and Android's CameraX, Apache License 2.0
- Numbers and titles: Archivo Black, SIL Open Font License
- Icons: Ionicons, MIT License

The app has the full list, with every license, under Settings > Credits.
