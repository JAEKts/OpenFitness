#!/usr/bin/env bash
# Installs the app on the connected phone or emulator, logs one day in it, and saves the pictures.
#
#   bash scripts/one-day.sh app-release.apk results
#
# It starts by clearing the app's data, so don't run it on a phone you log your own days on.
set -euo pipefail

app=$1
results=$2
test=$PWD/.maestro/one-day.yaml

mkdir -p "$results"

# A virtual phone's own home screen can be slow to start. Android's warning about that would sit on
# top of the app and block the test, so keep those warnings off the screen.
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null

adb install -r "$app"
adb logcat -c

passed=0
(cd "$results" && maestro test --debug-output debug --flatten-debug-output "$test") || passed=$?

# The same day in dark mode, from a fresh start
adb shell cmd uimode night yes
adb shell am force-stop app.openfitness
adb shell am start -W -n app.openfitness/.MainActivity > /dev/null
sleep 5
adb exec-out screencap -p > "$results/10-dark-mode.png"
adb shell cmd uimode night no

adb logcat -d > "$results/phone-log.txt"
echo "What the phone's log says about the app:"
grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|SQLite' "$results/phone-log.txt" | tail -40 || echo "nothing unusual"
exit "$passed"
