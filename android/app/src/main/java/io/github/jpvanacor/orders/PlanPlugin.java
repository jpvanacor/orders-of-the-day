package io.github.jpvanacor.orders;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hands the day's real hours to Curfew, the phone blocker: PlanProvider keeps what the page computed, tells Curfew that
 * it changed and answers when Curfew asks. Nothing happens on a phone without Curfew, or with its Follow Orders
 * switch off.
 */
@CapacitorPlugin(name = "OrdersPlan")
public class PlanPlugin extends Plugin {
    @PluginMethod
    public void setWindows(PluginCall call) {
        JSObject r = new JSObject();
        r.put("at", PlanProvider.write(getContext(), call.getString("data", "")));
        call.resolve(r);
    }
}
