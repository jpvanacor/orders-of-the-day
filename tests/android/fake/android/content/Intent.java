package android.content;
import java.util.HashMap; import java.util.Map;
public class Intent {
    public final Class<?> target; public String action, pkg; public final Map<String, String> extras = new HashMap<>();
    public Intent(Context c, Class<?> cls) { target = cls; }
    public Intent(String action) { target = null; this.action = action; }
    public Intent setPackage(String p) { pkg = p; return this; }
    public Intent setAction(String a) { action = a; return this; }
    public Intent putExtra(String k, String v) { extras.put(k, v); return this; }
    public String getAction() { return action; }
    public String getStringExtra(String k) { return extras.get(k); }
}
