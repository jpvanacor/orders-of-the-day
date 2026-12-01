package io.github.jpvanacor.orders;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app hand over the plan for the live notification, or switch it off. */
@CapacitorPlugin(name = "OrdersLive")
public class LivePlugin extends Plugin {
    @PluginMethod
    public void setPlan(PluginCall call) {
        Context c = getContext();
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        LiveNow.save(c, enabled, call.getString("data", ""));
        LiveNow.tick(c, false);
        JSObject r = new JSObject();
        r.put("enabled", enabled);
        r.put("notifications", WakeAlarm.notificationsOn(c));
        r.put("exact", WakeAlarm.canExact(c));
        call.resolve(r);
    }

    /** Makes the live notification ring now, so it can be checked without waiting for the next block. */
    @PluginMethod
    public void test(PluginCall call) {
        JSObject r = new JSObject();
        r.put("shown", LiveNow.ring(getContext()));
        call.resolve(r);
    }
}
