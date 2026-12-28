# Chart

What the `unslop-anything` review reads before it judges this app: what it is for, what is its own look, and what stays.

Stack: one HTML page (plain JavaScript and CSS), packed as an Android app with Capacitor 8
Platforms: Android phone (the app), any browser (GitHub Pages), also used on a computer
Visits: off

## Top tasks
1. See what to do right now, where, and how long is left (Now)
2. Tick what is done; start and stop the work timer, a focus session, a cup of water (Now)
3. See the rest of the day, mark a day, add an event (Day)

## Users and context
One person, who glances at it many times a day: at a table, in the kitchen, on the way. Sometimes it stays open on a computer or on a phone on its charger (desk mode).

## Brand
- Color: every kind of block has its own (`--cat-*` in `index.html`). The sign with the current order is the one large area of color.
- Type: Barlow Condensed, in capitals, for the app's name, the current order, the titles, the tabs and the Done stamp, and only there. Atkinson Hyperlegible, written normally, for every label, button and sentence (`--label`, `--strong`, `--small`). Spline Sans Mono for times, counts and durations.
- Keep: the animations and the sounds. The owner asked for them.
- Style: none

## Accepted
- status-dot, `.wait` on the sound button: the sound waits for the first tap (28 December 2026)
- status-dot, `.trk-k i`: shows only while that timer is running (28 December 2026)
- status-dot, `.chip.has-event`: that day has an event of its own (28 December 2026)

`tests/ui/look.js` holds the app to these rules before every release.
