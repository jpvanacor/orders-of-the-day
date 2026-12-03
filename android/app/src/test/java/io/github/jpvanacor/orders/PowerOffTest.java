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
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.SystemClock;
import android.provider.Settings;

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
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * The wake alarm and a phone that is turned off, on a simulated phone (Robolectric: Android's own code, running on
 * the JVM). The real receiver, alarm, ringing service and still-up check run here; what is simulated is the phone
 * around them: its clock, its alarm clock list, its restarts.
 *
 * It runs with the build, and without the Android build tools through tests/android/robo/run.sh.
 * The app's own package is instrumented so that its code reads the simulated clock.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 36, instrumentedPackages = {"io.github.jpvanacor.orders"})
public class PowerOffTest {
    private static final long SEC = 1000L;
    private static final long MIN = 60 * SEC;
    private static final long HOUR = 60 * MIN;
    private static final long DAY = 24 * HOUR;
    /** Tuesday 1 December 2026, 06:45 in Sao Paulo: the wake time. */
    private static final long WAKE = 1796118300000L;
    private static final String DAY1 = "2026-12-01";

    private Application app;
    private TimeZone zoneBefore;
    private int boots = 7;
    private long now;

    @Before
    public void aPhoneOnTheEveningBefore() {
        zoneBefore = TimeZone.getDefault();
        TimeZone.setDefault(TimeZone.getTimeZone("America/Sao_Paulo"));
        app = RuntimeEnvironment.getApplication();
        // The app's classes outlive one test: start each from nothing.
        WakeAlarmService.running = false;
        WakeAlarmService.workRinging = false;
        StillUp.clockOverride = 0;
        at(WAKE - 9 * HOUR);
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, boots);
        assertTrue("the first look at this start of the phone", WakeAlarm.poweredOn(app, false));
        assertFalse("and it is seen once", WakeAlarm.poweredOn(app, false));
        // What the page hands over: the alarm on, three mornings, the still-up check on.
        WakeAlarm.save(app, true, false, new long[] { WAKE, WAKE + DAY, WAKE + 2 * DAY });
        StillUp.setEnabled(app, true);
        assertEquals(WAKE, alarmFor(WakeAlarm.ACTION_FIRE));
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

    private SharedPreferences prefs() {
        return WakeAlarm.prefs(app);
    }

    private void deliver(Intent i) {
        new WakeAlarmReceiver().onReceive(app, i);
    }

    private AlarmManager alarms() {
        return (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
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

    /** The alarm clock fires and the ringing service starts, as on the phone. */
    private ServiceController<WakeAlarmService> ring(Intent fire) {
        deliver(fire);
        Intent asked = Shadows.shadowOf(app).getNextStartedService();
        assertNotNull("the ringing service is asked for", asked);
        assertEquals(WakeAlarmService.class.getName(), asked.getComponent().getClassName());
        ServiceController<WakeAlarmService> svc = Robolectric.buildService(WakeAlarmService.class, asked).create().startCommand(0, 1);
        assertTrue(WakeAlarmService.running);
        assertTrue(WakeAlarm.isRinging(app));
        return svc;
    }

    private ServiceController<WakeAlarmService> wakeAlarmRings() {
        at(WAKE);
        return ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_FIRE).putExtra(WakeAlarm.EXTRA_TEST, false));
    }

    /** The code is scanned on the alarm screen: what AlarmActivity.stopAlarm does. */
    private void scan(ServiceController<WakeAlarmService> svc) {
        WakeAlarm.logWake(app, "scan");
        WakeAlarm.stoppedByHand(app);
        svc.destroy();
        WakeAlarm.markRinging(app, false, false);
        assertFalse(WakeAlarmService.running);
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
        WakeAlarmService.running = false;
        WakeAlarmService.workRinging = false;
        for (ShadowAlarmManager.ScheduledAlarm a : new ArrayList<>(Shadows.shadowOf(alarms()).getScheduledAlarms())) {
            alarms().cancel(a.operation);
        }
        assertTrue(Shadows.shadowOf(alarms()).getScheduledAlarms().isEmpty());
        ((NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).cancelAll();
        drain();
    }

    /** The phone is turned on and unlocked: Android tells the app. */
    private void powerOn(long t) {
        at(t);
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, ++boots);
        deliver(new Intent(Intent.ACTION_BOOT_COMPLETED));
    }

