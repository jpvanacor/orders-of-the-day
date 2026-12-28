# Checks

These are the checks run before each release. Nothing here ships in the app.

- `schedule.test.js`, `flow.test.js`, `events.test.js`, `tune.test.js`, `curfew.test.js`: the day plans, from the logic
  inside `index.html`. Two years of days at every wake-ladder level, every possible end of the work timer, random
  one-off events on every day, every kind of day at the extremes of the tuning panel, and the hours handed to Curfew
  (the phone blocker) for two years of days with random marks, events, tuning and timer ends.
- `chunks.test.js`: the rounds, from the same logic: on fixed days and over two years of days (with timer ends,
  tuned values and random events), the size of every round, the breaks, the numbering, that a work round is a plain
  division with nothing to tick, the places, and that a place given by the user never moves a block.
- `sync.test.js`: the rules of the phone and PC sharing, from the same logic: what is shared and what stays on a
  device, what a change writes, which of two versions wins, the shared file, and 300 random histories of changes on
  three devices whose clocks disagree, checked against the winner of every unit worked out a second way.
- `ui/`: the app in a headless browser, with a clock the test moves and the Android plugins mocked
  (the timer scenario, the live notification's plan, the Done button, the backup, the Plan tab and its week score,
  one-off events, the wake alarm's settings and its ladder, the tuning panel, desk mode, the weekly history, the open buttons, the week's city on the focus page,
  the hours handed to Curfew, the gym as a day-by-day pick on office days, and the rounds: a plain round with its
  place, its break, its alerts, and the Places settings).
  `ui/look.js` holds the few rules of the look on every screen, light and dark: capitals only in the condensed face,
  no text strung together with middle dots, a dot only where it says something, text at 4.5:1 or more, bars that move
  without a new layout, small buttons that take a tap just past their edge, and nothing cut on a small phone or with
  very large text.
  `ui/sync.js` runs a simulated phone and a simulated PC against `ui/github.js`, a stand-in for GitHub's file API
  (it answers the way the real API answered read-only calls on 7 Dec 2026, and the way its documentation describes
  uploads): connecting, changes in both directions, two uploads at once, no connection, a PC that slept through the
  night, a token that stops working, a replaced shared copy, the week's history, and the alerts of the web page.
- `android/LiveSim.java`: the live notification's schedule logic in plain Java, over a real week of the plan.
- `android/LiveNowSim.java`: the real notification code (`LiveNow`, `LiveReceiver`) against a small fake of Android
  in `android/fake/`, with a clock the test moves.
- `android/app/src/test/.../WakeAlarmTest.java` (in the Android project): the real wake alarm, its receiver and its
  ringing service on a simulated phone ([Robolectric](https://robolectric.org), which runs Android's own code on the
  JVM). The alarm is simple on purpose, and the test holds it to that: it rings, the code stops it, nothing asks
  afterwards whether you are still up, and nothing comes back after the phone was turned off. The build runs it
  before every release. `android/robo/run.sh` runs the same test without the Android build tools.
- `android/PlanSim.java`: the real `PlanProvider` against the same fake: the hours are kept, Curfew is told, and only
  Curfew gets them back.
- `android/stubs/`: just enough of Capacitor to compile every Java file against an `android.jar`.

Run everything with `sh tests/run.sh`. It needs Node, a JDK and Playwright (`npm i -g playwright`).
Set `ANDROID_JAR=/path/to/android.jar` to also compile the Android sources against the Android API.

What these checks cannot show: how anything looks, sounds or behaves on a real phone or a real computer, and how
the real GitHub answers an upload (the checks talk to a stand-in).
