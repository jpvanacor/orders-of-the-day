#!/bin/sh
# Runs the checks: the schedule logic (Node), the app in a browser (Playwright), the notification code (plain Java).
set -e
cd "$(dirname "$0")/.."
export TZ=America/Sao_Paulo
OUT=${OUT:-$(mktemp -d)}
export OUT
J=android/app/src/main/java/io/github/jpvanacor/orders

echo "== schedule logic"
node tests/schedule.test.js
node tests/flow.test.js
node tests/events.test.js
node tests/tune.test.js
node tests/curfew.test.js
node tests/sync.test.js
node tests/chunks.test.js

echo "== the app in a browser"
python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
for t in flow live done backup plan events stillup tune desk history apps city curfew office sync rounds; do
  echo "-- $t"
  node tests/ui/$t.js | grep -v "^  ok" || true
done

echo "== notification logic in plain Java"
START=$(node -e "console.log(new Date('2026-12-01T07:51:00-03:00').getTime())")
mkdir -p "$OUT/sim" "$OUT/now"
javac -nowarn -proc:none -d "$OUT/sim" $J/LiveSchedule.java tests/android/LiveSim.java
java -cp "$OUT/sim" io.github.jpvanacor.orders.LiveSim "$OUT/live-data.txt" "$START"
javac -nowarn -proc:none -d "$OUT/now" $(find tests/android/fake -name "*.java") $J/LiveSchedule.java $J/LiveNow.java $J/LiveReceiver.java tests/android/LiveNowSim.java
java -cp "$OUT/now" io.github.jpvanacor.orders.LiveNowSim "$OUT/live-data.txt" "$START"
mkdir -p "$OUT/up"
javac -nowarn -proc:none -d "$OUT/up" $(find tests/android/fake -name "*.java") $J/StillUp.java $J/StillUpReceiver.java $J/WakeDodge.java tests/android/StillUpSim.java
java -cp "$OUT/up" io.github.jpvanacor.orders.StillUpSim
mkdir -p "$OUT/dodge"
javac -nowarn -proc:none -d "$OUT/dodge" $J/WakeDodge.java tests/android/DodgeSim.java
java -cp "$OUT/dodge" io.github.jpvanacor.orders.DodgeSim
mkdir -p "$OUT/plan"
javac -nowarn -proc:none -d "$OUT/plan" $(find tests/android/fake -name "*.java") $J/PlanProvider.java tests/android/PlanSim.java
java -cp "$OUT/plan" io.github.jpvanacor.orders.PlanSim

if [ -n "$ANDROID_JAR" ]; then
  echo "== every Android source compiles against the Android API"
  mkdir -p "$OUT/compile"
  javac -nowarn -Xlint:-options -proc:none -d "$OUT/compile" -cp "$ANDROID_JAR" $(find tests/android/stubs -name "*.java") $J/*.java
  echo "compiled"
fi
echo "== done"
