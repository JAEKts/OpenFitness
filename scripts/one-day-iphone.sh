#!/usr/bin/env bash
# The same as one-day.sh, on a virtual iPhone. It needs a Mac with Xcode, Maestro and jq.
#
#   bash scripts/one-day-iphone.sh OpenFitness.app results
set -euo pipefail

app=$1
results=$2
tests=$PWD/.maestro

mkdir -p "$results"

# The newest one with a Dynamic Island that this Mac has
phone=$(xcrun simctl list devices available --json |
  jq -er '[.devices | to_entries | sort_by(.key)[] | .value[] | select(.name | test("^iPhone \\d+ Pro$"))] | last | .udid')
xcrun simctl boot "$phone" || true # it may be on already
xcrun simctl bootstatus "$phone" -b
xcrun simctl status_bar "$phone" override --time 9:41 --batteryLevel 100 --batteryState charged
xcrun simctl install "$phone" "$app"

passed=0
run() {
  (cd "$results" && maestro --device "$phone" test --debug-output "debug-$1" --flatten-debug-output "$tests/$1.yaml") ||
    passed=$?
}
run one-day
run packaged-food
run rest-timer-iphone

# The rest is over after two minutes. With the phone locked, that's up to iOS.
sleep 125
xcrun simctl io "$phone" screenshot "$results/67-rest-over.png"

# A month of data, in the place of what's there
for test in progress your-own-way; do
  xcrun simctl terminate "$phone" app.openfitness || true
  folder=$(xcrun simctl get_app_container "$phone" app.openfitness data)/Documents/SQLite
  rm -f "$folder"/user.db*
  cp openfitness-demo.db "$folder/user.db"
  run "$test"
done

xcrun simctl ui "$phone" appearance dark
sleep 3
xcrun simctl io "$phone" screenshot "$results/68-dark-mode.png"

echo "What the app's log says:"
xcrun simctl spawn "$phone" log show --last 30m --style compact \
  --predicate 'process == "OpenFitness" OR process == "RestWidget"' > "$results/phone-log.txt" || true
grep -iE 'error|fault|exception|crash' "$results/phone-log.txt" | grep -viE 'nw_|CFNetwork|boringssl' | tail -40 || echo "nothing unusual"
exit "$passed"
