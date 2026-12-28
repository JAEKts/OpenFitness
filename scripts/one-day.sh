#!/usr/bin/env bash
# Installs the app on the connected phone or emulator, logs one day in it, brings workouts over from
# another app, and saves the pictures.
#
#   bash scripts/one-day.sh app-release.apk results
#
# It starts by clearing the app's data, so don't run it on a phone you log your own days on.
set -euo pipefail

app=$1
results=$2
tests=$PWD/.maestro

mkdir -p "$results"

# A virtual phone's own home screen can be slow to start. Android's warning about that would sit on
# top of the app and block the test, so keep those warnings off the screen. Stopping the home screen
# clears one that's already up.
adb shell settings put global hide_error_dialogs 1
home=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -1)
adb shell am force-stop "${home%%/*}"

adb install -r "$app"
adb logcat -c

# A made-up file from the Strong app, for the second test to import
adb push tests/fixtures/strong.csv /sdcard/Download/strong.csv > /dev/null

passed=0
for test in one-day bring-your-data; do
  (cd "$results" && maestro test --debug-output "debug-$test" --flatten-debug-output "$tests/$test.yaml") || passed=$?
done

# The same in dark mode, from a fresh start
adb shell cmd uimode night yes
adb shell am force-stop app.openfitness
adb shell am start -W -n app.openfitness/.MainActivity > /dev/null
sleep 5
adb exec-out screencap -p > "$results/30-dark-mode.png"
adb shell cmd uimode night no

adb logcat -d > "$results/phone-log.txt"
echo "What the phone's log says about the app:"
grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|SQLite' "$results/phone-log.txt" | tail -40 || echo "nothing unusual"
exit "$passed"
