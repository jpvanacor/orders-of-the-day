package io.github.jpvanacor.orders;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * The wake alarm. The web app hands over the wake times of the next days; one alarm clock is set at a time,
 * and the next one is set each time it fires, after a reboot or after an update.
 * It stops only when the code by the shower is scanned, or the long sentence is typed.
 * Turning the phone off does not end it: when the phone is on again the morning counts as a miss, and the alarm
 * rings again if that is soon enough (afterPowerOn; WakeDodge has the rules).
 */
final class WakeAlarm {
    static final String PREFS = "orders_wake";
    static final String CODE = "ORDERS-SHOWER-39FC9E7E";
    static final String SENTENCE = "I am awake and I am getting out of bed";
    static final String ACTION_FIRE = "io.github.jpvanacor.orders.WAKE_FIRE";
    static final String ACTION_STOP = "io.github.jpvanacor.orders.WAKE_STOP";
    /** The alarm picks up again a moment after the phone was turned back on. */
    static final String ACTION_RESUME = "io.github.jpvanacor.orders.WAKE_RESUME";
    /**
     * Not straight from the restart: Android does not let an app start its ringing from there, but it does from an
     * alarm clock, so one is set for a few seconds later.
     */
    static final long RESUME_DELAY_MS = 15L * 1000L;
    static final String EXTRA_TEST = "test";
    static final String EXTRA_KIND = "kind";
    static final String KIND_WAKE = "wake";
    /**
     * The work timer's end: it rings like an alarm, but only to be noticed. It stops by itself after half a minute,
     * and before that at the first sign of the user: the phone woken or unlocked, Orders opened or touched,
     * the notification tapped.
     */
    static final String KIND_WORK = "work";
    static final long WORK_LIMIT_MS = 30L * 1000L;
    /** It gives up after an hour, so a phone left at home doesn't ring all day. */
    static final long RING_LIMIT_MS = 60L * 60L * 1000L;
    private static final int REQ_FIRE = 7101;
    private static final int REQ_TEST = 7102;
    private static final int REQ_SHOW = 7103;
    private static final int REQ_STOP = 7104;
    private static final int REQ_WORK = 7105;
    private static final int REQ_RESUME = 7106;
    static final int NOTIF_OFF = 7204;

    private WakeAlarm() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void saveNote(Context c, String note) {
        prefs(c).edit().putString("note", note == null ? "" : note).apply();
    }

    static void save(Context c, boolean enabled, boolean practice, long[] times) {
        StringBuilder sb = new StringBuilder();
        for (long t : times) {
            if (sb.length() > 0) sb.append(',');
            sb.append(t);
        }
        prefs(c).edit().putBoolean("enabled", enabled).putBoolean("practice", practice).putString("times", sb.toString()).apply();
        scheduleNext(c);
    }

    /** Practice mornings: a plain Stop on the alarm screen and on the notification, while the code is new. */
    static boolean isPractice(Context c) {
        return prefs(c).getBoolean("practice", false);
    }

    static PendingIntent stopIntent(Context c) {
        Intent i = new Intent(c, WakeAlarmReceiver.class).setAction(ACTION_STOP);
        return PendingIntent.getBroadcast(c, REQ_STOP, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean enabled(Context c) {
        return prefs(c).getBoolean("enabled", false);
    }

    /** The next wake time still ahead, or 0. */
    static long next(Context c) {
        if (!enabled(c)) return 0;
        String s = prefs(c).getString("times", "");
        if (s == null || s.isEmpty()) return 0;
        long now = System.currentTimeMillis(), best = 0;
        for (String part : s.split(",")) {
            try {
                long t = Long.parseLong(part.trim());
                if (t > now + 5000 && (best == 0 || t < best)) best = t;
            } catch (NumberFormatException ignored) {
                // skip it
            }
        }
        return best;
    }

    static void scheduleNext(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent fire = fireIntent(c, false);
        long at = next(c);
        if (at == 0) {
            am.cancel(fire);
            return;
        }
        setClock(c, am, at, fire);
    }

    /** The minute the work timer ends, or 0 when it isn't running. */
    static void setWork(Context c, long at) {
        prefs(c).edit().putLong("workAt", at).apply();
        scheduleWork(c);
    }

    static long workAt(Context c) {
        return prefs(c).getLong("workAt", 0);
    }

    static void scheduleWork(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent fire = workIntent(c);
        long at = workAt(c);
        if (at <= System.currentTimeMillis() + 1000) {
            am.cancel(fire);
            return;
        }
        setClock(c, am, at, fire);
    }

    static PendingIntent workIntent(Context c) {
        Intent i = new Intent(c, WakeAlarmReceiver.class).setAction(ACTION_FIRE).putExtra(EXTRA_KIND, KIND_WORK);
        return PendingIntent.getBroadcast(c, REQ_WORK, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static long scheduleTest(Context c, long delayMs) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        long at = System.currentTimeMillis() + delayMs;
        if (am != null) setClock(c, am, at, fireIntent(c, true));
        return at;
    }

    private static void setClock(Context c, AlarmManager am, long at, PendingIntent fire) {
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showIntent(c)), fire);
        } catch (SecurityException e) {
            // No exact alarms allowed: the closest the system still permits.
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
        }
    }

