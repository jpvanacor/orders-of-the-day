package io.github.jpvanacor.orders;

import android.app.Notification;
import android.content.Context;
import android.content.FakePrefs;
import android.content.Intent;

/**
 * Runs the real StillUp and StillUpReceiver against the small fake of Android, with a clock the test moves:
 * the question ten minutes after the alarm is stopped, the tap, the ring when there is none, and every way out.
 */
public class StillUpSim {
    static int fails = 0, checks = 0;
    static void ok(boolean c, String m) { checks++; if (!c) { fails++; System.out.println("  FAIL " + m); } }
    static final long MIN = 60000L, SEC = 1000L, ASK = 7402, OK = 7403, DUE = 7404;
    static Context c;
    static long t;
    static void at(long v) { t = v; StillUp.clockOverride = v; }
    static void fire(String action) { new StillUpReceiver().onReceive(c, new Intent(c, StillUpReceiver.class).setAction(action)); }
    static Notification q() { return c.nm.shown.get(StillUp.NOTIF_ID); }
    static Long due(long req) { return c.am.due.get((int) req); }
    static FakePrefs prefs() { return (FakePrefs) c.getSharedPreferences(StillUp.PREFS, 0); }
    static String log() { return StillUp.log(c); }
    static void fresh() { c = new Context(); WakeAlarm.rings.clear(); }
    /** The alarm rang at `ring`, was stopped now; then time passes to the question. */
    static void stopThenAsk(boolean test, boolean again, long ring) {
        StillUp.alarmStopped(c, test, again, ring);
        at(t + (test ? StillUp.TEST_DELAY_MS : StillUp.DELAY_MS));
        fire(StillUp.ACTION_ASK);
    }

    public static void main(String[] a) {
        // Tuesday 1 December 2026, 06:45 in Sao Paulo
        final long ring = 1796118300000L;
        final String day = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date(ring));

        // ---- switched off (the default): stopping the alarm starts nothing
        fresh(); at(ring + 4 * MIN);
        ok(StillUp.comingIn(c, false, false, ring).isEmpty(), "off: the alarm screen announces nothing");
        StillUp.alarmStopped(c, false, false, ring);
        ok(c.am.due.isEmpty() && StillUp.state(c).isEmpty(), "off: no alarm is set");

        // ---- on: the question comes 10 minutes after the stop, the answer has 3 minutes
        StillUp.setEnabled(c, true);
        ok("10 minutes".equals(StillUp.comingIn(c, false, false, ring)), "on: the alarm screen says a check comes in 10 minutes");
        StillUp.alarmStopped(c, false, false, ring);
        long stop = t;
        ok("wait".equals(StillUp.state(c)) && due(ASK) != null && due(ASK) == stop + 10 * MIN && c.am.clocks == 1 && due(DUE) == null, "stopped at +4: the question is set as an alarm clock for 10 minutes later");
        ok(q() == null && StillUp.askAt(c) == stop + 10 * MIN, "nothing on screen while waiting; the app can see when it comes");
        ok(!StillUp.confirm(c) && "wait".equals(StillUp.state(c)), "there is nothing to answer before the question");
        at(stop + 10 * MIN); fire(StillUp.ACTION_ASK);
        Notification n = q();
        ok(n != null && "Still up?".equals(n.title) && n.text.startsWith("Tap here by ") && n.text.endsWith(", or the alarm rings again.") && "stillup".equals(n.channel), "the question: " + (n == null ? "missing" : n.title + " " + n.text));
        ok(c.nm.log.get(c.nm.log.size() - 1).startsWith("RING " + StillUp.NOTIF_ID) && c.nm.channels.containsKey("stillup") && !c.nm.channels.get("stillup").badge, "it makes a sound, on its own channel");
        ok(n.ongoing && n.chronometer && n.countDown && n.when == t + 3 * MIN && n.actions.size() == 1 && "I'm up".contentEquals(n.actions.get(0).title), "it counts down the 3 minutes and has an \"I'm up\" button");
        ok(StillUp.ACTION_OK.equals(n.contentIntent.intent.getAction()) && StillUp.ACTION_OK.equals(n.actions.get(0).intent.intent.getAction()) && StillUp.ACTION_OK.equals(n.deleteIntent.intent.getAction()), "a tap, the button and a swipe all answer it");
        ok("ask".equals(StillUp.state(c)) && due(DUE) != null && due(DUE) == t + 3 * MIN && StillUp.dueAt(c) == t + 3 * MIN, "the end of the window is set as an alarm clock too");
        // the tap
        at(t + 1 * MIN); fire(StillUp.ACTION_OK);
        ok(q() == null && c.am.due.isEmpty() && StillUp.state(c).isEmpty() && WakeAlarm.rings.isEmpty(), "tapped: the question is gone, no alarm is left, nothing rings");
        ok(log().equals(day + "|" + (stop + 10 * MIN) + "|" + t + "|ok"), "the log has the answer: " + log());
        at(t + 2 * MIN); fire(StillUp.ACTION_DUE); fire(StillUp.ACTION_OK);
        ok(WakeAlarm.rings.isEmpty() && log().split(";").length == 1, "a late \"time is up\" or a second tap changes nothing");

