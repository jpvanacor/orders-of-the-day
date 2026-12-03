package io.github.jpvanacor.orders;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * What turning the phone off did to the morning, worked out when the phone is on again.
 *
 * The wake alarm ends in one way: the code by the shower, or the sentence. A phone that was turned off while the
 * alarm rang, or that was off when the alarm was due, has not ended it:
 * - that morning counts as a miss on the wake ladder ("off" in the wake log), unless it already has its line;
 * - when the phone is back within RESUME_MS of the alarm, the alarm rings again and stops the usual way.
 * The still-up question is the same: one that came due while the phone was off counts as not answered.
 *
 * No Android classes here, so the rules can be tested on the JVM.
 */
final class WakeDodge {
    /**
     * Back on within this long after the alarm (or the question) and the alarm rings again. Later than that the miss
     * stays, but nothing rings: a phone turned on at lunch is not to go off in the middle of the office.
     */
    static final long RESUME_MS = 2L * 60L * 60L * 1000L;
    /** A wake time further back than this is no longer this morning's: it is left alone. */
    static final long OLD_MS = 20L * 60L * 60L * 1000L;

    /** What a still-up question does when the phone is on again. */
    static final String CHECK_NONE = "none";
    /** It is still ahead (or still open): it is set again as it was. */
    static final String CHECK_KEEP = "keep";
    /** It came due a moment ago, inside its window: it is asked now. */
    static final String CHECK_ASK = "ask";
    /** It came due while the phone was off: not answered. */
    static final String CHECK_MISS = "miss";

    private WakeDodge() {}

    /** What became of the wake alarm. */
    static final class Wake {
        /** The alarms (their start) that get an "off" line in the wake log, oldest first. */
        final List<Long> missed = new ArrayList<>();
        /** The alarm rings again now. */
        boolean ring;
    }

    static String day(long t) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date(t));
    }

    /** True when the wake log already has a line for the day of that moment. */
    static boolean logged(String wakeLog, long t) {
        if (wakeLog == null || wakeLog.isEmpty()) return false;
        String d = day(t) + "|";
        for (String e : wakeLog.split(";")) {
            if (e.startsWith(d)) return true;
        }
        return false;
    }

    /**
     * @param enabled   the wake alarm is switched on
     * @param ringing   an alarm was marked as ringing when the phone went off
     * @param test      that ringing was a test alarm
     * @param work      that ringing was the work timer's alarm
     * @param again     that ringing was not the morning's first (it followed a missed still-up check, or the phone
     *                  going off): the morning has its line already
     * @param ringStart when that ringing started
     * @param times     the wake times the app was given, "t,t,t" in epoch milliseconds
     * @param wakeLog   how the mornings ended so far (WakeAlarm.logWake)
     * @param now       the moment the phone is on again
     */
    static Wake wake(boolean enabled, boolean ringing, boolean test, boolean work, boolean again, long ringStart, String times, String wakeLog, long now) {
        Wake w = new Wake();
        long latest = 0;
        // An alarm that was ringing when the phone went off. A test or the work timer's alarm is just over.
        if (ringing && !test && !work && ringStart > 0 && ringStart <= now) {
            latest = ringStart;
            if (!again && !logged(wakeLog, ringStart)) w.missed.add(ringStart);
        }
        // A wake time that passed with the phone off: the alarm never got to ring. Only the newest one counts.
        if (enabled && times != null && !times.isEmpty()) {
            long due = 0;
            for (String part : times.split(",")) {
                try {
                    long t = Long.parseLong(part.trim());
                    if (t > latest && t <= now && now - t < OLD_MS && t > due) due = t;
                } catch (NumberFormatException ignored) {
                    // skip it
                }
            }
            // A line for that day means the alarm did ring and was dealt with: nothing was dodged.
            if (due > 0 && !logged(wakeLog, due) && !(latest > 0 && day(latest).equals(day(due)))) {
                w.missed.add(due);
                latest = due;
            }
        }
        w.ring = enabled && latest > 0 && now - latest < RESUME_MS;
        return w;
    }

    /**
     * @param state  the still-up check's state: "wait" until its question is due, "ask" while it is open, "" otherwise
     * @param askAt  when the question is (or was) due
     * @param dueAt  when the answer is (or was) due, for an open question
     * @param now    the moment the phone is on again
     * @param window how long a question waits for its answer
     */
    static String check(String state, long askAt, long dueAt, long now, long window) {
        if ("wait".equals(state)) {
            if (askAt > now) return CHECK_KEEP;
            return now - askAt <= window ? CHECK_ASK : CHECK_MISS;
        }
        if ("ask".equals(state)) return dueAt > now ? CHECK_KEEP : CHECK_MISS;
        return CHECK_NONE;
    }

    /** After a question that was missed with the phone off: does the alarm ring again? `end` is when its answer was due. */
    static boolean ringsAfterCheck(long end, long now) {
        return now - end < RESUME_MS;
    }
}
