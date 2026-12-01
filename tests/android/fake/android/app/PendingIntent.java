package android.app;
import android.content.Context; import android.content.Intent;
public class PendingIntent {
    public static final int FLAG_UPDATE_CURRENT = 1 << 27, FLAG_IMMUTABLE = 1 << 26;
    public final int req; public final Intent intent;
    PendingIntent(int req, Intent i) { this.req = req; this.intent = i; }
    public static PendingIntent getBroadcast(Context c, int req, Intent i, int flags) { if ((flags & FLAG_IMMUTABLE) == 0) throw new IllegalArgumentException("mutability flag missing"); return new PendingIntent(req, i); }
    public static PendingIntent getActivity(Context c, int req, Intent i, int flags) { return getBroadcast(c, req, i, flags); }
    @Override public boolean equals(Object o) { return o instanceof PendingIntent && ((PendingIntent) o).req == req; }
    @Override public int hashCode() { return req; }
}
