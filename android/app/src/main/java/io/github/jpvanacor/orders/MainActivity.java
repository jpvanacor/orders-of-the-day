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
        // Some phones don't tell an app that the phone has started. Opening the app is then the first chance to pick up
        // what turning the phone off cut short (WakeAlarm.afterPowerOn). It happens once for each start of the phone.
        try {
            if (WakeAlarm.poweredOn(this, false)) WakeAlarm.afterPowerOn(this);
        } catch (RuntimeException ignored) {
            // the alarm is set again by the page anyway
        }
    }
}