        // ---- no answer: the alarm rings again, and the morning asks once more after that ring is stopped
        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        stopThenAsk(false, false, ring);
        long asked = t;
        at(t + 3 * MIN - 5 * SEC); fire(StillUp.ACTION_DUE);
        ok(WakeAlarm.rings.isEmpty() && q() != null, "\"time is up\" arriving early is ignored");
        at(asked + 3 * MIN); fire(StillUp.ACTION_DUE);
        ok(WakeAlarm.rings.size() == 1 && "real".equals(WakeAlarm.rings.get(0)) && q() == null && c.am.due.isEmpty() && StillUp.state(c).isEmpty(), "no tap in 3 minutes: the alarm rings again, the question is taken down");
        ok(log().equals(day + "|" + asked + "|" + t + "|miss"), "the log has the miss: " + log());
        fire(StillUp.ACTION_OK);
        ok(log().split(";").length == 1, "a tap after time is up counts for nothing");
        // the second ring is stopped two minutes later
        at(t + 2 * MIN);
        ok("10 minutes".equals(StillUp.comingIn(c, false, true, t - 2 * MIN)), "the second alarm screen announces one more check");
        stopThenAsk(false, true, t - 2 * MIN);
        ok(q() != null && prefs().getInt("asked", 0) == 2, "one more question after the second ring");
        at(t + 3 * MIN); fire(StillUp.ACTION_DUE);
        ok(WakeAlarm.rings.size() == 2 && log().split(";").length == 2 && log().startsWith(day + "|") && log().split(";")[0].endsWith("|miss"), "missed again: it rings a third time, the log has two misses, newest first");
        at(t + 1 * MIN);
        ok(StillUp.comingIn(c, false, true, t).isEmpty(), "the third alarm screen announces nothing more");
        StillUp.alarmStopped(c, false, true, t - 1 * MIN);
        ok(c.am.due.isEmpty() && StillUp.state(c).isEmpty(), "two questions a morning at most: nothing is set after the third stop");
        // the next morning starts counting again
        at(ring + 24 * 60 * MIN + 3 * MIN);
        StillUp.alarmStopped(c, false, false, ring + 24 * 60 * MIN);
        ok("wait".equals(StillUp.state(c)) && prefs().getInt("asked", 0) == 1, "a new morning asks again");

        // ---- a test alarm: 20 seconds and 20 seconds, once, and no trace in the log
        fresh(); StillUp.setEnabled(c, true); at(ring + 5 * 60 * MIN);
        ok("20 seconds".equals(StillUp.comingIn(c, true, false, t)), "test: the alarm screen says 20 seconds");
        StillUp.alarmStopped(c, true, false, t);
        ok(due(ASK) == t + 20 * SEC, "test: the question is due 20 seconds after the stop");
        at(t + 20 * SEC); fire(StillUp.ACTION_ASK);
        n = q();
        ok(n != null && "Still up? (test)".equals(n.title) && n.text.contains("20 seconds") && due(DUE) == t + 20 * SEC, "test: the question says it is a test and gives 20 seconds");
        at(t + 20 * SEC); fire(StillUp.ACTION_DUE);
        ok(WakeAlarm.rings.size() == 1 && "test".equals(WakeAlarm.rings.get(0)) && log().isEmpty(), "test: no tap, the test alarm rings again, the log stays empty");
        ok(StillUp.comingIn(c, true, true, t).isEmpty(), "test: the second screen announces nothing");
        StillUp.alarmStopped(c, true, true, t);
        ok(c.am.due.isEmpty(), "test: it asks only once");
        StillUp.alarmStopped(c, true, false, t);
        at(t + 20 * SEC); fire(StillUp.ACTION_ASK); fire(StillUp.ACTION_OK);
        ok(q() == null && WakeAlarm.rings.size() == 1 && log().isEmpty(), "test: a tap ends it, still nothing in the log");
        // a real morning after a test is not short of questions
        at(ring + 24 * 60 * MIN);
        ok("10 minutes".equals(StillUp.comingIn(c, false, false, t)), "a test does not use up the morning's questions");

