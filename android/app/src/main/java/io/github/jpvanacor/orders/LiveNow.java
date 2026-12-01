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
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;

/**
 * The live notification: one notification that always shows the current block with a countdown to its end.
 * It rings once when a new block starts and is replaced in place, so blocks no longer pile up in the shade.
 * The 5-minute heads-up is a second, short-lived notification that clears itself when the block starts.
 *
 * A block with a checklist gets a Done button: it marks the block here at once, and the app ticks the items
 * the next time it runs (they live in the app's own storage, which only the app can write).
 *
 * The web app hands over the plan for the next days; one alarm is set at a time, for the next change.
 */
final class LiveNow {
    static final String PREFS = "orders_live";
    static final String ACTION_TICK = "io.github.jpvanacor.orders.LIVE_TICK";
    static final String ACTION_DONE = "io.github.jpvanacor.orders.LIVE_DONE";
    static final String EXTRA_REF = "ref";
    /** Its own channel: it rings like a block start, but an always-present notification must not leave a dot on the app icon. */
    static final String CH_LIVE = "live";
    /** The heads-up keeps the channel it always had (set up by the web side; made here only if missing). */
    static final String CH_WARN = "headsup";
    static final int NOTIF_ID = 7301;
    static final int NOTIF_WARN = 7302;
    private static final int REQ_TICK = 7303;
    private static final int REQ_DONE = 7304;
    private static final String GROUP = "orders_now";
    /** A block still rings when its alarm arrives late (the phone was dozing), but not when the app merely refreshes the plan mid-block. */
    private static final long FRESH_ALARM_MS = 30L * 60L * 1000L;
    private static final long FRESH_OTHER_MS = 3L * 60L * 1000L;

    /** Tests set the time here; 0 means the real clock. */
    static long clockOverride = 0;

    private LiveNow() {}

    private static long now() {
        return clockOverride > 0 ? clockOverride : System.currentTimeMillis();
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized void save(Context c, boolean enabled, String data) {
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit().putBoolean("enabled", enabled).putString("plan", data == null ? "" : data);
        // The app collected these Done presses before it made this plan, so the plan's own "done" marks take over.
        String taken = p.getString("takenRefs", "");
        if (!taken.isEmpty()) e.putString("doneRefs", LiveSchedule.without(p.getString("doneRefs", ""), taken)).remove("takenRefs");
        e.apply();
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
            LiveSchedule.Step s = LiveSchedule.step(LiveSchedule.parse(p.getString("plan", "")), now(), 0, 0, 0);
            if (s.current == null) return false;
            nm.notify(NOTIF_ID, block(app, s.current, true, isDone(p, s.current)));
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static boolean isDone(SharedPreferences p, LiveSchedule.Block b) {
        return b.done || LiveSchedule.hasLine(p.getString("doneRefs", ""), b.ref);
    }

    /**
     * The Done button was pressed. The block shows as done at once; the press waits in a list until the app collects it.
     */
    static synchronized void done(Context c, String ref) {
        try {
            if (ref == null || ref.isEmpty()) return;
            Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
            SharedPreferences p = prefs(app);
            String refs = p.getString("doneRefs", "");
            if (!LiveSchedule.hasLine(refs, ref)) {
                p.edit()
                    .putString("doneRefs", LiveSchedule.addLine(refs, ref, 40))
                    .putString("pending", LiveSchedule.addLine(p.getString("pending", ""), ref + "|" + now(), 40))
                    .apply();
            }
            run(app, false);
        } catch (RuntimeException e) {
            // the button simply did nothing
        }
    }

    /**
     * The presses that are waiting, one "ref|pressed at" per line. The app ticks them; the blocks stay marked done
     * here until its next plan arrives with them counted.
     */
    static synchronized String takeDone(Context c) {
        SharedPreferences p = prefs(c);
        String pending = p.getString("pending", "");
        if (pending.isEmpty()) return "";
        String taken = p.getString("takenRefs", "");
        for (String line : pending.split("\n")) {
            int bar = line.lastIndexOf('|');
            if (bar > 0) taken = LiveSchedule.addLine(taken, line.substring(0, bar), 40);
        }
        p.edit().remove("pending").putString("takenRefs", taken).apply();
        return pending;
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
        long now = now();
        LiveSchedule.Step s = LiveSchedule.step(plan, now, p.getLong("lastBlock", 0), p.getLong("lastWarn", 0), fromAlarm ? FRESH_ALARM_MS : FRESH_OTHER_MS);
        SharedPreferences.Editor e = p.edit();
        if (s.current == null) {
            nm.cancel(NOTIF_ID);
            e.remove("shown");
        } else {
            // Posting the same block again would only disturb what is on screen: skip it unless it has to ring or it changed.
            LiveSchedule.Block b = s.current;
            boolean done = isDone(p, b);
            String sig = b.start + "|" + b.end + "|" + b.color + "|" + b.title + "|" + b.text + "|" + b.next + "|" + (b.action ? "a" : "") + (done ? "d" : "");
            if (s.alert || !sig.equals(p.getString("shown", "")) || !active(nm, NOTIF_ID)) {
                nm.notify(NOTIF_ID, block(c, b, s.alert, done));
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
    private static Notification block(Context c, LiveSchedule.Block b, boolean alert, boolean done) {
        String text = b.text;
        Notification.Builder n = builder(c, CH_LIVE)
            .setSmallIcon(R.drawable.ic_stat_orders)
            .setColor(color(b.color))
            .setContentTitle(done ? b.title + " · done" : b.title)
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
        if (b.action && !done) {
            Intent i = new Intent(c, LiveReceiver.class).setAction(ACTION_DONE).putExtra(EXTRA_REF, b.ref);
            PendingIntent pi = PendingIntent.getBroadcast(c, REQ_DONE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            n.addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat_orders), "Done", pi).build());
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
