package android.app;
public class NotificationChannel {
    public final String id; public final CharSequence name; public final int importance; public boolean badge = true; public android.net.Uri sound;
    public NotificationChannel(String id, CharSequence name, int importance) { this.id = id; this.name = name; this.importance = importance; }
    public void setDescription(String d) {} public void enableVibration(boolean b) {} public void enableLights(boolean b) {} public void setLightColor(int c) {}
    public void setShowBadge(boolean b) { badge = b; } public void setLockscreenVisibility(int v) {}
    public void setSound(android.net.Uri u, android.media.AudioAttributes a) { sound = u; }
    public String getId() { return id; }
    public boolean blocked = false;
    public int getImportance() { return blocked ? 0 : importance; }
}
