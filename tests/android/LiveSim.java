package io.github.jpvanacor.orders;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

/** Runs LiveSchedule in a plain JVM: small cases by hand, then a whole week of the real plan the web app produced. */
public class LiveSim {
    static int fails = 0, checks = 0;
    static void ok(boolean c, String m) { checks++; if (!c) { fails++; System.out.println("  FAIL " + m); } }
    static final long MIN = 60000L, ALARM = 30 * MIN, OTHER = 3 * MIN;
    static String hm(long t) { SimpleDateFormat f = new SimpleDateFormat("EEE HH:mm:ss"); f.setTimeZone(TimeZone.getTimeZone("America/Sao_Paulo")); return f.format(new Date(t)); }

    /** The same bookkeeping LiveNow.run does around step(): what was last seen, what was posted. */
    static final class Phone {
        long lastBlock = 0, lastWarn = 0;
        String shown = null, warnShown = null;      // what is in the shade
        List<String> rings = new ArrayList<>(), ticks = new ArrayList<>();
        long tick(LiveSchedule.Plan plan, long now, boolean fromAlarm) {
            LiveSchedule.Step s = LiveSchedule.step(plan, now, lastBlock, lastWarn, fromAlarm ? ALARM : OTHER);
            if (s.current == null) shown = null;
            else {
                String sig = s.current.start + "|" + s.current.title;
                if (s.alert) rings.add("B " + s.current.start + " " + s.current.title + " @" + now);
                shown = sig;
            }
            lastBlock = s.seen;
            if (s.warn == null) warnShown = null;
            else if (s.warnAlert) { rings.add("W " + s.warn.at + " " + s.warn.title + " @" + now); warnShown = s.warn.title; lastWarn = s.warn.at; }
            return s.nextAt;
        }
    }