        // ---- the question can't be shown: it must not lead to a ring
        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        c.nm.enabled = false;
        stopThenAsk(false, false, ring);
        ok(q() == null && c.am.due.isEmpty() && StillUp.state(c).isEmpty(), "notifications off: no question, and no alarm for its end");
        at(t + 3 * MIN); fire(StillUp.ACTION_DUE);
        ok(WakeAlarm.rings.isEmpty() && log().isEmpty(), "notifications off: nothing rings, nothing is logged");
        c.nm.enabled = true;
        at(ring + 24 * 60 * MIN + 4 * MIN);
        stopThenAsk(false, false, ring + 24 * 60 * MIN);
        ok(q() != null, "(with notifications back on, the question shows)");
        fire(StillUp.ACTION_OK);
        c.nm.channels.get("stillup").blocked = true;
        at(ring + 48 * 60 * MIN + 4 * MIN);
        stopThenAsk(false, false, ring + 48 * 60 * MIN);
        at(t + 3 * MIN); fire(StillUp.ACTION_DUE);
        ok(q() == null && WakeAlarm.rings.isEmpty(), "its channel switched off in Android: no question, no ring");

        // ---- exact alarms not allowed: the closest thing the system permits, and no crash
        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        c.am.allowExact = false;
        StillUp.alarmStopped(c, false, false, ring);
        ok(due(ASK) != null && due(ASK) == t + 10 * MIN && !c.am.exact && c.am.clocks == 0, "without exact alarms the question is still set");

        // ---- switched off while waiting, and while asking
        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        StillUp.alarmStopped(c, false, false, ring);
        StillUp.setEnabled(c, false);
        ok(c.am.due.isEmpty() && StillUp.state(c).isEmpty(), "switched off while waiting: the question is dropped");
        at(t + 10 * MIN); fire(StillUp.ACTION_ASK);
        ok(q() == null, "and it does not come back");
        StillUp.setEnabled(c, true);
        at(ring + 24 * 60 * MIN + 4 * MIN);
        stopThenAsk(false, false, ring + 24 * 60 * MIN);
        StillUp.setEnabled(c, false);
        at(t + 3 * MIN); fire(StillUp.ACTION_DUE);
        ok(q() == null && WakeAlarm.rings.isEmpty() && c.am.due.isEmpty(), "switched off while asking: the question goes, nothing rings");

        // ---- a new alarm from the clock drops whatever was pending (WakeAlarm.fresh calls clear)
        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        stopThenAsk(false, false, ring);
        StillUp.clear(c);
        ok(q() == null && c.am.due.isEmpty() && prefs().getInt("asked", 0) == 1, "clear takes the question down and keeps the morning's count");

        // ---- after a reboot or a clock change
        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        StillUp.alarmStopped(c, false, false, ring);
        c.am.due.clear(); c.am.sent.clear();
        at(t + 2 * MIN); StillUp.rearm(c);
        ok(due(ASK) != null && due(ASK) == ring + 14 * MIN, "restart while waiting: the question is set again for the same minute");
        c.am.due.clear();
        at(ring + 30 * MIN); StillUp.rearm(c);
        ok(c.am.due.isEmpty() && StillUp.state(c).isEmpty(), "restart after the question was due: it is dropped, not asked late");
        at(ring + 24 * 60 * MIN + 4 * MIN);
        stopThenAsk(false, false, ring + 24 * 60 * MIN);
        long d2 = StillUp.dueAt(c);
        c.am.due.clear(); c.nm.shown.clear();
        at(t + 1 * MIN); StillUp.rearm(c);
        ok(q() != null && due(DUE) != null && due(DUE) == d2, "restart while asking: the question and its end are put back");
        c.am.due.clear();
        at(d2 + 5 * MIN); StillUp.rearm(c);
        ok(q() == null && WakeAlarm.rings.isEmpty() && StillUp.state(c).isEmpty(), "restart after its window: dropped without a ring");
        StillUp.rearm(c);
        ok(c.am.due.isEmpty(), "with nothing pending, a restart sets nothing");

