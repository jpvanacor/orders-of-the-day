package io.github.jpvanacor.orders;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;

/**
 * The day's real hours, for Curfew (the phone blocker) to read when its Follow Orders switch is on.
 * One row: "data" (one line per stretch of time, see curfewLines in index.html), "at" (when the app wrote it,
 * epoch milliseconds) and "format". Read-only, and only Curfew gets an answer.
 */
public class PlanProvider extends ContentProvider {
    static final String PREFS = "orders_plan";
    static final String CURFEW = "io.github.jpvanacor.curfew";
    /** Tells Curfew the hours changed. Curfew then reads them here: the message itself carries nothing. */
    static final String ACTION_CHANGED = "io.github.jpvanacor.curfew.ORDERS_CHANGED";
    static final int FORMAT = 1;
    private static final String[] COLUMNS = { "data", "at", "format" };

    /** Keeps the hours the page computed and tells Curfew they changed. Returns when they were written. */
    static long write(Context c, String data) {
        long now = System.currentTimeMillis();
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("data", data == null ? "" : data).putLong("at", now).apply();
        try {
            c.sendBroadcast(new Intent(ACTION_CHANGED).setPackage(CURFEW));
        } catch (RuntimeException e) {
            // Nobody to tell: Curfew also asks by itself a few times a day.
        }
        return now;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        MatrixCursor c = new MatrixCursor(COLUMNS);
        Context ctx = getContext();
        if (ctx == null || !allowed(ctx, caller())) return c;
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long at = p.getLong("at", 0);
        if (at > 0) c.addRow(new Object[] { p.getString("data", ""), at, FORMAT });
        return c;
    }

    private String caller() {
        try {
            return getCallingPackage();
        } catch (RuntimeException e) {
            return null;
        }
    }

    static boolean allowed(Context ctx, String caller) {
        return caller != null && (CURFEW.equals(caller) || caller.equals(ctx.getPackageName()));
    }

    @Override
    public String getType(Uri uri) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