    private Notification notice(int id) {
        return Shadows.shadowOf((NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE)).getNotification(id);
    }

    private static String text(Notification n) {
        return n.extras.getCharSequence(Notification.EXTRA_TITLE) + " / " + n.extras.getCharSequence(Notification.EXTRA_TEXT);
    }

    private String wakeLog() {
        return WakeAlarm.wakeLog(app);
    }

    private static String hhmm(long t) {
        return new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date(t));
    }

    // ---- turned off on the alarm ----

    @Test
    public void turnedOffOnTheAlarmItCountsAsAMissAndRingsAgainWhenThePhoneIsBack() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        long ringStart = prefs().getLong("ringStart", 0);
        assertEquals(WAKE, ringStart);
        assertEquals("Wake up. / Scan the code by the shower to stop it.", text(notice(WakeAlarmService.NOTIF_ID)));
        assertEquals("nothing is written while it rings", "", wakeLog());

        at(WAKE + MIN);
        powerOff(svc);
        powerOn(WAKE + 20 * MIN);

        assertEquals("the morning is a miss: off", DAY1 + "|" + WAKE + "|" + (WAKE + 20 * MIN) + "|off", wakeLog());
        assertEquals("tomorrow's alarm is set again", WAKE + DAY, alarmFor(WakeAlarm.ACTION_FIRE));
        assertEquals("the alarm is set to come back in a moment", WAKE + 20 * MIN + WakeAlarm.RESUME_DELAY_MS, alarmFor(WakeAlarm.ACTION_RESUME));
        assertTrue("nothing rings straight from the restart: Android does not allow that", drain().isEmpty());
        assertFalse(WakeAlarm.isRinging(app));

        // The moment later.
        at(WAKE + 20 * MIN + WakeAlarm.RESUME_DELAY_MS);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_RESUME));
        assertTrue(WakeAlarm.isOff(app));
        assertTrue(WakeAlarm.isAgain(app));
        assertEquals("Wake up. / The phone was turned off, so the alarm is back. Scan the code by the shower.", text(notice(WakeAlarmService.NOTIF_ID)));

        // Scanned now: the alarm stops, the morning stays a miss, and the still-up check follows as always.
        at(WAKE + 24 * MIN);
        scan(svc);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 20 * MIN) + "|off", wakeLog());
        assertEquals("wait", StillUp.state(app));
        assertEquals(WAKE + 34 * MIN, alarmFor(StillUp.ACTION_ASK));

        // The next morning is a morning like any other.
        at(WAKE + DAY);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_FIRE).putExtra(WakeAlarm.EXTRA_TEST, false));
        assertFalse(WakeAlarm.isOff(app));
        assertFalse(WakeAlarm.isAgain(app));
        assertEquals("Wake up. / Scan the code by the shower to stop it.", text(notice(WakeAlarmService.NOTIF_ID)));
        at(WAKE + DAY + 3 * MIN);
        scan(svc);
        assertTrue(wakeLog().startsWith("2026-12-02|" + (WAKE + DAY) + "|" + (WAKE + DAY + 3 * MIN) + "|scan;" + DAY1 + "|"));
    }

    @Test
    public void turnedOffAgainOnTheAlarmThatCameBackItComesBackAgain() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + MIN);
        powerOff(svc);
        powerOn(WAKE + 20 * MIN);
        at(WAKE + 20 * MIN + WakeAlarm.RESUME_DELAY_MS);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_RESUME));
        String line = wakeLog();

        at(WAKE + 21 * MIN);
        powerOff(svc);
        powerOn(WAKE + 50 * MIN);
        assertEquals("still one line for the morning", line, wakeLog());
        assertEquals(WAKE + 50 * MIN + WakeAlarm.RESUME_DELAY_MS, alarmFor(WakeAlarm.ACTION_RESUME));

        // Off once more, and back in the afternoon: nothing rings then.
        at(WAKE + 50 * MIN + WakeAlarm.RESUME_DELAY_MS);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_RESUME));
        powerOff(svc);
        powerOn(WAKE + 8 * HOUR);
        assertEquals(line, wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertTrue(drain().isEmpty());
    }

    @Test
    public void backAfterTwoHoursTheMissStaysAndNothingRings() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + MIN);
        powerOff(svc);
        powerOn(WAKE + 3 * HOUR);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 3 * HOUR) + "|off", wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertTrue(drain().isEmpty());
        assertEquals("The phone was off for the 06:45 alarm / That morning counts as a miss on the wake ladder.", text(notice(WakeAlarm.NOTIF_OFF)));
        assertEquals(WAKE + DAY, alarmFor(WakeAlarm.ACTION_FIRE));
        assertFalse("the mark that it was ringing is cleared", prefs().getBoolean("ringing", true));
        // A second restart the same day changes nothing more.
        powerOff(null);
        powerOn(WAKE + 5 * HOUR);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 3 * HOUR) + "|off", wakeLog());
        assertNull(notice(WakeAlarm.NOTIF_OFF));
    }

    @Test
    public void justInsideTheTwoHoursItStillRings() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        powerOff(svc);
        powerOn(WAKE + WakeDodge.RESUME_MS - SEC);
        assertEquals(WAKE + WakeDodge.RESUME_MS - SEC + WakeAlarm.RESUME_DELAY_MS, alarmFor(WakeAlarm.ACTION_RESUME));
    }

    // ---- off before the alarm ----

    @Test
    public void offSinceTheNightBeforeTheAlarmThatCouldNotRingIsAMissAndRings() throws Exception {
        at(WAKE - 8 * HOUR);
        powerOff(null);
        powerOn(WAKE + 30 * MIN);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 30 * MIN) + "|off", wakeLog());
        assertEquals(WAKE + 30 * MIN + WakeAlarm.RESUME_DELAY_MS, alarmFor(WakeAlarm.ACTION_RESUME));
        assertEquals(WAKE + DAY, alarmFor(WakeAlarm.ACTION_FIRE));
        at(WAKE + 30 * MIN + WakeAlarm.RESUME_DELAY_MS);
        ServiceController<WakeAlarmService> svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_RESUME));
        assertTrue(WakeAlarm.isOff(app));
        svc.destroy();
    }

    @Test
    public void aRestartInTheNightChangesNothing() throws Exception {
        at(WAKE - 4 * HOUR);
        powerOff(null);
        powerOn(WAKE - 4 * HOUR + 2 * MIN);
        assertEquals("", wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertEquals("the morning's alarm is set again", WAKE, alarmFor(WakeAlarm.ACTION_FIRE));
        assertNull(notice(WakeAlarm.NOTIF_OFF));
        assertTrue(drain().isEmpty());
        // And the morning goes as usual.
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 4 * MIN);
        scan(svc);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 4 * MIN) + "|scan", wakeLog());
    }

    // ---- stopped by hand first ----

    @Test
    public void scannedAndThenARestartBeforeTheQuestionKeepsTheWin() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 4 * MIN);
        scan(svc);
        String line = DAY1 + "|" + WAKE + "|" + (WAKE + 4 * MIN) + "|scan";
        assertEquals(line, wakeLog());
        at(WAKE + 5 * MIN);
        powerOff(null);
        powerOn(WAKE + 8 * MIN);
        assertEquals(line, wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertEquals("the still-up question is set again for the same minute", WAKE + 14 * MIN, alarmFor(StillUp.ACTION_ASK));
        assertEquals("", StillUp.log(app));
    }

    @Test
    public void scannedAndThenOffThroughTheQuestionIsNotAnsweredAndTheAlarmComesBack() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 4 * MIN);
        scan(svc);
        at(WAKE + 5 * MIN);
        powerOff(null);
        powerOn(WAKE + 45 * MIN);
        assertEquals("the scan keeps its line; the missed question is what makes the morning a miss",
            DAY1 + "|" + WAKE + "|" + (WAKE + 4 * MIN) + "|scan", wakeLog());
        assertEquals(DAY1 + "|" + (WAKE + 14 * MIN) + "|" + (WAKE + 45 * MIN) + "|miss", StillUp.log(app));
        assertEquals("", StillUp.state(app));
        assertEquals(WAKE + 45 * MIN + WakeAlarm.RESUME_DELAY_MS, alarmFor(WakeAlarm.ACTION_RESUME));

        at(WAKE + 45 * MIN + WakeAlarm.RESUME_DELAY_MS);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_RESUME));
        at(WAKE + 47 * MIN);
        scan(svc);
        assertEquals("the morning's second and last question is set", WAKE + 57 * MIN, alarmFor(StillUp.ACTION_ASK));
        // Off through that one too, and back within the two hours: one more ring, and no third question after it.
        powerOff(null);
        powerOn(WAKE + 90 * MIN);
        assertEquals(2, StillUp.log(app).split(";").length);
        at(WAKE + 90 * MIN + WakeAlarm.RESUME_DELAY_MS);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_RESUME));
        at(WAKE + 92 * MIN);
        scan(svc);
        assertEquals("", StillUp.state(app));
        assertEquals(-1, alarmFor(StillUp.ACTION_ASK));
    }

    @Test
    public void backAMinuteAfterTheQuestionWasDueItIsAskedNow() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 4 * MIN);
        scan(svc);
        powerOff(null);
        powerOn(WAKE + 15 * MIN);
        assertEquals("ask", StillUp.state(app));
        assertNotNull(notice(StillUp.NOTIF_ID));
        assertEquals(WAKE + 18 * MIN, alarmFor(StillUp.ACTION_DUE));
        assertEquals("", StillUp.log(app));
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
    }

    // ---- what is not a dodge ----

    @Test
    public void aTestAlarmOrTheWorkTimersAlarmCutShortLeavesNoTrace() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 4 * MIN);
        scan(svc);
        String line = wakeLog();
        // The still-up question comes and is answered.
        at(WAKE + 14 * MIN);
        new StillUpReceiver().onReceive(app, new Intent(app, StillUpReceiver.class).setAction(StillUp.ACTION_ASK));
        new StillUpReceiver().onReceive(app, new Intent(app, StillUpReceiver.class).setAction(StillUp.ACTION_OK));
        assertEquals("", StillUp.state(app));
        String answered = StillUp.log(app);
        assertTrue(answered.endsWith("|ok"));

        // A test alarm in the evening, and the phone is turned off on it.
        at(WAKE + 13 * HOUR);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_FIRE).putExtra(WakeAlarm.EXTRA_TEST, true));
        powerOff(svc);
        powerOn(WAKE + 13 * HOUR + 5 * MIN);
        assertEquals(line, wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertNull(notice(WakeAlarm.NOTIF_OFF));
        assertFalse(prefs().getBoolean("ringing", true));

        // The work timer's alarm.
        WakeAlarm.setWork(app, WAKE + 14 * HOUR);
        at(WAKE + 14 * HOUR);
        svc = ring(new Intent(app, WakeAlarmReceiver.class).setAction(WakeAlarm.ACTION_FIRE).putExtra(WakeAlarm.EXTRA_KIND, WakeAlarm.KIND_WORK));
        assertEquals(WakeAlarm.KIND_WORK, WakeAlarm.ringKind(app));
        powerOff(svc);
        powerOn(WAKE + 14 * HOUR + 5 * MIN);
        assertEquals(line, wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertNull(notice(WakeAlarm.NOTIF_OFF));
        assertEquals(answered, StillUp.log(app));
    }

    @Test
    public void anUpdateOrAClockChangeWhileItRingsIsNotThePhoneGoingOff() {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 2 * MIN);
        for (String action : new String[] { Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED }) {
            deliver(new Intent(action));
            assertEquals(action, "", wakeLog());
            assertEquals(action, -1, alarmFor(WakeAlarm.ACTION_RESUME));
            assertTrue(action, WakeAlarm.isRinging(app));
        }
        // Opening the app while it rings is not one either.
        assertFalse(WakeAlarm.poweredOn(app, false));
        // Even if the phone's count of its starts were to change under a ringing alarm: an alarm that rings now was
        // not cut short.
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, ++boots);
        deliver(new Intent(Intent.ACTION_MY_PACKAGE_REPLACED));
        assertEquals("", wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertTrue(WakeAlarm.isRinging(app));
        at(WAKE + 4 * MIN);
        scan(svc);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 4 * MIN) + "|scan", wakeLog());
    }

    @Test
    public void aMorningThatHasItsLineIsNeverRewrittenAsOff() {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + 4 * MIN);
        scan(svc);
        String line = DAY1 + "|" + WAKE + "|" + (WAKE + 4 * MIN) + "|scan";
        WakeAlarm.logOff(app, WAKE, WAKE + 30 * MIN);
        WakeAlarm.logOff(app, WAKE + 5 * HOUR, WAKE + 6 * HOUR);
        assertEquals(line, wakeLog());
        // Another day gets its own line, in front.
        WakeAlarm.logOff(app, WAKE + DAY, WAKE + DAY + 30 * MIN);
        assertEquals("2026-12-02|" + (WAKE + DAY) + "|" + (WAKE + DAY + 30 * MIN) + "|off;" + line, wakeLog());
        WakeAlarm.logOff(app, 0, WAKE + 2 * DAY);
        assertEquals(2, wakeLog().split(";").length);
    }

    @Test
    public void withTheAlarmSwitchedOffSinceTheMissIsWrittenAndNothingRings() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        powerOff(svc);
        // The page switched the alarm off before the phone's restart was seen (it can't on a real phone, but the
        // order is not ours to count on).
        prefs().edit().putBoolean("enabled", false).putString("times", "").apply();
        powerOn(WAKE + 20 * MIN);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 20 * MIN) + "|off", wakeLog());
        assertEquals(-1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertNotNull(notice(WakeAlarm.NOTIF_OFF));
    }

    // ---- phones that don't tell an app they have started ----

    @Test
    public void whenThePhoneDoesNotSayItStartedOpeningTheAppPicksItUp() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + MIN);
        powerOff(svc);
        // On again, and no word from Android. Nothing happens until the app is opened.
        at(WAKE + 25 * MIN);
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, ++boots);
        assertEquals("", wakeLog());
        // MainActivity.onCreate:
        assertTrue(WakeAlarm.poweredOn(app, false));
        WakeAlarm.afterPowerOn(app);
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 25 * MIN) + "|off", wakeLog());
        assertEquals(WAKE + 25 * MIN + WakeAlarm.RESUME_DELAY_MS, alarmFor(WakeAlarm.ACTION_RESUME));
        // Opened again later: it is not a new start.
        assertFalse(WakeAlarm.poweredOn(app, false));
        // And when Android does say so after all, it is the same start: nothing twice.
        deliver(new Intent(Intent.ACTION_BOOT_COMPLETED));
        assertEquals(1, wakeLog().split(";").length);
    }

    @Test
    public void theFirstRunOfThisVersionSeesAMorningThePhoneWasTurnedOffOn() throws Exception {
        // The version before this one: the alarm rang, the phone was turned off, and nothing was written.
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + MIN);
        powerOff(svc);
        prefs().edit().remove("boot").apply();
        // This version is installed at lunch. Android tells the app it was replaced.
        at(WAKE + 5 * HOUR + 30 * MIN);
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, ++boots);
        deliver(new Intent(Intent.ACTION_MY_PACKAGE_REPLACED));
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 5 * HOUR + 30 * MIN) + "|off", wakeLog());
        assertEquals("no ring at lunch", -1, alarmFor(WakeAlarm.ACTION_RESUME));
        assertEquals("The phone was off for the " + hhmm(WAKE) + " alarm / That morning counts as a miss on the wake ladder.", text(notice(WakeAlarm.NOTIF_OFF)));
        assertEquals(WAKE + DAY, alarmFor(WakeAlarm.ACTION_FIRE));
    }

    @Test
    public void aPhoneThatDoesNotCountItsStartsGoesByTheBroadcast() throws Exception {
        ServiceController<WakeAlarmService> svc = wakeAlarmRings();
        at(WAKE + MIN);
        powerOff(svc);
        Settings.Global.putInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        at(WAKE + 20 * MIN);
        assertFalse("opening the app says nothing there", WakeAlarm.poweredOn(app, false));
        deliver(new Intent(Intent.ACTION_BOOT_COMPLETED));
        assertEquals(DAY1 + "|" + WAKE + "|" + (WAKE + 20 * MIN) + "|off", wakeLog());
        assertEquals(WAKE + 20 * MIN + WakeAlarm.RESUME_DELAY_MS, alarmFor(WakeAlarm.ACTION_RESUME));
    }
}