        // ---- the phone was turned off and is on again: a question that came due meanwhile counts as not answered
        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        ok(!StillUp.afterPowerOn(c) && c.am.due.isEmpty() && log().isEmpty(), "phone off and on with nothing pending: nothing");
        StillUp.alarmStopped(c, false, false, ring);
        c.am.due.clear(); c.am.sent.clear();
        at(t + 2 * MIN);
        ok(!StillUp.afterPowerOn(c) && due(ASK) != null && due(ASK) == ring + 14 * MIN && log().isEmpty(), "off and back before the question: it is set again for the same minute");
        c.am.due.clear();
        at(ring + 15 * MIN);
        ok(!StillUp.afterPowerOn(c) && q() != null && "ask".equals(StillUp.state(c)) && due(DUE) != null && due(DUE) == t + 3 * MIN && log().isEmpty(),
            "back a minute after it was due: it is asked now, with its 3 minutes from now");
        fire(StillUp.ACTION_OK);
        ok(log().endsWith("|ok") && q() == null, "and a tap answers it");

        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        StillUp.alarmStopped(c, false, false, ring);
        c.am.due.clear();
        at(ring + 45 * MIN);
        ok(StillUp.afterPowerOn(c), "scanned, phone off, back half an hour after the question was due: the alarm is to ring again");
        ok(log().equals(day + "|" + (ring + 14 * MIN) + "|" + t + "|miss") && StillUp.state(c).isEmpty() && q() == null && c.am.due.isEmpty(), "and the question counts as not answered: " + log());
        ok(WakeAlarm.rings.isEmpty(), "(the ring itself is the wake alarm's to start, a moment after the restart)");
        ok(!StillUp.afterPowerOn(c) && log().split(";").length == 1, "it is counted once");

        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        StillUp.alarmStopped(c, false, false, ring);
        at(ring + 14 * MIN + 3 * MIN + WakeDodge.RESUME_MS);
        ok(!StillUp.afterPowerOn(c) && log().endsWith("|miss"), "back more than 2 hours after: the miss is written, nothing rings");

        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        stopThenAsk(false, false, ring);
        long d3 = StillUp.dueAt(c);
        c.am.due.clear(); c.nm.shown.clear();
        at(d3 - 30 * SEC);
        ok(!StillUp.afterPowerOn(c) && q() != null && due(DUE) != null && due(DUE) == d3 && log().isEmpty(), "off and back while the question is open: it is put back, with the same end");
        c.am.due.clear(); c.nm.shown.clear();
        at(d3 + 10 * MIN);
        ok(StillUp.afterPowerOn(c) && log().endsWith("|miss") && q() == null && StillUp.state(c).isEmpty(), "turned off on the open question, back after its end: not answered, and the alarm is to ring");

        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        StillUp.alarmStopped(c, true, false, t);
        at(t + 10 * MIN);
        ok(!StillUp.afterPowerOn(c) && log().isEmpty() && StillUp.state(c).isEmpty(), "a test question cut short by turning the phone off: no trace, no ring");

        fresh(); StillUp.setEnabled(c, true); at(ring + 4 * MIN);
        StillUp.alarmStopped(c, false, false, ring);
        prefs().edit().putBoolean("enabled", false).apply();
        at(ring + 45 * MIN);
        ok(!StillUp.afterPowerOn(c) && log().isEmpty() && StillUp.state(c).isEmpty(), "with the check switched off, a question left over is only dropped");

        // ---- the log keeps the newest 20
        fresh(); StillUp.setEnabled(c, true);
        for (int i = 0; i < 25; i++) {
            at(ring + i * 24L * 60 * MIN + 4 * MIN);
            stopThenAsk(false, false, ring + i * 24L * 60 * MIN);
            fire(StillUp.ACTION_OK);
        }
        String[] L = log().split(";");
        ok(L.length == 20 && L[0].endsWith("|ok") && L[0].compareTo(L[19]) > 0, "the log keeps the newest 20 answers, newest first (" + L.length + ")");

        System.out.println(checks + " checks, " + fails + " fails");
        if (fails > 0) System.exit(1);
    }
}
