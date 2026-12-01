package android.app;
import java.util.ArrayList; import java.util.LinkedHashMap; import java.util.List; import java.util.Map;
public class NotificationManager {
    public static final int IMPORTANCE_HIGH = 4, IMPORTANCE_DEFAULT = 3, IMPORTANCE_NONE = 0;
    public boolean enabled = true;
    public boolean areNotificationsEnabled() { return enabled; }
    public final Map<Integer, Notification> shown = new LinkedHashMap<>();
    public final Map<String, NotificationChannel> channels = new LinkedHashMap<>();
    public final List<String> log = new ArrayList<>();
    public void notify(int id, Notification n) {
        if (!channels.containsKey(n.channel)) throw new IllegalStateException("no channel " + n.channel);
        boolean update = shown.containsKey(id);
        // Android's rule for a sound: not an update flagged "only alert once", and not a group child whose alerts go to the summary.
        boolean rings = !(update && n.onlyAlertOnce) && !(n.group != null && n.groupAlert == Notification.GROUP_ALERT_SUMMARY);
        shown.put(id, n);
        log.add((rings ? "RING " : "quiet ") + id + " " + n.title);
    }
    public void cancel(int id) { if (shown.remove(id) != null) log.add("cancel " + id); }
    public NotificationChannel getNotificationChannel(String id) { return channels.get(id); }
    public void createNotificationChannel(NotificationChannel c) { if (!channels.containsKey(c.id)) channels.put(c.id, c); }
    public android.service.notification.StatusBarNotification[] getActiveNotifications() {
        android.service.notification.StatusBarNotification[] a = new android.service.notification.StatusBarNotification[shown.size()];
        int i = 0; for (Integer id : shown.keySet()) a[i++] = new android.service.notification.StatusBarNotification(id);
        return a;
    }
}
