package io.github.jpvanacor.orders;

import android.app.Notification;
import android.content.Context;
import android.content.FakePrefs;
import android.content.Intent;
import java.nio.file.Files;
import java.nio.file.Paths;

/**
 * Runs the real LiveNow and LiveReceiver against a small fake of Android, with a clock the test moves.
 * The fake notification manager applies Android's rule for sounds as documented: no sound for an update flagged
 * "only alert once", none for a group child whose alerts go to the summary.
 */
public class LiveNowSim {
    static int fails = 0, checks = 0;
    static void ok(boolean c, String m) { checks++; if (!c) { fails++; System.out.println("  FAIL " + m); } }
    static final long MIN = 60000L;
    static Context c;
    static int logAt = 0;
    static String since() { StringBuilder sb = new StringBuilder(); for (; logAt < c.nm.log.size(); logAt++) { if (sb.length() > 0) sb.append("; "); sb.append(c.nm.log.get(logAt)); } return sb.toString(); }
    static Notification live() { return c.nm.shown.get(LiveNow.NOTIF_ID); }
    static Notification warn() { return c.nm.shown.get(LiveNow.NOTIF_WARN); }
    static void at(long t) { LiveNow.clockOverride = t; }
    static void alarm() { new LiveReceiver().onReceive(c, new Intent(c, LiveReceiver.class).setAction(LiveNow.ACTION_TICK)); }
    static void pressDone() { Notification n = live(); new LiveReceiver().onReceive(c, n.actions.get(0).intent.intent); }
    static FakePrefs prefs() { return (FakePrefs) c.getSharedPreferences(LiveNow.PREFS, 0); }

