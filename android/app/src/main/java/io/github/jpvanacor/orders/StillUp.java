package io.github.jpvanacor.orders;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.drawable.Icon;
import android.os.Build;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * The still-up check. Ten minutes after the wake alarm is stopped by hand, a notification asks for a tap.
 * A tap (on it, on its button, or swiping it away) is the answer. With no answer in three minutes the alarm rings
 * again, like in the morning, and the app counts the morning as a miss on the wake ladder.
 *
 * One morning asks at most twice: after the alarm, and once more after it had to ring again.
 * The question is never the reason for a ring it could not announce: with notifications off, nothing happens.
 * A test alarm tries the same thing in seconds instead of minutes, once, and leaves no trace in the log.
 *
 * State (in its own preferences): "wait" until the question is due, "ask" while it is on screen, "" otherwise.
 */
final class StillUp {
    static final String PREFS = "orders_stillup";
    static final String ACTION_ASK = "io.github.jpvanacor.orders.STILLUP_ASK";
    static final String ACTION_OK = "io.github.jpvanacor.orders.STILLUP_OK";
    static final String ACTION_DUE = "io.github.jpvanacor.orders.STILLUP_DUE";
    static final long DELAY_MS = 10L * 60L * 1000L;
    static final long WINDOW_MS = 3L * 60L * 1000L;
    static final long TEST_DELAY_MS = 20L * 1000L;
    static final long TEST_WINDOW_MS = 20L * 1000L;
    static final int MAX_ASKS = 2;
    static final String CHANNEL = "stillup";
    static final int NOTIF_ID = 7401;
    private static final int REQ_ASK = 7402;
    private static final int REQ_OK = 7403;
    private static final int REQ_DUE = 7404;
    /** Tests move the clock. */
    static long clockOverride = 0;

    private StillUp() {}

