package android.content;
import java.util.HashMap; import java.util.Map;
public class Context {
    public static final String NOTIFICATION_SERVICE = "notification", ALARM_SERVICE = "alarm"; public static final int MODE_PRIVATE = 0;
    public final android.app.NotificationManager nm = new android.app.NotificationManager();
    public final android.app.AlarmManager am = new android.app.AlarmManager();
    public final Map<String, FakePrefs> prefs = new HashMap<>();
    public Object getSystemService(String n) { return NOTIFICATION_SERVICE.equals(n) ? nm : ALARM_SERVICE.equals(n) ? am : null; }
    public SharedPreferences getSharedPreferences(String name, int mode) { FakePrefs p = prefs.get(name); if (p == null) { p = new FakePrefs(); prefs.put(name, p); } return p; }
    public Context getApplicationContext() { return this; }
    public String getPackageName() { return "io.github.jpvanacor.orders"; }
}