    public static void main(String[] a) throws Exception {
        long t0 = 1_800_000_000_000L;
        String study = "B|" + t0 + "|" + (t0 + 60 * MIN) + "|#1E5BD0|%s|Study|09:00–10:00 · Phone in the drawer.|Next: 10:00 Work|2026-12-01/study\n";
        String rest = "B|" + (t0 + 60 * MIN) + "|" + (t0 + 120 * MIN) + "|#46515E||Work|10:00–11:00 · From home.|Next: 11:00 Wind down|2026-12-01/work1\n"
            + "B|" + (t0 + 120 * MIN) + "|" + (t0 + 135 * MIN) + "|#0B6F78|a|Wind down|x|Next: 11:15 Read in bed|2026-12-01/wind\n"
            + "B|" + (t0 + 135 * MIN) + "|" + (t0 + 150 * MIN) + "|#6E42B8|q|Read in bed|y|Next: 11:30 Sleep|2026-12-01/bed\n"
            + "B|" + (t0 + 150 * MIN) + "|" + (t0 + 600 * MIN) + "|#3B4196|qh|Sleep|z|Next: 19:00 Wake up|2026-12-01/sleep\n"
            + "B|" + (t0 + 600 * MIN) + "|" + (t0 + 620 * MIN) + "|#0B6F78|a|Wake up|w||2026-12-02/wake\n"
            + "W|" + (t0 + 55 * MIN) + "|" + (t0 + 60 * MIN) + "|In 5 min: Work|Time to wrap up: Study\n";
        String plan = String.format(study, "a") + rest, planDone = String.format(study, "ad") + rest;

        // ---- switched off: nothing shows, no alarm
        c = new Context();
        at(t0 - 10 * MIN);
        LiveNow.save(c, false, plan);
        LiveNow.tick(c, false);
        ok(c.nm.shown.isEmpty() && c.am.pi == null, "off: no notification and no alarm");

        // ---- before the first block: nothing to show yet, alarm at its start
        LiveNow.save(c, true, plan);
        LiveNow.tick(c, false);
        ok(live() == null && c.am.at == t0 && c.am.exact, "on, before the plan: nothing shown, exact alarm at the first block");

        // ---- the block starts: the alarm fires
        at(t0);
        alarm();
        Notification n = live();
        ok(n != null && "Study".equals(n.title) && since().equals("RING 7301 Study"), "block start: Study is posted with a sound");
        ok("live".equals(n.channel) && c.nm.channels.containsKey("live") && !c.nm.channels.get("live").badge && c.nm.channels.containsKey("headsup"), "its own channel exists, without the icon dot; the heads-up channel too");
        ok(n.ongoing && n.chronometer && n.countDown && n.when == t0 + 60 * MIN && !n.autoCancel, "ongoing, counting down to the end of the block");
        ok(n.text.startsWith("09:00–10:00") && n.bigText.endsWith("\nNext: 10:00 Work"), "text and what comes next");
        ok(n.actions.size() == 1 && "Done".contentEquals(n.actions.get(0).title) && "2026-12-01/study".equals(n.actions.get(0).intent.intent.getStringExtra("ref")), "one Done button, carrying the block's name");
        ok(c.am.at == t0 + 55 * MIN && c.am.exact, "next alarm: the heads-up");

        // ---- the app refreshes a second later: nothing is posted again
        at(t0 + 1000);
        LiveNow.tick(c, false);
        ok(since().isEmpty(), "same block again: not posted twice");

        // ---- Done pressed on the notification
        at(t0 + 10 * MIN);
        int before = LivePlugin.presses;
        pressDone();
        n = live();
        ok(since().equals("quiet 7301 Study · done") && n.actions.isEmpty() && n.when == t0 + 60 * MIN, "Done: the block shows as done, silently, and the button is gone");
        ok(LivePlugin.presses == before + 1, "the open app is told");
        ok(("2026-12-01/study|" + (t0 + 10 * MIN)).equals(prefs().getString("pending", "")), "the press waits for the app, with its time");
        // pressing an old button twice changes nothing more
        new LiveReceiver().onReceive(c, new Intent(c, LiveReceiver.class).setAction(LiveNow.ACTION_DONE).putExtra("ref", "2026-12-01/study"));
        ok(since().isEmpty() && prefs().getString("pending", "").split("\n").length == 1, "a second press on the same block is ignored");
        new LiveReceiver().onReceive(c, new Intent(c, LiveReceiver.class).setAction(LiveNow.ACTION_DONE));
        ok(since().isEmpty(), "a press without a name is ignored");

        // ---- the app collects the press; the block stays done until the app's own plan says so
        String got = LiveNow.takeDone(c);
        ok(got.equals("2026-12-01/study|" + (t0 + 10 * MIN)) && prefs().getString("pending", "").isEmpty() && LiveNow.takeDone(c).isEmpty(), "the app collects it once");
        LiveNow.tick(c, false);
        ok(since().isEmpty() && live().title.equals("Study · done"), "still shown as done while the app works");
        LiveNow.save(c, true, planDone);
        LiveNow.tick(c, false);
        ok(since().isEmpty() && live().title.equals("Study · done") && prefs().getString("doneRefs", "").isEmpty(), "the app's plan confirms it: nothing to repost, and the plan's own mark takes over");

        // ---- unticked in the app: the button comes back, silently
        LiveNow.save(c, true, plan);
        LiveNow.tick(c, false);
        ok(since().equals("quiet 7301 Study") && live().actions.size() == 1, "unticked in the app: Study again, with its button, no sound");

        // ---- swiped away by the user, then the app refreshes mid-block: it returns without a sound
        c.nm.shown.remove(LiveNow.NOTIF_ID);
        at(t0 + 20 * MIN);
        LiveNow.tick(c, false);
        ok(since().equals("quiet 7301 Study") && live() != null, "swiped away: it comes back silently at the next refresh");

        // ---- the test button rings it now
        ok(LiveNow.ring(c) && since().equals("RING 7301 Study"), "the test button rings it");

        // ---- heads-up
        at(t0 + 55 * MIN);
        alarm();
        Notification w = warn();
        ok(since().equals("RING 7302 In 5 min: Work") && w != null && "headsup".equals(w.channel) && w.timeoutAfter == 5 * MIN && w.autoCancel && w.group == null, "heads-up: its own short-lived notification, gone by itself after 5 minutes");
        ok(live().title.equals("Study") && c.am.at == t0 + 60 * MIN, "the live notification is untouched; next alarm at the block start");
        at(t0 + 56 * MIN);
        LiveNow.tick(c, false);
        ok(since().isEmpty(), "heads-up not repeated");

        // ---- next block: rings once, heads-up cleared, no button for a block without a checklist
        at(t0 + 60 * MIN + 400);
        alarm();
        ok(since().equals("RING 7301 Work; cancel 7302") && live().actions.isEmpty() && warn() == null, "next block: Work rings, the heads-up is cleared, no Done button");
        ok(c.am.at == t0 + 120 * MIN, "next alarm at the next block (no heads-up was planned)");

        // ---- alarm 10 minutes late (dozing) still rings; a quiet block does not; asleep nothing shows
        at(t0 + 130 * MIN);
        alarm();
        ok(since().equals("RING 7301 Wind down") && live().actions.size() == 1, "an alarm 10 minutes late still rings for the block");
        at(t0 + 135 * MIN);
        alarm();
        ok(since().equals("quiet 7301 Read in bed"), "Read in bed replaces it without a sound");
        at(t0 + 150 * MIN);
        alarm();
        ok(since().equals("cancel 7301") && live() == null && c.am.at == t0 + 600 * MIN, "asleep: the notification is removed, alarm at the wake block");
        at(t0 + 300 * MIN);
        LiveNow.tick(c, false);
        ok(since().isEmpty() && live() == null, "a refresh in the night shows nothing");
        at(t0 + 600 * MIN);
        alarm();
        ok(since().equals("RING 7301 Wake up"), "morning: Wake up rings");
        at(t0 + 620 * MIN);
        alarm();
        ok(since().equals("cancel 7301") && c.am.pi == null, "plan over: removed, no alarm left");

        // ---- exact alarms not allowed: the closest kind is used instead of failing
        c = new Context(); logAt = 0;
        c.am.allowExact = false;
        at(t0 + MIN);
        LiveNow.save(c, true, plan);
        LiveNow.tick(c, false);
        ok(live() != null && since().equals("RING 7301 Study") && c.am.at == t0 + 55 * MIN && !c.am.exact, "without exact alarms: shown, and an inexact alarm is set");

        // ---- opened long after a block started and never announced: shown without a sound
        c = new Context(); logAt = 0;
        at(t0 + 30 * MIN);
        LiveNow.save(c, true, plan);
        LiveNow.tick(c, false);
        ok(since().equals("quiet 7301 Study"), "first plan arriving mid-block: shown silently");

        // ---- switching off removes everything
        LiveNow.save(c, false, "");
        LiveNow.tick(c, false);
        ok(c.nm.shown.isEmpty() && c.am.pi == null, "switched off: notification and alarm removed");

        // ---- a broken plan or a broken phone never throws
        c = new Context(); logAt = 0;
        LiveNow.save(c, true, "B|oops\n\u0000\nW||||\nB|1|2");
        LiveNow.tick(c, true);
        ok(c.nm.shown.isEmpty(), "a damaged plan shows nothing and does not crash");
        LiveNow.done(c, null); LiveNow.done(c, ""); LiveNow.ring(c);
        ok(true, "odd calls are harmless");

        // ---- a full day of the real plan from the web app, through the real receiver
        if (a.length > 1) {
            String data = new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8");
            long start = Long.parseLong(a[1]);
            c = new Context(); logAt = 0;
            at(start);
            LiveNow.save(c, true, data);
            LiveNow.tick(c, false);
            int rings = 0, dones = 0, alarms = 0;
            since();
            while (c.am.pi != null && alarms < 3000) {
                at(c.am.at);
                alarm();
                alarms++;
                String s = since();
                for (String part : s.split("; ")) if (part.startsWith("RING ")) rings++;
                ok(s.split("RING 7301", -1).length <= 2, "one block ring per alarm at most: " + s);
                // press Done on every block that offers it, then let the app collect and confirm
                Notification ln = live();
                if (ln != null && !ln.actions.isEmpty()) { at(c.am.at > 0 ? LiveNow.clockOverride + 1000 : LiveNow.clockOverride); pressDone(); dones++; ok(live().actions.isEmpty() && live().title.endsWith(" · done"), "Done marks " + ln.title); since(); }
            }
            LiveSchedule.Plan real = LiveSchedule.parse(data);
            int expect = real.warns.size(), withList = 0;
            for (LiveSchedule.Block b : real.blocks) { if (b.start > start && !b.quiet && !b.hide) expect++; if (b.start > start && b.action && !b.hide) withList++; }
            ok(rings == expect, "a week of the real plan: " + rings + " sounds = every block start and heads-up (" + expect + ")");
            ok(dones == withList, "Done was offered and worked on every block with a checklist: " + dones + " of " + withList);
            ok(prefs().getString("pending", "").split("\n").length == 40, "the waiting list stays bounded (40 presses)");
        }
        System.out.println(checks + " checks, " + fails + " fails");
        if (fails > 0) System.exit(1);
    }
}