    static long now() {
        return clockOverride > 0 ? clockOverride : System.currentTimeMillis();
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean enabled(Context c) {
        return prefs(c).getBoolean("enabled", false);
    }

    /** The switch in the app. Off: whatever was pending is dropped. */
    static void setEnabled(Context c, boolean on) {
        prefs(c).edit().putBoolean("enabled", on).apply();
        if (!on) clear(c);
    }

    static String state(Context c) {
        String s = prefs(c).getString("state", "");
        return s == null ? "" : s;
    }

    static long askAt(Context c) {
        return prefs(c).getLong("askAt", 0);
    }

    static long dueAt(Context c) {
        return prefs(c).getLong("dueAt", 0);
    }

    private static String day(long t) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date(t));
    }

    /** How many questions this morning has had so far, counting on only through a ring that followed a missed one. */
    private static int asked(SharedPreferences p, String day, boolean again) {
        return again && day.equals(p.getString("day", "")) ? p.getInt("asked", 0) : 0;
    }

    /** For the alarm screen: "10 minutes" when stopping this alarm starts a check, "" when it doesn't. */
    static String comingIn(Context c, boolean test, boolean again, long ringStart) {
        if (!enabled(c)) return "";
        if (asked(prefs(c), test ? "test" : day(ringStart), again) >= (test ? 1 : MAX_ASKS)) return "";
        return test ? "20 seconds" : "10 minutes";
    }

    /**
     * The wake alarm was just stopped by hand (the code, the sentence, a practice stop).
     * `again`: it was the ring that follows a missed check.
     */
    static void alarmStopped(Context c, boolean test, boolean again, long ringStart) {
        clear(c);
        if (!enabled(c)) return;
        SharedPreferences p = prefs(c);
        String day = test ? "test" : day(ringStart > 0 ? ringStart : now());
        int n = asked(p, day, again);
        if (n >= (test ? 1 : MAX_ASKS)) return;
        long ask = now() + (test ? TEST_DELAY_MS : DELAY_MS);
        p.edit().putString("state", "wait").putString("day", day).putInt("asked", n + 1).putBoolean("test", test)
            .putLong("askAt", ask).putLong("dueAt", 0).apply();
        set(c, ask, intent(c, ACTION_ASK, REQ_ASK));
    }

    /** The wait is over: the question goes up, and the clock for the answer starts now. */
    static void ask(Context c) {
        SharedPreferences p = prefs(c);
        if (!"wait".equals(p.getString("state", ""))) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (!enabled(c) || nm == null) {
            clear(c);
            return;
        }
        channel(nm);
        if (!canShow(nm)) {
            clear(c);
            return;
        }
        boolean test = p.getBoolean("test", false);
        long t = now(), due = t + (test ? TEST_WINDOW_MS : WINDOW_MS);
        p.edit().putString("state", "ask").putLong("askAt", t).putLong("dueAt", due).apply();
        nm.notify(NOTIF_ID, question(c, due, test));
        set(c, due, intent(c, ACTION_DUE, REQ_DUE));
    }

    /** The answer. True when a question was open. */
    static boolean confirm(Context c) {
        SharedPreferences p = prefs(c);
        if (!"ask".equals(p.getString("state", ""))) return false;
        log(c, "ok");
        clear(c);
        return true;
    }

    /** Time is up. Still no answer: the alarm rings again. */
    static void due(Context c) {
        SharedPreferences p = prefs(c);
        if (!"ask".equals(p.getString("state", ""))) return;
        if (now() < p.getLong("dueAt", 0) - 2000L) return;
        boolean test = p.getBoolean("test", false);
        log(c, "miss");
        clear(c);
        WakeAlarm.ringAgain(c, test);
    }

    /** Drops the question and its alarms. The count of the morning stays. */
    static void clear(Context c) {
        prefs(c).edit().putString("state", "").putLong("askAt", 0).putLong("dueAt", 0).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            am.cancel(intent(c, ACTION_ASK, REQ_ASK));
            am.cancel(intent(c, ACTION_DUE, REQ_DUE));
        }
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIF_ID);
    }

    /**
     * The phone is on again after being off. A question that came due while it was off counts as not answered:
     * a miss in the log, like no tap. One that is still ahead, or still open, is set again; one that came due only a
     * moment ago is asked now. Tests leave no trace. WakeDodge has the rules.
     *
     * @return true when the alarm is to ring again for a missed question
     */
    static boolean afterPowerOn(Context c) {
        SharedPreferences p = prefs(c);
        String st = p.getString("state", "");
        if (st == null || st.isEmpty()) return false;
        boolean test = p.getBoolean("test", false);
        long t = now(), ask = p.getLong("askAt", 0), due = p.getLong("dueAt", 0), window = test ? TEST_WINDOW_MS : WINDOW_MS;
        String what = enabled(c) ? WakeDodge.check(st, ask, due, t, window) : WakeDodge.CHECK_NONE;
        if (WakeDodge.CHECK_KEEP.equals(what)) {
            rearm(c);
            return false;
        }
        if (WakeDodge.CHECK_ASK.equals(what)) {
            ask(c);
            return false;
        }
        if (WakeDodge.CHECK_MISS.equals(what) && !test) {
            long end = "ask".equals(st) ? due : ask + window;
            log(c, "miss");
            clear(c);
            return WakeDodge.ringsAfterCheck(end, t);
        }
        clear(c);
        return false;
    }

    /** After an update or a clock change: what is still ahead is set again, the rest is dropped. */
    static void rearm(Context c) {
        SharedPreferences p = prefs(c);
        String st = p.getString("state", "");
        if (st == null || st.isEmpty()) return;
        long t = now(), ask = p.getLong("askAt", 0), due = p.getLong("dueAt", 0);
        if (enabled(c) && "wait".equals(st) && ask > t) {
            set(c, ask, intent(c, ACTION_ASK, REQ_ASK));
        } else if (enabled(c) && "ask".equals(st) && due > t) {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                channel(nm);
                nm.notify(NOTIF_ID, question(c, due, p.getBoolean("test", false)));
            }
            set(c, due, intent(c, ACTION_DUE, REQ_DUE));
        } else {
            clear(c);
        }
    }

    /**
     * How each question ended, newest first, for the wake ladder in the app:
     * "day|askedAt|answeredAt|result" joined by ';', result = ok or miss. Tests are not logged.
     */
    private static void log(Context c, String result) {
        SharedPreferences p = prefs(c);
        if (p.getBoolean("test", false)) return;
        String entry = p.getString("day", "") + "|" + p.getLong("askAt", 0) + "|" + now() + "|" + result;
        String old = p.getString("log", "");
        StringBuilder sb = new StringBuilder(entry);
        int kept = 0;
        if (old != null && !old.isEmpty()) {
            for (String e : old.split(";")) {
                if (e.isEmpty() || kept >= 19) continue;
                sb.append(';').append(e);
                kept++;
            }
        }
        p.edit().putString("log", sb.toString()).apply();
    }

    static String log(Context c) {
        String s = prefs(c).getString("log", "");
        return s == null ? "" : s;
    }

    private static PendingIntent intent(Context c, String action, int req) {
        Intent i = new Intent(c, StillUpReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** An alarm clock, like the wake alarm itself: it is not put off while the phone sleeps. */
    private static void set(Context c, long at, PendingIntent pi) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, WakeAlarm.showIntent(c)), pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    private static void channel(NotificationManager nm) {
        if (Build.VERSION.SDK_INT < 26 || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Still-up check", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Ten minutes after the wake alarm: tap to say you are up");
        ch.enableVibration(true);
        ch.setShowBadge(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    /** Can the question be seen at all? If not, it must not lead to a ring. */
    private static boolean canShow(NotificationManager nm) {
        if (!nm.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = nm.getNotificationChannel(CHANNEL);
            if (ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return true;
    }

    private static Notification question(Context c, long due, boolean test) {
        PendingIntent ok = intent(c, ACTION_OK, REQ_OK);
        String by = new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date(due));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat_orders)
            .setContentTitle(test ? "Still up? (test)" : "Still up?")
            .setContentText(test ? "Tap here in the next 20 seconds, or the test alarm rings again." : "Tap here by " + by + ", or the alarm rings again.")
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setShowWhen(true)
            .setWhen(due)
            .setUsesChronometer(true)
            .setContentIntent(ok)
            .setDeleteIntent(ok)
            .addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat_orders), "I'm up", ok).build());
        if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
        // It is taken down when it is answered or when time is up; this only tidies up if neither ever happens.
        if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(Math.max(5000L, due - now()) + 10L * 60L * 1000L);
        else b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        return b.build();
    }
}
