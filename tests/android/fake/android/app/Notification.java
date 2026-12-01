package android.app;
import android.content.Context; import java.util.ArrayList; import java.util.List;
public class Notification {
    public static final int VISIBILITY_PUBLIC = 1, GROUP_ALERT_ALL = 0, GROUP_ALERT_SUMMARY = 1, PRIORITY_HIGH = 1, PRIORITY_DEFAULT = 0, DEFAULT_ALL = -1, DEFAULT_SOUND = 1;
    public String channel, title, text, bigText, group; public long when, timeoutAfter; public boolean chronometer, countDown, ongoing, onlyAlertOnce, autoCancel;
    public int groupAlert = GROUP_ALERT_ALL, color; public PendingIntent contentIntent, deleteIntent; public final List<Action> actions = new ArrayList<>();
    public static class Style {}
    public static class BigTextStyle extends Style { CharSequence big; public BigTextStyle bigText(CharSequence c) { big = c; return this; } }
    public static class Action {
        public CharSequence title; public PendingIntent intent;
        public static class Builder { final Action a = new Action(); public Builder(android.graphics.drawable.Icon i, CharSequence t, PendingIntent p) { a.title = t; a.intent = p; } public Action build() { return a; } }
    }
    public static class Builder {
        final Notification n = new Notification();
        public Builder(Context c, String channel) { n.channel = channel; }
        public Builder(Context c) { n.channel = null; }
        public Builder setSmallIcon(int i) { return this; } public Builder setColor(int c) { n.color = c; return this; }
        public Builder setContentTitle(CharSequence t) { n.title = String.valueOf(t); return this; } public Builder setContentText(CharSequence t) { n.text = String.valueOf(t); return this; }
        public Builder setStyle(Style s) { if (s instanceof BigTextStyle) n.bigText = String.valueOf(((BigTextStyle) s).big); return this; }
        public Builder setWhen(long w) { n.when = w; return this; } public Builder setShowWhen(boolean b) { return this; }
        public Builder setUsesChronometer(boolean b) { n.chronometer = b; return this; } public Builder setChronometerCountDown(boolean b) { n.countDown = b; return this; }
        public Builder setOngoing(boolean b) { n.ongoing = b; return this; } public Builder setAutoCancel(boolean b) { n.autoCancel = b; return this; }
        public Builder setOnlyAlertOnce(boolean b) { n.onlyAlertOnce = b; return this; } public Builder setVisibility(int v) { return this; }
        public Builder setContentIntent(PendingIntent p) { n.contentIntent = p; return this; } public Builder setDeleteIntent(PendingIntent p) { n.deleteIntent = p; return this; } public Builder setGroup(String g) { n.group = g; return this; }
        public Builder setGroupAlertBehavior(int g) { n.groupAlert = g; return this; } public Builder setPriority(int p) { return this; } public Builder setDefaults(int d) { return this; }
        public Builder addAction(Action a) { n.actions.add(a); return this; } public Builder setTimeoutAfter(long ms) { n.timeoutAfter = ms; return this; }
        public Notification build() { return n; }
    }
}
