# Checks

These are the checks run before each release. Nothing here ships in the app.

- `schedule.test.js`, `flow.test.js`, `events.test.js`, `tune.test.js`, `curfew.test.js`: the day plans, from the logic
  inside `index.html`. Two years of days at every wake-ladder level, every possible end of the work timer, random
  one-off events on every day, every kind of day at the extremes of the tuning panel, and the hours handed to Curfew
  (the phone blocker) for two years of days with random marks, events, tuning and timer ends.
- `ui/`: the app in a headless browser, with a clock the test moves and the Android plugins mocked
  (the timer scenario, the live notification's plan, the Done button, the backup, the Plan tab and its week score,
  one-off events, the still-up check, the tuning panel, desk mode, the weekly history, the open buttons, the week's city on the focus page,
  the hours handed to Curfew, the gym as a day-by-day pick on office days).
- `android/LiveSim.java`: the live notification's schedule logic in plain Java, over a real week of the plan.
- `android/LiveNowSim.java`: the real notification code (`LiveNow`, `LiveReceiver`) against a small fake of Android
  in `android/fake/`, with a clock the test moves.
- `android/StillUpSim.java`: the real still-up check (`StillUp`, `StillUpReceiver`) against the same fake: the question,
  the tap, the ring when there is none, and every way out.
- `android/PlanSim.java`: the real `PlanProvider` against the same fake: the hours are kept, Curfew is told, and only
  Curfew gets them back.
- `android/stubs/`: just enough of Capacitor to compile every Java file against an `android.jar`.

Run everything with `sh tests/run.sh`. It needs Node, a JDK and Playwright (`npm i -g playwright`).
Set `ANDROID_JAR=/path/to/android.jar` to also compile the Android sources against the Android API.

What these checks cannot show: how anything looks, sounds or behaves on a real phone.
