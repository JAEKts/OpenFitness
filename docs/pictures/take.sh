#!/usr/bin/env bash
# Takes the README's pictures on the connected virtual phone, in light and in dark mode.
#
#   bash docs/pictures/take.sh app-release.apk pictures
#
# .github/workflows/virtual-pictures.yml runs this. It clears the app's data, so don't run it on a phone
# you log your own days on.
set -euo pipefail

app=$1
pictures=$2
mkdir -p "$pictures/raw/light" "$pictures/raw/dark"

adb shell settings put global hide_error_dialogs 1
home=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -1)
adb shell am force-stop "${home%%/*}"
adb install -r "$app"
# The made-up data is about today, so the phone has to agree on what day that is
if [ -n "${TZ:-}" ]; then adb shell cmd alarm set-timezone "$TZ"; fi

# Twelve made-up weeks, under the name that the step for restoring a copy looks for
adb push openfitness-demo.db /sdcard/Download/openfitness-demo.db > /dev/null

# The line at the top the way it is on a quiet afternoon, and gestures in place of the three buttons
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural || true
adb shell settings put global sysui_demo_allowed 1
quiet() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }
quiet enter
quiet clock -e hhmm 1440
quiet battery -e level 80 -e plugged false
quiet network -e wifi show -e level 4 -e fully true
quiet network -e mobile hide
quiet notifications -e visible false

passed=0
for mode in light dark; do
  maestro test .maestro/steps/month-of-data.yaml
  adb shell pm grant io.github.jaekts.openfitness android.permission.POST_NOTIFICATIONS
  adb shell cmd uimode night "$([ "$mode" = dark ] && echo yes || echo no)"
  sleep 3
  maestro test --debug-output "$pictures/debug-$mode" --flatten-debug-output docs/pictures/pages.yaml || passed=$?
  # Maestro has a folder of its own for these. The ones called step-... are of what went wrong.
  find "$pictures/debug-$mode" -name '*.png' ! -name 'step-*' -exec cp {} "$pictures/raw/$mode/" \;
done
python3 docs/pictures/frame.py "$pictures"
exit "$passed"
