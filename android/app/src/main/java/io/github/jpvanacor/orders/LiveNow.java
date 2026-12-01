package io.github.jpvanacor.orders;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;

/**
 * The live notification: one notification that always shows the current block with a countdown to its end.
 * It rings once when a new block starts and is replaced in place, so blocks no longer pile up in the shade.
 * The 5-minute heads-up is a second, short-lived notification that clears itself when the block starts.
 *
 * The web app hands over the plan for the next days; one alarm is set at a time, for the next change.
 */
final class LiveNow {
    static final String PREFS = "orders_live";
    static final String ACTION_TICK = "io.github.jpvanacor.orders.LIVE_TICK";
    /** Its own channel: it rings like a block start, but an always-present notification must not leave a dot on the app icon. */
    static final String CH_LIVE = "live";
    /** The heads-up keeps the channel it always had (set up by the web side; made here only if missing). */
    static final String CH_WARN = "headsup";
    static final int NOTIF_ID = 7301;
    static final int NOTIF_WARN = 7302;
    private static final int REQ_TICK = 7303;
    private static final String GROUP = "orders_now";
    /** A block still rings when its alarm arrives late (the phone was dozing), but not when the app merely refreshes the plan mid-block. */
    private static final long FRESH_ALARM_MS = 30L * 60L * 1000L;
    private static final long FRESH_OTHER_MS = 3L * 60L * 1000L;

    private LiveNow() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void save(Context c, boolean enabled, String data) {
        prefs(c).edit().putBoolean("enabled", enabled).putString("plan", data == null ? "" : data).apply();
    }

    static boolean enabled(Context c) {
        return prefs(c).getBoolean("enabled", false);
    }

    /**
     * Shows what is due now and sets the alarm for the next change.
     * Nothing here may take the app or the wake alarm down, so every failure is swallowed.
     *
     * @param fromAlarm the call came from this class's own alarm, at a block start or a heads-up
     */
    static synchronized void tick(Context c, boolean fromAlarm) {
        try {
            run(c.getApplicationContext() != null ? c.getApplicationContext() : c, fromAlarm);
        } catch (RuntimeException e) {
            // leave the notification as it is
        }
    }

    /** The test button: rings now with the block that is running. False when there is nothing to show (asleep, or no plan yet). */
    static synchronized boolean ring(Context c) {
        try {
            Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
            NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
            SharedPreferences p = prefs(app);
            if (nm == null || !p.getBoolean("enabled", false)) return false;
            LiveSchedule.Step s = LiveSchedule.step(LiveSchedule.parse(p.getString("plan", "")), System.currentTimeMillis(), 0, 0, 0);
            if (s.current == null) return false;
            nm.notify(NOTIF_ID, block(app, s.current, true));
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static void run(Context c, boolean fromAlarm) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (nm == null) return;
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("enabled", false)) {
            nm.cancel(NOTIF_ID);
            nm.cancel(NOTIF_WARN);
            if (am != null) am.cancel(tickIntent(c));
            return;
        }
        LiveSchedule.Plan plan = LiveSchedule.parse(p.getString("plan", ""));
        long now = System.currentTimeMillis();
        LiveSchedule.Step s = LiveSchedule.step(plan, now, p.getLong("lastBlock", 0), p.getLong("lastWarn", 0), fromAlarm ? FRESH_ALARM_MS : FRESH_OTHER_MS);
        SharedPreferences.Editor e = p.edit();
        if (s.current == null) {
            nm.cancel(NOTIF_ID);
            e.remove("shown");
        } else {
            // Posting the same block again would only disturb what is on screen: skip it unless it has to ring or it changed.
            LiveSchedule.Block b = s.current;
            String sig = b.start + "|" + b.end + "|" + b.color + "|" + b.title + "|" + b.text + "|" + b.next;
            if (s.alert || !sig.equals(p.getString("shown", "")) || !active(nm, NOTIF_ID)) {
                nm.notify(NOTIF_ID, block(c, b, s.alert));
                e.putString("shown", sig);
            }
        }
        e.putLong("lastBlock", s.seen);
        if (s.warn == null) nm.cancel(NOTIF_WARN);
        else if (s.warnAlert) {
            nm.notify(NOTIF_WARN, warn(c, s.warn, now));
            e.putLong("lastWarn", s.warn.at);
        }
        e.apply();
        schedule(c, am, s.nextAt);
    }

