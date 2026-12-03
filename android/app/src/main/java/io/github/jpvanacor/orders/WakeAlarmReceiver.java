package io.github.jpvanacor.orders;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * The alarm clock firing, plus the moments it has to be set again: a reboot, an update, a clock change.
 * After a reboot it also picks up what turning the phone off cut short (WakeAlarm.afterPowerOn).
 */
public class WakeAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (WakeAlarm.ACTION_STOP.equals(action)) {
            // Offered for the work timer, and for the wake alarm only on practice mornings.
            if (WakeAlarm.KIND_WORK.equals(WakeAlarm.ringKind(context)) || WakeAlarm.isPractice(context)) {
                if (WakeAlarm.isRinging(context)) {
                    WakeAlarm.logWake(context, "practice");
                    WakeAlarm.stoppedByHand(context);
                }
                WakeAlarmService.workRinging = false;
                context.stopService(new Intent(context, WakeAlarmService.class));
                WakeAlarm.markRinging(context, false, false);
                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(WakeAlarmService.NOTIF_ID);
            }
            return;
        }
        if (WakeAlarm.ACTION_RESUME.equals(action)) {
            // A moment after the phone was turned back on: the alarm it was turned off on goes on.
            if (WakeAlarm.enabled(context) && !WakeAlarmService.running) WakeAlarm.ringAfterOff(context);
            return;
        }
        if (WakeAlarm.ACTION_FIRE.equals(action) && WakeAlarm.KIND_WORK.equals(intent.getStringExtra(WakeAlarm.EXTRA_KIND))) {
            long at = WakeAlarm.workAt(context);
            // Ring only if the timer still ends now (it may have been paused or stopped since).
            if (at > 0 && Math.abs(System.currentTimeMillis() - at) < 10L * 60L * 1000L) {
                WakeAlarm.prefs(context).edit().putLong("workAt", 0).apply();
                WakeAlarmService.start(context, WakeAlarm.KIND_WORK, false);
            }
            return;
        }
        if (WakeAlarm.ACTION_FIRE.equals(action)) {
            boolean test = intent.getBooleanExtra(WakeAlarm.EXTRA_TEST, false);
            if (test || WakeAlarm.enabled(context)) {
                WakeAlarm.fresh(context);
                WakeAlarmService.start(context, WakeAlarm.KIND_WAKE, test);
            }
            if (!test) WakeAlarm.scheduleNext(context);
            return;
        }
        WakeAlarm.scheduleNext(context);
        WakeAlarm.scheduleWork(context);
        // The phone was off: what it cut short is picked up. Otherwise (an update, a clock change) only set again.
        try {
            if (WakeAlarm.poweredOn(context, Intent.ACTION_BOOT_COMPLETED.equals(action))) WakeAlarm.afterPowerOn(context);
            else StillUp.rearm(context);
        } catch (RuntimeException ignored) {
            // The next alarm is set already; nothing here may keep the rest of a restart from happening.
        }
        // After a reboot, an update or a clock change the live notification is gone or out of date: put it back.
        LiveNow.tick(context, false);
    }
}
