package android.content;
import android.database.Cursor; import android.net.Uri;
/** The provider's surroundings: the app it lives in, and which app is asking right now (null: nobody; "!": it can't be told). */
public abstract class ContentProvider {
    public Context context; public String caller;
    public final Context getContext() { return context; }
    public final String getCallingPackage() { if ("!".equals(caller)) throw new SecurityException("unknown caller"); return caller; }
    public abstract boolean onCreate();
    public abstract Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder);
    public abstract String getType(Uri uri);
    public abstract Uri insert(Uri uri, ContentValues values);
    public abstract int delete(Uri uri, String selection, String[] selectionArgs);
    public abstract int update(Uri uri, ContentValues values, String selection, String[] selectionArgs);
}
