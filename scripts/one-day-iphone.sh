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

# A made-up file from the Strong app in the Files app, under "On My iPhone", for the test to import
files=$(xcrun simctl get_app_container "$phone" com.apple.DocumentsApp groups |
  grep 'FileProvider\.LocalStorage' | cut -f 2)
mkdir -p "$files/File Provider Storage"
cp tests/fixtures/strong.csv "$files/File Provider Storage/"

passed=0
run() {
  (cd "$results" && maestro --device "$phone" test --debug-output "debug-$1" --flatten-debug-output "$tests/$1.yaml") ||
    passed=$?
}
run one-day
run packaged-food

# A month of data, in the place of what's there
for test in progress your-own-way bring-your-data-iphone; do
  xcrun simctl terminate "$phone" io.github.jaekts.openfitness || true
  folder=$(xcrun simctl get_app_container "$phone" io.github.jaekts.openfitness data)/Documents/SQLite
  rm -f "$folder"/user.db*
  cp openfitness-demo.db "$folder/user.db"
  run "$test"
done

xcrun simctl ui "$phone" appearance dark
sleep 3
xcrun simctl io "$phone" screenshot "$results/69-dark-mode.png"
xcrun simctl ui "$phone" appearance light

run rest-timer-iphone # last, because it ends with the phone locked

echo "What the app's log says:"
xcrun simctl spawn "$phone" log show --last 30m --style compact \
  --predicate 'process == "OpenFitness" OR process == "RestWidget"' > "$results/phone-log.txt" || true
grep -iE 'error|fault|exception|crash' "$results/phone-log.txt" | grep -viE 'nw_|CFNetwork|boringssl|xctest' | tail -40 || echo "nothing unusual"
exit "$passed"
