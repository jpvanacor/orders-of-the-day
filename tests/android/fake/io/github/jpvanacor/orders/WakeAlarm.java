package io.github.jpvanacor.orders;
/** What LiveNow and StillUp need from the wake alarm: the intent that opens the app, and the ring after a missed check (recorded). */
final class WakeAlarm {
    static final java.util.List<String> rings = new java.util.ArrayList<>();
    static android.app.PendingIntent showIntent(android.content.Context c) { return android.app.PendingIntent.getActivity(c, 7103, new android.content.Intent(c, Object.class), android.app.PendingIntent.FLAG_IMMUTABLE); }
    static void ringAgain(android.content.Context c, boolean test) { rings.add(test ? "test" : "real"); }
}