    static PendingIntent fireIntent(Context c, boolean test) {
        Intent i = new Intent(c, WakeAlarmReceiver.class).setAction(ACTION_FIRE).putExtra(EXTRA_TEST, test);
        return PendingIntent.getBroadcast(c, test ? REQ_TEST : REQ_FIRE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent showIntent(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, REQ_SHOW, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canExact(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    static boolean canFullScreen(Context c) {
        if (Build.VERSION.SDK_INT < 34) return true;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.canUseFullScreenIntent();
    }

    static boolean notificationsOn(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.areNotificationsEnabled();
    }

    static void markRinging(Context c, boolean ringing, boolean test) {
        markRinging(c, ringing, test, KIND_WAKE);
    }

    static void markRinging(Context c, boolean ringing, boolean test, String kind) {
        SharedPreferences.Editor e = prefs(c).edit().putBoolean("ringing", ringing);
        if (ringing) e.putLong("ringStart", System.currentTimeMillis()).putBoolean("ringTest", test).putString("ringKind", kind);
        e.apply();
    }

    static String ringKind(Context c) {
        String k = prefs(c).getString("ringKind", KIND_WAKE);
        return k == null ? KIND_WAKE : k;
    }

    static long limitFor(String kind) {
        return KIND_WORK.equals(kind) ? WORK_LIMIT_MS : RING_LIMIT_MS;
    }

    static boolean isRinging(Context c) {
        SharedPreferences p = prefs(c);
        return p.getBoolean("ringing", false) && System.currentTimeMillis() - p.getLong("ringStart", 0) < limitFor(ringKind(c)) + 60000;
    }

    /** The still-up check got no answer: the alarm rings again. For the wake log it is the same morning, not a new one. */
    static void ringAgain(Context c, boolean test) {
        prefs(c).edit().putBoolean("ringAgain", true).putBoolean("ringOff", false).apply();
        WakeAlarmService.start(c, KIND_WAKE, test);
    }

    /** The phone was turned off and is on again: the alarm goes on. The morning has its line in the wake log already. */
    static void ringAfterOff(Context c) {
        prefs(c).edit().putBoolean("ringAgain", true).putBoolean("ringOff", true).apply();
        WakeAlarmService.start(c, KIND_WAKE, false);
    }

    /** A new alarm from the clock: whatever the still-up check was doing belongs to an earlier one. */
    static void fresh(Context c) {
        prefs(c).edit().putBoolean("ringAgain", false).putBoolean("ringOff", false).apply();
        StillUp.clear(c);
    }

    /** This ringing is the one that came back after the phone was turned off. */
    static boolean isOff(Context c) {
        return prefs(c).getBoolean("ringOff", false);
    }

    /**
     * True once for each start of the phone: the first time the alarm's code runs after it. Android counts its
     * starts; the count is compared with the one seen last. On a phone that doesn't tell, the restart broadcast
     * itself is the sign.
     *
     * @param bootBroadcast this is Android's "the phone has started" broadcast
     */
    static boolean poweredOn(Context c, boolean bootBroadcast) {
        int boot;
        try {
            boot = Settings.Global.getInt(c.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        } catch (RuntimeException e) {
            boot = -1;
        }
        if (boot < 0) return bootBroadcast;
        SharedPreferences p = prefs(c);
        if (p.getInt("boot", -2) == boot) return false;
        p.edit().putInt("boot", boot).apply();
        return true;
    }

    /**
     * The phone is on again. An alarm it was turned off on, or one that was due while it was off, is not over:
     * the morning counts as a miss, and the alarm rings again if that is soon enough. The still-up question is
     * treated the same way. WakeDodge has the rules.
     */
    static void afterPowerOn(Context c) {
        // The alarm is ringing right now, so the phone was not off: the app was only opened for the first time since.
        if (WakeAlarmService.running) return;
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis();
        boolean ringing = p.getBoolean("ringing", false);
        WakeDodge.Wake w = WakeDodge.wake(enabled(c), ringing, p.getBoolean("ringTest", false), KIND_WORK.equals(ringKind(c)),
            p.getBoolean("ringAgain", false), p.getLong("ringStart", 0), p.getString("times", ""), wakeLog(c), now);
        // Whatever was ringing stopped with the phone.
        if (ringing) p.edit().putBoolean("ringing", false).apply();
        for (long start : w.missed) logOff(c, start, now);
        boolean ring = w.ring;
        if (StillUp.afterPowerOn(c)) ring = true;
        if (ring && enabled(c)) {
            resumeSoon(c, now);
        } else if (!w.missed.isEmpty()) {
            WakeAlarmService.postOff(c, w.missed.get(w.missed.size() - 1));
        }
    }

    static PendingIntent resumeIntent(Context c) {
        Intent i = new Intent(c, WakeAlarmReceiver.class).setAction(ACTION_RESUME);
        return PendingIntent.getBroadcast(c, REQ_RESUME, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void resumeSoon(Context c, long now) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) setClock(c, am, now + RESUME_DELAY_MS, resumeIntent(c));
    }

    static boolean isAgain(Context c) {
        return prefs(c).getBoolean("ringAgain", false);
    }

    /** The ringing was stopped by hand (the code, the sentence, a practice stop): the still-up check starts counting. */
    static void stoppedByHand(Context c) {
        if (KIND_WORK.equals(ringKind(c))) return;
        SharedPreferences p = prefs(c);
        StillUp.alarmStopped(c, p.getBoolean("ringTest", false), p.getBoolean("ringAgain", false), p.getLong("ringStart", 0));
    }

    /**
     * How each real wake alarm ended, newest first, for the wake ladder in the app:
     * "day|ringStart|stopAt|how" joined by ';', how = scan, sentence, practice, timeout, off. Tests are not logged,
     * and neither is the ring that follows a missed still-up check: the morning already has its line.
     */
    static void logWake(Context c, String how) {
        SharedPreferences p = prefs(c);
        if (KIND_WORK.equals(ringKind(c)) || p.getBoolean("ringTest", false) || p.getBoolean("ringAgain", false)) return;
        long start = p.getLong("ringStart", 0);
        if (start <= 0) return;
        putLog(c, start, System.currentTimeMillis(), how);
    }

    /**
     * The phone was turned off on this alarm, or was off when it was due: "off" in the wake log, a miss on the ladder.
     * A morning that has its line already keeps it.
     */
    static void logOff(Context c, long start, long now) {
        if (start <= 0 || WakeDodge.logged(wakeLog(c), start)) return;
        putLog(c, start, now, "off");
    }

    private static void putLog(Context c, long start, long stop, String how) {
        SharedPreferences p = prefs(c);
        String day = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date(start));
        String entry = day + "|" + start + "|" + stop + "|" + how;
        String old = p.getString("wakeLog", "");
        StringBuilder sb = new StringBuilder(entry);
        int kept = 0;
        if (old != null && !old.isEmpty()) {
            for (String e : old.split(";")) {
                if (e.isEmpty() || e.startsWith(day + "|") || kept >= 13) continue;
                sb.append(';').append(e);
                kept++;
            }
        }
        p.edit().putString("wakeLog", sb.toString()).apply();
    }

    static String wakeLog(Context c) {
        String s = prefs(c).getString("wakeLog", "");
        return s == null ? "" : s;
    }

    /** A line from the app for the alarm screen, like how far the next win moves the alarm. */
    static String note(Context c) {
        String s = prefs(c).getString("note", "");
        return s == null ? "" : s;
    }

    /** Scanning by this minute counts as a win: ten minutes after it started ringing. */
    static String deadline(Context c) {
        long start = prefs(c).getLong("ringStart", 0);
        if (start <= 0) return "";
        return new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date(start + 10L * 60L * 1000L));
    }

    static boolean isTest(Context c) {
        return prefs(c).getBoolean("ringTest", false);
    }

    static boolean matches(String scanned) {
        return scanned != null && CODE.equals(scanned.trim());
    }

    static boolean sentenceMatches(String typed) {
        return norm(typed).equals(norm(SENTENCE));
    }

    static String norm(String s) {
        if (s == null) return "";
        return s.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 ]+", " ").replaceAll("\\s+", " ").trim();
    }
}
