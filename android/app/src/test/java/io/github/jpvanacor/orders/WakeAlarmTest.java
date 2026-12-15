package io.github.jpvanacor.orders;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.AlarmManager;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.SystemClock;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAlarmManager;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;
import java.util.regex.Pattern;

/**
 * The wake alarm on a simulated phone (Robolectric: Android's own code, running on the JVM). The real receiver,
 * alarm and ringing service run here; what is simulated is the phone around them: its clock, its alarm clock list,
 * its restarts.
 *
 * The alarm is simple on purpose: it rings, the code stops it, and that is the end of the morning. Nothing asks
 * afterwards whether you are still up, and nothing comes back after the phone was turned off. These tests hold it
 * to that.
 *
 * It runs with the build, and without the Android build tools through tests/android/robo/run.sh.
 * The app's own package is instrumented so that its code reads the simulated clock.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 36, instrumentedPackages = {"io.github.jpvanacor.orders"})
public class WakeAlarmTest {
    private static final long SEC = 1000L;
    private static final long MIN = 60 * SEC;
    private static final long HOUR = 60 * MIN;
    private static final long DAY = 24 * HOUR;
    /** Tuesday 1 December 2026, 06:45 in Sao Paulo: the wake time. */
    private static final long WAKE = 1796118300000L;
    private static final String DAY1 = "2026-12-01";

    private Application app;
    private TimeZone zoneBefore;
    private long now;

    @Before
    public void aPhoneOnTheEveningBefore() {
        zoneBefore = TimeZone.getDefault();
        TimeZone.setDefault(TimeZone.getTimeZone("America/Sao_Paulo"));
        app = RuntimeEnvironment.getApplication();
        // The app's classes outlive one test: start each from nothing.
        WakeAlarmService.workRinging = false;
        at(WAKE - 9 * HOUR);
        // What the page hands over: the alarm on, three mornings.
        WakeAlarm.save(app, true, false, new long[] { WAKE, WAKE + DAY, WAKE + 2 * DAY });
        assertEquals("the alarm clock is set for the wake time", WAKE, alarmFor(WakeAlarm.ACTION_FIRE));
        drain();
    }

    @After
    public void restore() {
        TimeZone.setDefault(zoneBefore);
    }

    // ---- the phone ----

    /** The phone's clock. It only goes forward. */
    private void at(long t) {
        assertTrue(t >= now);
        now = t;
        assertTrue(SystemClock.setCurrentTimeMillis(t));
    }

    private void deliver(Intent i) {
        new WakeAlarmReceiver().onReceive(app, i);
    }

    private AlarmManager alarms() {
        return (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
    }

    /** Every alarm clock the app has set, as "ACTION at minutes-from-the-wake-time". */
    private List<String> allAlarms() {
        List<String> out = new ArrayList<>();
        for (ShadowAlarmManager.ScheduledAlarm a : Shadows.shadowOf(alarms()).getScheduledAlarms()) {
            Intent i = Shadows.shadowOf(a.operation).getSavedIntent();
            out.add((i == null ? "?" : String.valueOf(i.getAction()).replaceAll("^.*\\.", "")) + " at " + (a.triggerAtTime - WAKE) / MIN);
        }
        return out;
    }

    /** When the alarm clock for this action is set, or -1. */
    private long alarmFor(String action) {
        for (ShadowAlarmManager.ScheduledAlarm a : Shadows.shadowOf(alarms()).getScheduledAlarms()) {
            Intent i = Shadows.shadowOf(a.operation).getSavedIntent();
            if (i != null && action.equals(i.getAction())) {
                return a.triggerAtTime;
            }
        }
        return -1;
    }

    /** The services asked for since the last look, as "WakeAlarmService wake" or "WakeAlarmService work test". */
    private List<String> drain() {
        List<String> out = new ArrayList<>();
        Intent i;
        while ((i = Shadows.shadowOf(app).getNextStartedService()) != null) {
            String name = i.getComponent() == null ? "?" : i.getComponent().getShortClassName().replaceAll("^.*\\.", "");
            out.add(name + " " + i.getStringExtra(WakeAlarm.EXTRA_KIND) + (i.getBooleanExtra(WakeAlarm.EXTRA_TEST, false) ? " test" : ""));
        }
        return out;
    }

    private Intent fire(boolean test) {
        return new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_FIRE).putExtra(WakeAlarm.EXTRA_TEST, test);
    }

    /** The alarm clock fires and the ringing service starts, as on the phone. */
    private ServiceController<WakeAlarmService> ring(Intent fire) {
        deliver(fire);
        Intent asked = Shadows.shadowOf(app).getNextStartedService();
        assertNotNull("the ringing service is asked for", asked);
        assertEquals(WakeAlarmService.class.getName(), asked.getComponent().getClassName());
        ServiceController<WakeAlarmService> svc = Robolectric.buildService(WakeAlarmService.class, asked).create().startCommand(0, 1);
        assertTrue(WakeAlarm.isRinging(app));
        return svc;
    }

    private ServiceController<WakeAlarmService> wakeAlarmRings() {
        at(WAKE);
        return ring(fire(false));
    }

    /** The alarm is stopped on its screen: what AlarmActivity.stopAlarm does. how: scan or sentence. */
    private void stop(ServiceController<WakeAlarmService> svc, String how) {
        WakeAlarm.logWake(app, how);
        svc.destroy();
        WakeAlarm.markRinging(app, false, false);
        assertFalse(WakeAlarm.isRinging(app));
    }

    /**
     * The phone is turned off: the app dies where it stands. Nothing of it runs any more, its alarm clocks and
     * notifications are gone, and what it had saved stays.
     */
    private void powerOff(ServiceController<WakeAlarmService> svc) throws Exception {
        if (svc != null) {
            Field h = WakeAlarmService.class.getDeclaredField("handler");
            h.setAccessible(true);
            ((Handler) h.get(svc.get())).removeCallbacksAndMessages(null);
        }
        WakeAlarmService.workRinging = false;
        for (ShadowAlarmManager.ScheduledAlarm a : new ArrayList<>(Shadows.shadowOf(alarms()).getScheduledAlarms())) {
            alarms().cancel(a.operation);
        }
        assertTrue(Shadows.shadowOf(alarms()).getScheduledAlarms().isEmpty());
        notifications().cancelAll();
        drain();
    }

    /** The phone is turned on and unlocked: Android tells the app. */
    private void powerOn(long t) {
        at(t);
        deliver(new Intent(Intent.ACTION_BOOT_COMPLETED));
    }

    private NotificationManager notifications() {
        return (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    /** What the notifications now shown say, one "title / text" each. */
    private List<String> shown() {
        List<String> out = new ArrayList<>();
        for (Notification x : Shadows.shadowOf(notifications()).getAllNotifications()) {
            out.add(x.extras.getCharSequence(Notification.EXTRA_TITLE) + " / " + x.extras.getCharSequence(Notification.EXTRA_TEXT));
        }
        return out;
    }

    /** How many of the notifications now shown speak of these words (a regular expression, any case). */
    private int shownAbout(String words) {
        int n = 0;
        for (String s : shown()) {
            if (Pattern.compile(words, Pattern.CASE_INSENSITIVE).matcher(s).find()) n++;
        }
        return n;
    }

    private String wakeLog() {
        return WakeAlarm.wakeLog(app);
    }

    /** Exactly one alarm clock is set: the wake alarm of that morning. */
    private void onlyTheWakeAlarmIsSet(String when, long morning) {
        List<String> all = allAlarms();
        assertEquals(when + ": one alarm clock is set, the next wake alarm, and nothing else: " + all, 1, all.size());
        assertEquals(when + ": " + all, morning, alarmFor(WakeAlarm.ACTION_FIRE));
    }

    // ---- it rings, the code stops it ----

    @Test
    public void itRingsAtTheWakeTimeAndTheScanStopsIt() {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        assertEquals("nothing is written while it rings", "", wakeLog());
        onlyTheWakeAlarmIsSet("while it rings", WAKE + DAY);
        at(WAKE + 4 * MIN);
        stop(svc, "scan");
        assertEquals("the morning has one line: when it rang, when it stopped, and how",
            DAY1 + "|" + WAKE + "|" + (WAKE + 4 * MIN) + "|scan", wakeLog());
        assertTrue("no other service was asked for", drain().isEmpty());
        onlyTheWakeAlarmIsSet("after the scan", WAKE + DAY);
    }

    @Test
    public void afterTheScanNothingAsksAnythingAndNothingRingsAgain() {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 2 * MIN);
        stop(svc, "scan");
        List<String> shown = shown();
        String log = wakeLog();
        // Ten minutes later, thirteen minutes later, hours later: the phone stays quiet, whatever the user does.
        for (long later : new long[] { 10 * MIN, 13 * MIN, 30 * MIN, HOUR, 3 * HOUR }) {
            at(WAKE + 2 * MIN + later);
            Shadows.shadowOf(app.getMainLooper()).idle();
            assertTrue("no ringing " + later / MIN + " minutes after the scan", drain().isEmpty());
            assertFalse(WakeAlarm.isRinging(app));
            assertEquals("no new notification " + later / MIN + " minutes after the scan", shown, shown());
            assertEquals("nothing asks whether you are still up", 0, shownAbout("still up|still-up"));
            assertEquals("the morning's line is not touched again", log, wakeLog());
            onlyTheWakeAlarmIsSet(later / MIN + " minutes after the scan", WAKE + DAY);
        }
    }

    @Test
    public void theSentenceEndsItTheSameWay() {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 6 * MIN);
        stop(svc, "sentence");
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 6 * MIN) + "|sentence", wakeLog());
        onlyTheWakeAlarmIsSet("after the sentence", WAKE + DAY);
    }

    @Test
    public void onAPracticeMorningTheStopButtonEndsIt() {
        WakeAlarm.save(app, true, true, new long[] { WAKE, WAKE + DAY });
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + MIN);
        deliver(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_STOP));
        svc.destroy();
        assertFalse(WakeAlarm.isRinging(app));
        assertEquals("the practice stop is written as that", DAY1 + "|" + WAKE + "|" + (WAKE + MIN) + "|practice", wakeLog());
        onlyTheWakeAlarmIsSet("after the practice stop", WAKE + DAY);
    }

    @Test
    public void withoutPracticeTheStopButtonDoesNotEndTheWakeAlarm() {
        wakeAlarmRings();
        at(WAKE + MIN);
        deliver(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_STOP));
        assertTrue("it still rings: only the code (or the sentence) stops it", WakeAlarm.isRinging(app));
        assertEquals("", wakeLog());
    }

    // ---- the phone is turned off ----

    @Test
    public void turnedOffOnTheAlarmNothingComesBackWhenThePhoneIsOnAgain() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + MIN);
        powerOff(svc);
        powerOn(WAKE + 20 * MIN);
        Shadows.shadowOf(app.getMainLooper()).idle();
        List<String> rung = drain();
        assertTrue("nothing rings when the phone is back: " + rung, rung.isEmpty());
        assertEquals("no notification speaks of the morning: " + shown(), 0, shownAbout("alarm|miss|phone was|still up"));
        assertEquals("the morning leaves no line: it is neither a win nor a miss", "", wakeLog());
        onlyTheWakeAlarmIsSet("after the phone is back", WAKE + DAY);
        // And nothing is waiting to ring a little later either.
        at(WAKE + 21 * MIN);
        Shadows.shadowOf(app.getMainLooper()).idle();
        assertTrue(drain().isEmpty());
        // Opening the app changes nothing: there is nothing left for it to pick up.
        assertEquals("", wakeLog());
    }

    @Test
    public void offThroughTheWakeTimeTheNextAlarmIsTomorrows() throws Exception {
        at(WAKE - 7 * HOUR);
        powerOff(null);
        powerOn(WAKE + 45 * MIN);
        List<String> rung = drain();
        assertTrue("an alarm that was due while the phone was off does not ring late: " + rung, rung.isEmpty());
        assertEquals("", wakeLog());
        assertEquals("no notification speaks of it: " + shown(), 0, shownAbout("alarm|miss|phone was"));
        onlyTheWakeAlarmIsSet("after the phone is back", WAKE + DAY);
    }

    @Test
    public void aRestartInTheNightSetsTheSameAlarmAgain() throws Exception {
        at(WAKE - 5 * HOUR);
        powerOff(null);
        assertEquals("off: no alarm clock", -1, alarmFor(WakeAlarm.ACTION_FIRE));
        powerOn(WAKE - 5 * HOUR + 2 * MIN);
        onlyTheWakeAlarmIsSet("on again", WAKE);
        assertTrue(drain().isEmpty());
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 3 * MIN);
        stop(svc, "scan");
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 3 * MIN) + "|scan", wakeLog());
    }

    @Test
    public void anUpdateOrAClockChangeOnlySetsTheAlarmAgain() {
        for (String action : new String[] { Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED }) {
            deliver(new Intent(action));
            onlyTheWakeAlarmIsSet(action, WAKE);
            assertTrue(action + ": nothing rings", drain().isEmpty());
            assertEquals("", wakeLog());
        }
    }

    // ---- what does not count ----

    @Test
    public void aTestAlarmLeavesNoLine() {
        at(WAKE - 8 * HOUR);
        ServiceController<WakeAlarmService> svc = ring(fire(true));
        at(WAKE - 8 * HOUR + 20 * SEC);
        stop(svc, "scan");
        assertEquals("a test is not a morning", "", wakeLog());
        assertEquals("and the real alarm is still set", WAKE, alarmFor(WakeAlarm.ACTION_FIRE));
    }

    @Test
    public void switchedOffItDoesNotRing() {
        WakeAlarm.save(app, false, false, new long[] { WAKE, WAKE + DAY });
        assertEquals("no alarm clock", -1, alarmFor(WakeAlarm.ACTION_FIRE));
        at(WAKE);
        deliver(fire(false));
        assertNull("a late firing of the old alarm clock rings nothing", Shadows.shadowOf(app).getNextStartedService());
        assertEquals("", wakeLog());
    }
}
