#!/usr/bin/env bash
# Goes through the app with TalkBack, Android's screen reader, and writes down what it says. "steps" logs a set,
# opens and closes things and goes back. The other parts go through pages from top to bottom.
#
#   bash scripts/one-day-aloud.sh app-release.apk results steps|today|logging|settings
#
# It fails when a button has no name, a page doesn't start with its title, or going back leaves you somewhere else on
# the page. The rest is for you to read, in results/what-it-said.txt.
#
# The phone has to be a virtual one with Google's services, because TalkBack comes with those. It takes no notice of
# touches that adb makes up, so the swipes go in where a virtual phone's mouse does. The app's data is cleared first.
set -uo pipefail

app=$1
results=$2
part=$3
root=$PWD
log=$results/log.txt
reader=com.google.android.marvin.talkback
lost=0
mkdir -p "$results"

adb shell settings put global hide_error_dialogs 1
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell settings put secure tts_default_rate 500 # it talks fast, or it couldn't keep up
adb shell pm grant $reader android.permission.POST_NOTIFICATIONS
adb shell pm grant $reader android.permission.READ_PHONE_STATE
adb install -r "$app" || exit 1
until adb push openfitness-demo.db /sdcard/Download/openfitness-demo.db > /dev/null; do sleep 2; done

prepare() { (cd "$results" && maestro test --debug-output "debug-$1" --flatten-debug-output "$root/.maestro/steps/$1.yaml") || exit 1; }
adb shell am start -W -n $reader/com.android.talkback.TalkBackPreferencesActivity > /dev/null
prepare screen-reader
if [ "$part" = steps ]; then prepare running-workout; else prepare month-of-data; fi

adb logcat -G 64M
adb logcat -c
adb logcat -v brief | grep --line-buffered -E 'TalkBackFeedbackProvider|Speaking fragment text|/aloud' > "$log" &
adb shell settings put secure enabled_accessibility_services $reader/$reader.TalkBackService
adb shell settings put secure accessibility_enabled 1

stops() { grep -c 'TalkBackFeedbackProvider.*VIEW_ACCESSIBILITY_FOCUSED' "$log"; }
says() { grep 'TalkBackFeedbackProvider.*VIEW_ACCESSIBILITY_FOCUSED' "$log" | tail -1 | sed -E 's/.*ttsOutput= *(.*) +queueMode.*/\1/'; }
# It says the first thing by itself. A swipe before it's ready would go to the app.
until [ "$(stops)" -gt 0 ] && adb shell dumpsys accessibility | grep -q 'touchExplorationEnabled=true'; do sleep 2; done
sleep 60 # soon after that, it starts over once

note() { adb shell "log -t aloud \"$*\""; }
touch_at() { adb emu event mouse "$1" "$2" 0 "$3" > /dev/null; }
next() {
  for x in 200 330 470 610 750 890; do touch_at $x 1300 1; done
  touch_at 890 1300 0
  sleep 0.9
}
double_tap() {
  note "$(says)"
  for _ in 1 2; do touch_at 540 1300 1 && touch_at 540 1300 0; done
  sleep 4
}
back() { # TalkBack's own gesture for it
  note back
  for y in 900 1020 1140 1260 1380 1500; do touch_at 640 $y 1; done
  for x in 540 440 340 240 140; do touch_at $x 1500 1; done
  touch_at 140 1500 0
  sleep 4
}
open() { adb shell am start -W -a android.intent.action.VIEW -d "'openfitness://$1'" > /dev/null && sleep 5; }

page() { # an address, and how many stops at most
  local first still=0 count
  note "PAGE $1"
  open "$1"
  first=$(says)
  case $first in
    *Heading* | *'Edit box'* | Today* | 'High in '*) ;; # some titles are buttons, to pick something else
    *) note "DOESN'T START WITH ITS TITLE" && lost=1 ;;
  esac
  for _ in $(seq "${2:-80}"); do
    count=$(stops)
    next
    if [ "$(stops)" = "$count" ]; then still=$((still + 1)); else still=0; fi
    # After the last thing on the page, it starts over
    if [ $still = 4 ] || [ "$(says)" = "$first" ]; then return; fi
  done
}
find() { # goes on until it says this
  for _ in $(seq 80); do
    says | grep -qE "$1" && return
    next
  done
  note "NOT FOUND: $1"
  lost=1
}
there_and_back() {
  local place
  place=$(says)
  double_tap
  back
  if [ "$(says)" != "$place" ]; then note "LOST ITS PLACE" && lost=1; fi
}
id() { node --no-warnings -e "console.log(new (require('node:sqlite').DatabaseSync)('openfitness-demo.db').prepare(process.argv[1]).get().id)" "$1"; }

case $part in
  steps)
    note 'PAGE a set'
    find 'Set 1 weight'
    double_tap
    back
    find 'Set 1 done'
    double_tap
    note 'PAGE the rest of an exercise'
    find 'Barbell. options'
    double_tap
    find 'Longer rest'
    double_tap
    find 'Close'
    double_tap
    note 'PAGE the plus on Today'
    open /
    find 'Add to today'
    double_tap
    find '^Add .* of '
    double_tap
    for place in '/settings Units' '/workouts?view=history Yesterday' '/workouts?view=exercises Lat.Pulldown' '/food Greek.yogurt' '/nutrients Fiber' '/progress ^Body.weight'; do
      note "PAGE $place"
      open "${place% *}"
      find "${place#* }"
      there_and_back
    done
    ;;
  today)
    for address in / /nutrients /nutrient/203 /water /check-in /report /weigh-in /measurements '/measure?kind=blood_pressure' /measure-kind /goal-weight /left-out /photos /note; do page "$address"; done
    for address in /progress /chart/{strength,training,food,weight,burn}; do page "$address"; done
    page "/amount?food=$(id "select id from food where kind = 'custom' limit 1")"
    ;;
  logging)
    page /food-form
    # Never two in a row that have the tabs below them, or it stays on the tabs
    for address in /food /pick-foods '/workouts?view=history' /import-recipe '/workouts?view=exercises' /meals /workouts '/add-exercise?holder=template&id=none'; do page "$address" 25; done
    for address in /rich '/foods?of=recipe' /repeats /programs /program /training-week /past-workout /key-lifts; do page "$address"; done
    page "/exercise/$(id "select id from exercise where name = 'Squat (Barbell)'")"
    page "/workout/$(id 'select id from workout order by started_at desc limit 1')"
    ;;
  settings)
    for address in /settings /settings/{today,on-today,workouts,plates,food,progress,reminders,health,appearance,accessibility,units,privacy,data,about} /targets /export /import-food /import-workouts /import-measurements /setup; do page "$address"; done
    ;;
esac

sleep 2
node --no-warnings scripts/one-day-aloud.ts "$log" | tee "$results/what-it-said.txt"
if [ "${PIPESTATUS[0]}" != 0 ] || [ $lost = 1 ]; then exit 1; fi
