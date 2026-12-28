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
adb install -r "$app"
adb logcat -c

passed=0
(cd "$results" && maestro test --debug-output debug --flatten-debug-output "$test") || passed=$?

# The same screen in dark mode
adb shell cmd uimode night yes
sleep 4
adb exec-out screencap -p > "$results/10-dark-mode.png"

adb logcat -d > "$results/phone-log.txt"
echo "What the phone's log says about the app:"
grep -E 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|SQLite' "$results/phone-log.txt" | tail -40 || echo "nothing unusual"
exit "$passed"
