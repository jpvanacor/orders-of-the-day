package io.github.jpvanacor.orders;

import android.content.Context;
import android.content.FakePrefs;
import android.content.Intent;
import android.database.MatrixCursor;
import android.net.Uri;

/**
 * Runs the real PlanProvider against the small fake of Android: the hours are kept, Curfew is told, and only Curfew
 * (and Orders itself) gets them back.
 */
public class PlanSim {
    static int fails = 0, checks = 0;
    static void ok(boolean c, String m) { checks++; if (!c) { fails++; System.out.println("  FAIL " + m); } }
    static final Uri URI = Uri.parse("content://io.github.jpvanacor.orders.plan/windows");

    static MatrixCursor ask(PlanProvider p, String caller) {
        p.caller = caller;
        return (MatrixCursor) p.query(URI, null, null, null, null);
    }

    public static void main(String[] a) {
        Context c = new Context();
        PlanProvider p = new PlanProvider();
        p.context = c;
        ok(p.onCreate(), "the provider starts");

        MatrixCursor r = ask(p, PlanProvider.CURFEW);
        ok(r.getCount() == 0 && String.join(",", r.columns).equals("data,at,format"), "before the app wrote anything: the columns, no row");

        long before = System.currentTimeMillis();
        long at = PlanProvider.write(c, "S|1|2\nN|3|4");
        FakePrefs prefs = (FakePrefs) c.getSharedPreferences(PlanProvider.PREFS, 0);
        ok(at >= before && prefs.getLong("at", 0) == at && "S|1|2\nN|3|4".equals(prefs.getString("data", null)), "the hours are kept with the time they were written");
        ok(c.sent.size() == 1, "one message is sent");
        Intent i = c.sent.get(0);
        ok("io.github.jpvanacor.curfew.ORDERS_CHANGED".equals(i.action) && "io.github.jpvanacor.curfew".equals(i.pkg) && i.extras.isEmpty(),
            "to Curfew only, and it carries nothing: " + i.action + " -> " + i.pkg);

        r = ask(p, PlanProvider.CURFEW);
        ok(r.getCount() == 1 && "S|1|2\nN|3|4".equals(r.rows.get(0)[0]) && Long.valueOf(at).equals(r.rows.get(0)[1]) && Integer.valueOf(1).equals(r.rows.get(0)[2]),
            "Curfew gets the hours, when they were written and the format");
        ok(ask(p, "io.github.jpvanacor.orders").getCount() == 1, "Orders itself gets them too");
        ok(ask(p, "com.example.other").getCount() == 0, "another app gets no row");
        ok(ask(p, "io.github.jpvanacor.curfew.fake").getCount() == 0, "a name that only starts like Curfew's gets no row");
        ok(ask(p, null).getCount() == 0, "no caller: no row");
        ok(ask(p, "!").getCount() == 0, "a caller that can't be told: no row");
        p.context = null;
        ok(ask(p, PlanProvider.CURFEW).getCount() == 0, "no context yet: no row");
        p.context = c;

        ok(p.insert(URI, null) == null && p.update(URI, null, null, null) == 0 && p.delete(URI, null, null) == 0 && p.getType(URI) == null, "nothing in it can be changed from outside");
        ok(ask(p, PlanProvider.CURFEW).getCount() == 1 && "S|1|2\nN|3|4".equals(prefs.getString("data", null)), "and it is as it was");

        PlanProvider.write(c, null);
        ok("".equals(prefs.getString("data", null)) && c.sent.size() == 2, "no hours: kept as empty, Curfew still told");
        r = ask(p, PlanProvider.CURFEW);
        ok(r.getCount() == 1 && "".equals(r.rows.get(0)[0]), "and Curfew reads the empty plan");

        c.sendFails = true;
        long at2 = PlanProvider.write(c, "W|5|6");
        ok(at2 > 0 && "W|5|6".equals(prefs.getString("data", null)) && c.sent.size() == 2, "the message can't be sent: the hours are kept all the same");

        System.out.println(fails == 0 ? "plan sim: " + checks + " checks passed" : "plan sim: " + fails + " of " + checks + " checks FAILED");
        if (fails > 0) System.exit(1);
    }
}
