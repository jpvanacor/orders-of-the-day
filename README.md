# Orders of the Day

Time-block app for João's weekly routine: what to do right now with a countdown and checklist, today's timeline, and this month's recurring chores.

- Web app: https://jpvanacor.github.io/orders-of-the-day/
- Android app (notifications at the start of every block): https://github.com/jpvanacor/orders-of-the-day/releases/latest/download/orders-of-the-day.apk

## Phone and PC

The web app can stay open in a window on a computer (Plan → Settings → Alerts on this computer turns on a notification
for each new order and a countdown in the window's title). To make the phone and the computer show the same thing,
each of them is connected, in Plan → Settings → Phone and PC, to one private GitHub repository of the user:

- The app keeps one file there, `orders-data.json`: every tick, the work timer, focus sessions, cups of water, day
  marks, events, office days, tuning, the weekly history and the wake ladder, each with the time it was last changed.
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
