#!/usr/bin/env bash
# Installs the app on the connected phone or emulator, logs one day in it, searches for food, brings workouts
# over from other apps, scans a barcode, goes through a month of charts and exports it, sets up training days,
# meals and a superset, changes the settings, looks at vitamins, goes through a workout with plates, notes and
# records, copies meals and logs water, adds food with the plus button, brings food and a recipe over, shares
# with other health apps, waits for a reminder, puts the widget on the home screen, tries the rest timer
# outside the app, and saves the pictures and the exported files.
#
#   bash scripts/one-day.sh app-release.apk results
#
# With names after that, such as "diary plans", it only runs those tests from the .maestro folder.
#
# It starts by clearing the app's data, so don't run it on a phone you log your own days on.
set -euo pipefail

app=$1
results=$2
shift 2
flows=$PWD/.maestro
tests=${*:-one-day food-search bring-your-data packaged-food progress export your-own-way settings nutrients in-workout diary plans training-week body connections quick-add rest-timer}

mkdir -p "$results"

# A virtual phone's own home screen can be slow to start. Android's warning about that would sit on
# top of the app and block the test, so keep those warnings off the screen. Stopping the home screen
# clears one that's already up.
adb shell settings put global hide_error_dialogs 1
home=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -1)
adb shell am force-stop "${home%%/*}"

# A virtual phone has a keyboard of its own, and then Android leaves out the one on the screen. A real
# phone always shows it.
adb shell settings put secure show_ime_with_hard_keyboard 1

adb install -r "$app"
adb logcat -c

# Made-up files from the Strong, Hevy and Cronometer apps, for "bring-your-data" and "connections" to import
adb push tests/fixtures/{strong,hevy,cronometer}.csv /sdcard/Download/ > /dev/null
# And a month of made-up food, weigh-ins and workouts, for "progress" and later
adb push openfitness-demo.db /sdcard/Download/openfitness-demo.db > /dev/null

passed=0
for test in $tests; do
  [ "$test" = rest-timer ] && continue # comes last, because it leaves the phone locked
  adb shell pm clear com.android.documentsui > /dev/null # so the file picker doesn't open where the last test left it
  (cd "$results" && maestro test --debug-output "debug-$test" --flatten-debug-output "$flows/$test.yaml") || passed=$?
done

adb pull /sdcard/Documents "$results/files" > /dev/null || true # nothing in there without an export

# The same in dark mode, from a fresh start
adb shell cmd uimode night yes
adb shell am force-stop io.github.jaekts.openfitness
adb shell am start -W -n io.github.jaekts.openfitness/.MainActivity > /dev/null
sleep 5
adb exec-out screencap -p > "$results/31-dark-mode.png"
adb shell cmd uimode night no

# The rest timer. The test leaves a rest of two minutes running. With the phone locked and the app closed,
# it's up to Android to end it.
if [[ " $tests " == *" rest-timer "* ]]; then
  (cd "$results" && maestro test --debug-output debug-rest-timer --flatten-debug-output "$flows/rest-timer.yaml") || passed=$?
  adb shell locksettings set-disabled false
  adb shell input keyevent HOME
  sleep 2
  adb shell input keyevent SLEEP
  sleep 2
  adb shell am kill io.github.jaekts.openfitness
  sleep 1
  if adb shell pidof io.github.jaekts.openfitness > /dev/null; then
    echo "The app was still running"
    passed=1
  fi
  sleep 130
  adb shell input keyevent WAKEUP
  sleep 3
  adb exec-out screencap -p > "$results/34-rest-over.png"
  if adb shell dumpsys notification --noredact | grep 'Rest over' > /dev/null &&
    adb shell dumpsys vibrator_manager | grep 'usage: ALARM | io.github.jaekts.openfitness' > /dev/null; then
    echo "With the app closed, the phone vibrated and showed that the rest was over"
  else
    echo "With the app closed, the rest didn't end the way it should"
    passed=1
  fi
fi

adb logcat -d > "$results/phone-log.txt"
echo "What the phone's log says about the app:"
grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|SQLite' "$results/phone-log.txt" | tail -40 || echo "nothing unusual"
exit "$passed"