    private static boolean active(NotificationManager nm, int id) {
        try {
            for (StatusBarNotification n : nm.getActiveNotifications()) {
                if (n.getId() == id) return true;
            }
        } catch (RuntimeException e) {
            // treat it as gone
        }
        return false;
    }

    private static PendingIntent tickIntent(Context c) {
        Intent i = new Intent(c, LiveReceiver.class).setAction(ACTION_TICK);
        return PendingIntent.getBroadcast(c, REQ_TICK, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void schedule(Context c, AlarmManager am, long at) {
        if (am == null) return;
        PendingIntent pi = tickIntent(c);
        am.cancel(pi);
        if (at <= 0) return;
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (SecurityException ex) {
            // No exact alarms allowed: the closest the system still permits.
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    private static void channels(Context c, NotificationManager nm) {
        if (Build.VERSION.SDK_INT < 26) return;
        if (nm.getNotificationChannel(CH_LIVE) == null) {
            NotificationChannel ch = new NotificationChannel(CH_LIVE, "Live notification", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("The current block with a countdown. It rings when a new block starts.");
            ch.enableVibration(true);
            ch.enableLights(true);
            ch.setLightColor(0xFF1E5BD0);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_WARN) == null) {
            NotificationChannel ch = new NotificationChannel(CH_WARN, "5-minute heads-up", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("A soft tick 5 minutes before each block");
            ch.enableVibration(true);
            ch.setSound(
                Uri.parse("android.resource://" + c.getPackageName() + "/" + R.raw.heads_up),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
            );
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
    }

    @SuppressWarnings("deprecation")
    private static Notification.Builder builder(Context c, String channel) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) channels(c, nm);
        if (Build.VERSION.SDK_INT >= 26) return new Notification.Builder(c, channel);
        return new Notification.Builder(c);
    }

    /** The current block. `alert` false posts it without a sound, even when nothing was showing before. */
    @SuppressWarnings("deprecation")
    private static Notification block(Context c, LiveSchedule.Block b, boolean alert) {
        String text = b.text;
        Notification.Builder n = builder(c, CH_LIVE)
            .setSmallIcon(R.drawable.ic_stat_orders)
            .setColor(color(b.color))
            .setContentTitle(b.title)
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(b.next.isEmpty() ? text : text + "\n" + b.next))
            // The header counts down to the end of the block.
            .setWhen(b.end)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(!alert)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(WakeAlarm.showIntent(c))
            .setGroup(GROUP);
        if (Build.VERSION.SDK_INT >= 26) {
            // Its own group keeps it apart from the other reminders; "summary only" is how a single notification is posted silently.
            n.setGroupAlertBehavior(alert ? Notification.GROUP_ALERT_ALL : Notification.GROUP_ALERT_SUMMARY);
        } else {
            n.setPriority(alert ? Notification.PRIORITY_HIGH : Notification.PRIORITY_DEFAULT);
            if (alert) n.setDefaults(Notification.DEFAULT_ALL);
        }
        return n.build();
    }

    @SuppressWarnings("deprecation")
    private static Notification warn(Context c, LiveSchedule.Warn w, long now) {
        Notification.Builder n = builder(c, CH_WARN)
            .setSmallIcon(R.drawable.ic_stat_orders)
            .setColor(0xFF1E5BD0)
            .setContentTitle(w.title)
            .setContentText(w.text)
            .setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(WakeAlarm.showIntent(c));
        // It is gone by itself when the block it announces starts.
        if (Build.VERSION.SDK_INT >= 26) n.setTimeoutAfter(Math.max(60000L, w.until - now));
        else n.setDefaults(Notification.DEFAULT_SOUND);
        return n.build();
    }

    private static int color(String hex) {
        try {
            return Color.parseColor(hex);
        } catch (RuntimeException e) {
            return 0xFF1E5BD0;
        }
    }
}
