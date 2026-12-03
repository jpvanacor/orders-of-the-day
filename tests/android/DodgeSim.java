package io.github.jpvanacor.orders;

import java.util.Arrays;
import java.util.List;

/**
 * The rules for a phone that was turned off on the wake alarm (WakeDodge), in plain Java: which mornings count as a
 * miss when the phone is on again, when the alarm rings again, and what becomes of a still-up question.
 * Run with TZ=America/Sao_Paulo (tests/run.sh sets it).
 */
public class DodgeSim {
    static int fails = 0, checks = 0;
    static void ok(boolean c, String m) { checks++; if (!c) { fails++; System.out.println("  FAIL " + m); } }
    static final long SEC = 1000L, MIN = 60000L, HOUR = 60 * MIN, DAY = 24 * HOUR;
    /** Tuesday 1 December 2026, 06:45:00 in Sao Paulo: the wake time. The alarm starts ringing two seconds later. */
    static final long WAKE = 1796118300000L, RING = WAKE + 2 * SEC;
    static final String TIMES = WAKE + "," + (WAKE + DAY) + "," + (WAKE + 2 * DAY);

    static String line(long start, long stop, String how) { return WakeDodge.day(start) + "|" + start + "|" + stop + "|" + how; }
    static String show(WakeDodge.Wake w) { return w.missed + (w.ring ? " ring" : " quiet"); }
    static List<Long> list(Long... v) { return Arrays.asList(v); }

    public static void main(String[] a) {
        ok("2026-12-01".equals(WakeDodge.day(WAKE)), "the clock of this run is Sao Paulo's: " + WakeDodge.day(WAKE));
        WakeDodge.Wake w;

        // ---- nothing was cut short
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, "", WAKE - 8 * HOUR);
        ok(w.missed.isEmpty() && !w.ring, "a restart in the night, before the alarm: nothing: " + show(w));
        w = WakeDodge.wake(true, false, false, false, false, RING, TIMES, line(RING, RING + 4 * MIN, "scan"), WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "the code was scanned, then the phone restarted: nothing: " + show(w));
        w = WakeDodge.wake(true, false, false, false, false, RING, TIMES, line(RING, RING + 60 * MIN, "timeout"), WAKE + 90 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "it rang its hour out, then a restart: nothing more: " + show(w));

