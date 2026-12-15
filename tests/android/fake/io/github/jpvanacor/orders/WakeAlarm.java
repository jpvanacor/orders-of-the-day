package io.github.jpvanacor.orders;
/** What LiveNow needs from the wake alarm: the intent that opens the app. */
final class WakeAlarm {
    static android.app.PendingIntent showIntent(android.content.Context c) { return android.app.PendingIntent.getActivity(c, 7103, new android.content.Intent(c, Object.class), android.app.PendingIntent.FLAG_IMMUTABLE); }
}
