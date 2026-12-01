package io.github.jpvanacor.orders;

import android.content.Context;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app hand over the plan for the live notification, or switch it off. */
@CapacitorPlugin(name = "OrdersLive")
public class LivePlugin extends Plugin {
    /** The plugin of the running app, if it is running: it hears about a Done press right away. */
    private static LivePlugin running;

    @Override
    public void load() {
        running = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (running == this) running = null;
    }

    /** Tells the open app that a Done press is waiting. With the app closed nothing happens: it asks when it starts. */
    static void donePressed() {
        LivePlugin p = running;
        if (p == null) return;
        try {
            p.notifyListeners("done", new JSObject());
        } catch (RuntimeException e) {
            // the app collects it later
        }
    }

    /** Hands over the Done presses made on the notification, as [{ref, at}], and forgets them. */
    @PluginMethod
    public void takeDone(PluginCall call) {
        JSArray items = new JSArray();
        String pending = LiveNow.takeDone(getContext());
        if (!pending.isEmpty()) {
            for (String line : pending.split("\n")) {
                int bar = line.lastIndexOf('|');
                if (bar <= 0) continue;
                JSObject o = new JSObject();
                o.put("ref", line.substring(0, bar));
                try {
                    o.put("at", Long.parseLong(line.substring(bar + 1)));
                } catch (NumberFormatException e) {
                    o.put("at", System.currentTimeMillis());
                }
                items.put(o);
            }
        }
        JSObject r = new JSObject();
        r.put("items", items);
        call.resolve(r);
    }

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
