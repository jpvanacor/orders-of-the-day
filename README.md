# Orders of the Day

Time-block app for João's weekly routine: what to do right now with a countdown and checklist, today's timeline, and this month's recurring chores.

- Web app: https://jpvanacor.github.io/orders-of-the-day/
- Android app (notifications at the start of every block): https://github.com/jpvanacor/orders-of-the-day/releases/latest/download/orders-of-the-day.apk

## Rounds and places

No stretch of work or study is one long block. The plan cuts it into rounds of an hour or less, each with its time,
its place and one thing to do:

- Work: rounds of an hour from the start of each stretch. The first round of the working day is always the day's
  prazos in SIM and eproc. Every other round is named by the user when it starts (which expediente, what gets
  delivered), on the Now tab or ahead of time in the Day list. The last 10 minutes of a round are a break, with its own
  alert; the last round before lunch and before the end of work has none. When the work timer moves the end of work,
  only the last round moves.
- Study: the first study block of the day opens with the true or false cards (20 to 30 minutes), then the document in
  even rounds of an hour or less. A study block under 40 minutes stays one block.
- Dinner is a block of its own every day, and the weekly reset is two blocks (cooking, then the review). Free time is
  left open.
- Places: work, study and meals show where they happen (Plan → Settings → Places). "Where" on the Now tab moves work
  and study somewhere else for the rest of that working day.

Curfew still receives each stretch of work or study as one piece (`curfewLines` in `index.html`), exactly as before
the rounds.

## Phone and PC

The web app can stay open in a window on a computer (Plan → Settings → Alerts on this computer turns on a notification
for each new order and a countdown in the window's title). To make the phone and the computer show the same thing,
each of them is connected, in Plan → Settings → Phone and PC, to one private GitHub repository of the user:

- The app keeps one file there, `orders-data.json`: every tick, the work timer, focus sessions, cups of water, day
  marks, events, the names given to work rounds, the places, office days, tuning, the weekly history and the wake ladder, each with the time it was last changed.
  A device's own switches (sound, screen, notifications) are not in it.
- Each device holds the repository's name and a fine-grained token limited to that repository (Contents: read and
  write). The token is stored on that device only: it is in no backup file, in no shared file and not in this repository.
- An exchange happens a few seconds after a change, when the app comes to the front, and every 30 seconds while it is
  open. Nothing is exchanged while the app is closed, so the phone learns what was done on the computer when Orders is
  next opened on the phone.
- When both devices changed different things, both changes are kept; for the same thing, the later change made by a
  person wins. The rules are next to `syncStamp` in `index.html`.

## How versions work

`index.html` is the whole app. GitHub Pages publishes it about a minute after each push, and the Android workflow builds a new APK from the same file and attaches it to a release named after `APP_VERSION`. Raising `APP_VERSION` makes the Android app show a "new version" bar with a download button. Every earlier version stays in the commit and release history.

The Android signing key (`android/app/orders-release.p12`) is kept in the repository so each build can update the previous install. Only install APKs from this repository's releases.