        // ---- turned off while it rang
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, "", WAKE + 10 * MIN);
        ok(w.missed.equals(list(RING)) && w.ring, "turned off on the alarm, back 10 minutes later: a miss, and it rings again: " + show(w));
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, "", RING + WakeDodge.RESUME_MS - 1);
        ok(w.missed.equals(list(RING)) && w.ring, "back just inside 2 hours: it rings again");
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, "", RING + WakeDodge.RESUME_MS);
        ok(w.missed.equals(list(RING)) && !w.ring, "back at 2 hours: the miss stays, nothing rings: " + show(w));
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, "", WAKE + 6 * HOUR);
        ok(w.missed.equals(list(RING)) && !w.ring, "back at lunch: the miss stays, nothing rings");
        w = WakeDodge.wake(false, true, false, false, false, RING, "", "", WAKE + 10 * MIN);
        ok(w.missed.equals(list(RING)) && !w.ring, "the alarm was switched off since: the miss is still written, nothing rings: " + show(w));

        // ---- the ring that was cut short was not the morning's first
        w = WakeDodge.wake(true, true, false, false, true, WAKE + 20 * MIN, TIMES, line(RING, RING + 3 * MIN, "scan"), WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && w.ring, "turned off on the ring after a missed still-up check: no second line, but it rings again: " + show(w));
        w = WakeDodge.wake(true, true, false, false, true, WAKE + 20 * MIN, TIMES, line(RING, WAKE + 15 * MIN, "off"), WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && w.ring, "turned off again on the alarm that came back: still one line, and it comes back again: " + show(w));
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, line(RING, RING + 3 * MIN, "scan"), WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && w.ring, "a morning that has its line keeps it");
        // An alarm late in the evening whose come-back ring falls after midnight: that ring is still not a morning of its own.
        long late = WAKE + 17 * HOUR;
        w = WakeDodge.wake(true, true, false, false, true, late + 20 * MIN, String.valueOf(late), line(late, late + 3 * MIN, "scan"), late + 30 * MIN);
        ok(w.missed.isEmpty() && w.ring, "a come-back ring after midnight gets no line for the new day: " + show(w));

        // ---- a test alarm, and the work timer's alarm, are just over
        w = WakeDodge.wake(true, true, true, false, false, WAKE + 13 * HOUR, TIMES, line(RING, RING + 3 * MIN, "scan"), WAKE + 13 * HOUR + 5 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "turned off on a test alarm: nothing: " + show(w));
        w = WakeDodge.wake(true, true, false, true, false, WAKE + 12 * HOUR, TIMES, line(RING, RING + 3 * MIN, "scan"), WAKE + 12 * HOUR + 5 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "turned off on the work timer's alarm: nothing: " + show(w));

        // ---- off before the alarm was due
        w = WakeDodge.wake(true, false, false, false, false, RING - DAY, TIMES, line(RING - DAY, RING - DAY + 3 * MIN, "scan"), WAKE + 30 * MIN);
        ok(w.missed.equals(list(WAKE)) && w.ring, "off since last night, back 30 minutes after the wake time: a miss, and it rings: " + show(w));
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, "", WAKE + 1);
        ok(w.missed.equals(list(WAKE)) && w.ring, "back a moment after the wake time: the alarm that could not ring is rung");
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, "", WAKE - 1);
        ok(w.missed.isEmpty() && !w.ring, "back a moment before it: nothing, the alarm is simply set again");
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, "", WAKE + 3 * HOUR);
        ok(w.missed.equals(list(WAKE)) && !w.ring, "back 3 hours after: a miss, nothing rings");
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, "", WAKE + WakeDodge.OLD_MS - 1);
        ok(w.missed.equals(list(WAKE)) && !w.ring, "back that evening: still that morning's miss");
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, "", WAKE + WakeDodge.OLD_MS);
        ok(w.missed.isEmpty() && !w.ring, "back 20 hours after: it is left alone: " + show(w));
        w = WakeDodge.wake(false, false, false, false, false, 0, TIMES, "", WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "with the alarm switched off, a wake time that passed is nothing");
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, line(WAKE, WAKE + 5 * MIN, "sentence"), WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "the day has its line (the alarm rang and was stopped): nothing was dodged");

        // ---- several mornings
        w = WakeDodge.wake(true, false, false, false, false, 0, TIMES, "", WAKE + DAY + 20 * MIN);
        ok(w.missed.equals(list(WAKE + DAY)) && w.ring, "off for a day and a half: only the newest morning counts: " + show(w));
        w = WakeDodge.wake(true, false, false, false, false, 0, (WAKE + 45 * MIN) + "," + WAKE + "," + (WAKE + 20 * MIN), "", WAKE + HOUR);
        ok(w.missed.equals(list(WAKE + 45 * MIN)) && w.ring, "of several wake times that passed, the newest is the one: " + show(w));
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, "", WAKE + DAY + 20 * MIN);
        ok(w.missed.equals(list(RING, WAKE + DAY)) && w.ring, "turned off on Tuesday's alarm and back on Wednesday after the wake time: both mornings, and it rings: " + show(w));
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, "", WAKE + DAY - HOUR);
        ok(w.missed.equals(list(RING)) && !w.ring, "turned off on Tuesday's alarm and back before Wednesday's: Tuesday's miss only: " + show(w));

        // ---- one morning is one line
        w = WakeDodge.wake(true, true, false, false, false, RING, TIMES, "", WAKE + 10 * MIN);
        ok(w.missed.size() == 1, "the alarm that was ringing and the wake time it rang for are the same morning");
        w = WakeDodge.wake(true, true, false, false, false, WAKE - 30 * SEC, TIMES, "", WAKE + 10 * MIN);
        ok(w.missed.size() == 1 && w.missed.get(0) == WAKE - 30 * SEC, "also when the clocks disagree by a little: " + show(w));

        // ---- odd input
        w = WakeDodge.wake(true, false, false, false, false, 0, "", "", WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "no wake times: nothing");
        w = WakeDodge.wake(true, false, false, false, false, 0, null, null, WAKE + 30 * MIN);
        ok(w.missed.isEmpty() && !w.ring, "nothing saved yet: nothing");
        w = WakeDodge.wake(true, false, false, false, false, 0, "x,, ," + WAKE + ",12x", ";;bad|line;", WAKE + 30 * MIN);
        ok(w.missed.equals(list(WAKE)) && w.ring, "damaged entries are skipped: " + show(w));
        w = WakeDodge.wake(true, true, false, false, false, WAKE + 5 * HOUR, TIMES, "", WAKE + 30 * MIN);
        ok(w.missed.equals(list(WAKE)) && w.ring, "a ringing mark from the future (the clock was changed) is not believed: " + show(w));
        w = WakeDodge.wake(true, true, false, false, false, 0, TIMES, "", WAKE - HOUR);
        ok(w.missed.isEmpty() && !w.ring, "a ringing mark with no start: nothing");

        // ---- the wake log
        String log = line(RING, RING + 4 * MIN, "scan") + ";" + line(RING - DAY, RING - DAY + 70 * MIN, "timeout");
        ok(WakeDodge.logged(log, WAKE) && WakeDodge.logged(log, WAKE + 17 * HOUR) && WakeDodge.logged(log, WAKE - DAY), "a day with a line is found at any hour of it");
        ok(!WakeDodge.logged(log, WAKE + DAY) && !WakeDodge.logged(log, WAKE - 2 * DAY) && !WakeDodge.logged("", WAKE) && !WakeDodge.logged(null, WAKE), "a day without one is not");
        ok(!WakeDodge.logged(log, WAKE + 17 * HOUR + 16 * MIN), "midnight ends the day: 00:01 is the next one");

        // ---- the still-up question
        long ask = WAKE + 14 * MIN, win = 3 * MIN;
        ok(WakeDodge.CHECK_NONE.equals(WakeDodge.check("", 0, 0, ask, win)), "nothing pending: nothing");
        ok(WakeDodge.CHECK_KEEP.equals(WakeDodge.check("wait", ask, 0, ask - 1, win)), "back before the question: it stays set");
        ok(WakeDodge.CHECK_ASK.equals(WakeDodge.check("wait", ask, 0, ask, win)), "back the moment it was due: it is asked now");
        ok(WakeDodge.CHECK_ASK.equals(WakeDodge.check("wait", ask, 0, ask + win, win)), "back inside its 3 minutes: asked now");
        ok(WakeDodge.CHECK_MISS.equals(WakeDodge.check("wait", ask, 0, ask + win + 1, win)), "back after its 3 minutes: not answered");
        ok(WakeDodge.CHECK_KEEP.equals(WakeDodge.check("ask", ask, ask + win, ask + win - 1, win)), "the question was open and still is: it stays");
        ok(WakeDodge.CHECK_MISS.equals(WakeDodge.check("ask", ask, ask + win, ask + win, win)), "the question was open and its time ran out with the phone off: not answered");
        ok(WakeDodge.CHECK_NONE.equals(WakeDodge.check("other", ask, ask + win, ask, win)) && WakeDodge.CHECK_NONE.equals(WakeDodge.check(null, ask, ask + win, ask, win)), "an unknown state: nothing");
        ok(WakeDodge.ringsAfterCheck(ask + win, ask + win + 30 * MIN) && WakeDodge.ringsAfterCheck(ask + win, ask + win + WakeDodge.RESUME_MS - 1), "missed with the phone off, back within 2 hours: the alarm rings again");
        ok(!WakeDodge.ringsAfterCheck(ask + win, ask + win + WakeDodge.RESUME_MS), "back later: the miss stays, nothing rings");

        System.out.println(fails == 0 ? "power-off rules: " + checks + " checks passed" : "power-off rules: " + fails + " of " + checks + " checks FAILED");
        if (fails > 0) System.exit(1);
    }
}