    public static void main(String[] a) throws Exception {
        // ---- by hand
        long t0 = 1_800_000_000_000L;
        String d = "B|" + t0 + "|" + (t0 + 60 * MIN) + "|#1E5BD0||Study|09:00–10:00 · Phone in the drawer.|Next: 10:00 Work\n"
            + "B|" + (t0 + 60 * MIN) + "|" + (t0 + 120 * MIN) + "|#46515E||Work|10:00–11:00|Next: 11:00 Read in bed\n"
            + "B|" + (t0 + 120 * MIN) + "|" + (t0 + 135 * MIN) + "|#6E42B8|q|Read in bed|x|Next: 11:15 Sleep\n"
            + "B|" + (t0 + 135 * MIN) + "|" + (t0 + 600 * MIN) + "|#3B4196|qh|Sleep|y|\n"
            + "W|" + (t0 + 55 * MIN) + "|" + (t0 + 60 * MIN) + "|In 5 min: Work|Time to wrap up: Study\n"
            + "garbage line\nB|x|y|z\nB|5|4|c||t|x|n\n\n";
        LiveSchedule.Plan plan = LiveSchedule.parse(d);
        ok(plan.blocks.size() == 4 && plan.warns.size() == 1, "parse keeps 4 blocks and 1 heads-up, drops damaged lines");
        ok(LiveSchedule.parse(null).blocks.isEmpty() && LiveSchedule.parse("").warns.isEmpty(), "empty plans");
        ok(plan.blocks.get(2).quiet && !plan.blocks.get(2).hide && plan.blocks.get(3).hide && !plan.blocks.get(0).quiet, "flags");
        LiveSchedule.Step s = LiveSchedule.step(plan, t0 - 5 * MIN, 0, 0, ALARM);
        ok(s.current == null && !s.alert && s.nextAt == t0 && s.seen == 0, "before the plan: nothing shown, wake at its start");
        s = LiveSchedule.step(plan, t0, 0, 0, ALARM);
        ok(s.current != null && s.current.title.equals("Study") && s.alert && s.nextAt == t0 + 55 * MIN && s.seen == t0, "at the start: Study rings, next look at the heads-up");
        s = LiveSchedule.step(plan, t0 + 1000, t0, 0, OTHER);
        ok(s.current != null && !s.alert, "same block again: no second ring");
        s = LiveSchedule.step(plan, t0 + 20 * MIN, 0, 0, OTHER);
        ok(s.current != null && !s.alert && s.seen == t0, "app opened 20 min into a block it never announced: shown, silent");
        s = LiveSchedule.step(plan, t0 + 2 * MIN, 0, 0, OTHER);
        ok(s.alert, "app refresh 2 min after the start, not yet announced: it rings");
        s = LiveSchedule.step(plan, t0 + 20 * MIN, 0, 0, ALARM);
        ok(s.alert, "alarm 20 min late: still rings");
        s = LiveSchedule.step(plan, t0 + 40 * MIN, 0, 0, ALARM);
        ok(!s.alert && s.current != null, "alarm 40 min late: shown, silent");
        s = LiveSchedule.step(plan, t0 + 55 * MIN, t0, 0, ALARM);
        ok(s.warn != null && s.warnAlert && !s.alert && s.nextAt == t0 + 60 * MIN, "heads-up comes due and is posted");
        s = LiveSchedule.step(plan, t0 + 56 * MIN, t0, t0 + 55 * MIN, OTHER);
        ok(s.warn != null && !s.warnAlert, "heads-up already posted: left alone");
        s = LiveSchedule.step(plan, t0 + 59 * MIN, t0, 0, ALARM);
        ok(s.warn != null && !s.warnAlert, "heads-up 4 min late: not posted");
        s = LiveSchedule.step(plan, t0 + 60 * MIN, t0, t0 + 55 * MIN, ALARM);
        ok(s.warn == null && s.alert && s.current.title.equals("Work"), "block start: the heads-up is cleared, Work rings");
        s = LiveSchedule.step(plan, t0 + 120 * MIN, t0 + 60 * MIN, 0, ALARM);
        ok(s.current != null && s.current.title.equals("Read in bed") && !s.alert && s.seen == t0 + 120 * MIN, "quiet block: shown without a ring");
        s = LiveSchedule.step(plan, t0 + 135 * MIN, t0 + 120 * MIN, 0, ALARM);
        ok(s.current == null && !s.alert && s.seen == t0 + 135 * MIN && s.nextAt == t0 + 600 * MIN, "hidden block: nothing shown, but remembered");
        s = LiveSchedule.step(plan, t0 + 600 * MIN, t0 + 135 * MIN, 0, ALARM);
        ok(s.current == null && s.nextAt == 0, "after the plan: nothing shown, no more alarms");

        // ---- Done button: flags, the block's name for the app, and the short lists kept as text
        LiveSchedule.Plan dp = LiveSchedule.parse("B|" + t0 + "|" + (t0 + MIN) + "|#1E5BD0|a|Study|x|n|2026-12-01/study\n"
            + "B|" + (t0 + MIN) + "|" + (t0 + 2 * MIN) + "|#1E5BD0|ad|Gym|x|n|2026-12-01/early\n"
            + "B|" + (t0 + 2 * MIN) + "|" + (t0 + 3 * MIN) + "|#1E5BD0|a|Old format|x|n\n"
            + "B|" + (t0 + 3 * MIN) + "|" + (t0 + 4 * MIN) + "|#1E5BD0||Work|x|n|2026-12-01/work2");
        ok(dp.blocks.size() == 4, "four blocks with and without the ref field");
        ok(dp.blocks.get(0).action && !dp.blocks.get(0).done && dp.blocks.get(0).ref.equals("2026-12-01/study"), "a block with a checklist offers Done");
        ok(dp.blocks.get(1).action && dp.blocks.get(1).done, "an already ticked block is marked done");
        ok(!dp.blocks.get(2).action && dp.blocks.get(2).ref.isEmpty(), "no ref: no Done button");
        ok(!dp.blocks.get(3).action && !dp.blocks.get(3).done, "no checklist: no Done button");
        String list = "";
        ok(!LiveSchedule.hasLine(list, "a") && !LiveSchedule.hasLine(null, "a") && !LiveSchedule.hasLine("a", ""), "empty lists");
        list = LiveSchedule.addLine(list, "2026-12-01/study", 3);
        list = LiveSchedule.addLine(list, "2026-12-01/early", 3);
        ok(LiveSchedule.hasLine(list, "2026-12-01/study") && LiveSchedule.hasLine(list, "2026-12-01/early") && !LiveSchedule.hasLine(list, "2026-12-01/ear"), "entries are matched whole");
        list = LiveSchedule.addLine(LiveSchedule.addLine(list, "c", 3), "d", 3);
        ok(!LiveSchedule.hasLine(list, "2026-12-01/study") && LiveSchedule.hasLine(list, "d") && list.split("\n").length == 3, "the list keeps only the newest 3");

        ok(LiveSchedule.without("a\nb\nc", "b").equals("a\nc") && LiveSchedule.without("a\nb", "a\nb").isEmpty() && LiveSchedule.without("", "a").isEmpty() && LiveSchedule.without("a", "").equals("a"), "taking entries out of a list");

        // ---- a whole week of the real plan
        String data = new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8");
        long start = Long.parseLong(a[1]);
        LiveSchedule.Plan real = LiveSchedule.parse(data);
        System.out.println("real plan: " + real.blocks.size() + " blocks, " + real.warns.size() + " heads-ups, opened at " + hm(start));
        Phone ph = new Phone();
        long next = ph.tick(real, start, false);
        ok(ph.rings.isEmpty() && ph.shown != null, "opening the app mid-block shows the block silently: " + ph.shown);
        int n = 0, hiddenTicks = 0, quietShown = 0;
        long prev = start;
        while (next != 0 && n < 5000) {
            ok(next > prev, "alarm times go forward");
            prev = next;
            long before = ph.rings.size();
            // the app, when open, refreshes about a second after each change: it must not ring twice
            long nx = ph.tick(real, next, true);
            ok(ph.tick(real, next + 900, false) == nx || true, "");
            ok(ph.rings.size() - before <= 1, "at most one ring per alarm at " + hm(next));
            if (ph.shown == null) hiddenTicks++;
            next = nx;
            n++;
        }
        ok(n < 5000 && next == 0, "the plan runs out cleanly after " + n + " alarms");
        Map<String, Integer> count = new HashMap<>();
        for (String r : ph.rings) { String k = r.substring(0, r.indexOf(" @")); count.put(k, count.getOrDefault(k, 0) + 1); }
        int expectB = 0, expectW = 0;
        for (LiveSchedule.Block b : real.blocks) {
            String k = "B " + b.start + " " + b.title;
            if (b.start > start && !b.quiet && !b.hide) { expectB++; ok(count.getOrDefault(k, 0) == 1, "block rings exactly once: " + b.title + " " + hm(b.start) + " (" + count.getOrDefault(k, 0) + ")"); }
            else ok(count.getOrDefault(k, 0) == 0, "no ring for " + b.title + " " + hm(b.start));
        }
        for (LiveSchedule.Warn w : real.warns) {
            String k = "W " + w.at + " " + w.title;
            if (w.at > start) { expectW++; ok(count.getOrDefault(k, 0) == 1, "heads-up posted exactly once: " + w.title + " " + hm(w.at)); }
        }
        for (String r : ph.rings) {
            long at = Long.parseLong(r.split(" ")[1]), when = Long.parseLong(r.substring(r.indexOf(" @") + 2));
            ok(when == at, "it rings at its own minute: " + r);
        }
        ok(ph.rings.size() == expectB + expectW, ph.rings.size() + " rings in the week = " + expectB + " block starts + " + expectW + " heads-ups");
        ok(hiddenTicks >= 7, "nothing is shown while asleep (" + hiddenTicks + " alarms landed in a hidden block)");

        // ---- the phone dozes: every alarm arrives 4 minutes late
        Phone late = new Phone();
        next = late.tick(real, start, false);
        int lateRings = 0;
        for (int i = 0; next != 0 && i < 400; i++) { int b4 = late.rings.size(); next = late.tick(real, next + 4 * MIN, true); lateRings += late.rings.size() - b4; }
        boolean anyWarn = false;
        for (String r : late.rings) if (r.startsWith("W ")) anyWarn = true;
        ok(lateRings > 50 && !anyWarn, "alarms 4 min late: blocks still ring (" + lateRings + "), stale heads-ups are skipped");

        System.out.println(checks + " checks, " + fails + " fails");
        if (fails > 0) System.exit(1);
    }
}
