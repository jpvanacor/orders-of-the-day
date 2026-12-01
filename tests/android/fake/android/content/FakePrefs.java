package android.content;
import java.util.HashMap; import java.util.Map;
public class FakePrefs implements SharedPreferences {
    public final Map<String, Object> m = new HashMap<>();
    public String getString(String k, String d) { Object v = m.get(k); return v instanceof String ? (String) v : d; }
    public long getLong(String k, long d) { Object v = m.get(k); return v instanceof Long ? (Long) v : d; }
    public int getInt(String k, int d) { Object v = m.get(k); return v instanceof Integer ? (Integer) v : d; }
    public boolean getBoolean(String k, boolean d) { Object v = m.get(k); return v instanceof Boolean ? (Boolean) v : d; }
    public Editor edit() {
        final Map<String, Object> put = new HashMap<>(); final java.util.Set<String> del = new java.util.HashSet<>();
        return new Editor() {
            public Editor putString(String k, String v) { put.put(k, v); return this; }
            public Editor putLong(String k, long v) { put.put(k, v); return this; }
            public Editor putInt(String k, int v) { put.put(k, v); return this; }
            public Editor putBoolean(String k, boolean v) { put.put(k, v); return this; }
            public Editor remove(String k) { del.add(k); return this; }
            public void apply() { for (String k : del) m.remove(k); m.putAll(put); }   // like Android: removals first, then puts
        };
    }
}
