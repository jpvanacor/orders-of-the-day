package io.github.jpvanacor.orders;

import android.os.Bundle;
import android.view.MotionEvent;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /**
     * Coming to the app is enough to stop the work timer's alarm, and so is the first touch when it was already open.
     * Window focus, not onResume: an activity is also resumed behind the lock screen when the screen merely turns on.
     */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) WakeAlarmService.stopWork(this, false);
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (ev != null && ev.getActionMasked() == MotionEvent.ACTION_DOWN) WakeAlarmService.stopWork(this, true);
        return super.dispatchTouchEvent(ev);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OrdersWidgetPlugin.class);
        registerPlugin(WakeAlarmPlugin.class);
        registerPlugin(ScreenPlugin.class);
        registerPlugin(LivePlugin.class);
        registerPlugin(BackupPlugin.class);
        registerPlugin(AppsPlugin.class);
        registerPlugin(PlanPlugin.class);
        super.onCreate(savedInstanceState);
        // Versions 36 to 49 had a "still-up check" after the wake alarm and a rule for a phone turned off on it.
        // Both are gone: what they left on the phone goes with them (their notifications, the check's notification
        // channel, its saved state).
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(7401);
                nm.cancel(7204);
                if (android.os.Build.VERSION.SDK_INT >= 26) nm.deleteNotificationChannel("stillup");
            }
            if (android.os.Build.VERSION.SDK_INT >= 24) deleteSharedPreferences("orders_stillup");
        } catch (RuntimeException ignored) {
            // nothing depends on it
        }
    }
}
