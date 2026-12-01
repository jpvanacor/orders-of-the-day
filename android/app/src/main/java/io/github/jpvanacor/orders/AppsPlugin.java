package io.github.jpvanacor.orders;

import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens the other apps the day's orders name: Anki, Fitbod, Central.
 * Only these. The list is fixed here and in the manifest's queries, so the page can't start anything else.
 */
@CapacitorPlugin(name = "OrdersApps")
public class AppsPlugin extends Plugin {
    private static final String[] ALLOWED = { "com.ichi2.anki", "com.fitbod.fitbod", "io.github.jpvanacor.central" };

    /** The intent that opens that app, or null when it isn't one of ours or isn't on the phone. */
    private Intent launch(String pkg) {
        if (pkg == null) return null;
        for (String ok : ALLOWED) {
            if (!ok.equals(pkg)) continue;
            try {
                return getContext().getPackageManager().getLaunchIntentForPackage(pkg);
            } catch (RuntimeException e) {
                return null;
            }
        }
        return null;
    }

    /** Which of the apps are on this phone: {installed: [package, ...]}. */
    @PluginMethod
    public void has(PluginCall call) {
        JSArray installed = new JSArray();
        for (String pkg : ALLOWED) {
            if (launch(pkg) != null) installed.put(pkg);
        }
        JSObject r = new JSObject();
        r.put("installed", installed);
        call.resolve(r);
    }

    @PluginMethod
    public void open(PluginCall call) {
        Intent i = launch(call.getString("pkg", ""));
        if (i == null) {
            call.reject("That app is not on this phone");
            return;
        }
        try {
            getContext().startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("Could not open the app");
        }
    }
}
