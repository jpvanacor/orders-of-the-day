package io.github.jpvanacor.orders;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Backup files, through Android's own file picker: the user chooses where the file goes (the phone, Drive, ...)
 * and which file to bring back. No storage permission is needed.
 */
@CapacitorPlugin(name = "OrdersBackup")
public class BackupPlugin extends Plugin {
    /** A backup is a few dozen kilobytes; anything far larger is not one. */
    private static final int MAX_BYTES = 5 * 1024 * 1024;

    @PluginMethod
    public void save(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "orders-backup.json"));
        try {
            startActivityForResult(call, i, "saved");
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no file picker to save with");
        }
    }

    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = picked(result);
        JSObject r = new JSObject();
        if (uri == null) {
            r.put("saved", false);
            call.resolve(r);
            return;
        }
        String text = call.getString("text", "");
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new java.io.IOException("no stream");
            out.write((text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
            out.flush();
        } catch (Exception e) {
            call.reject("Could not write the backup file");
            return;
        }
        r.put("saved", true);
        r.put("name", nameOf(uri));
        call.resolve(r);
    }

    @PluginMethod
    public void open(PluginCall call) {
        // Files that went through a chat app or a download often lose their JSON type, so every file can be picked.
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try {
            startActivityForResult(call, i, "opened");
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no file picker to open with");
        }
    }

    @ActivityCallback
    private void opened(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = picked(result);
        JSObject r = new JSObject();
        if (uri == null) {
            r.put("picked", false);
            call.resolve(r);
            return;
        }
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new java.io.IOException("no stream");
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int n;
            while ((n = in.read(chunk)) != -1) {
                buf.write(chunk, 0, n);
                if (buf.size() > MAX_BYTES) {
                    call.reject("That file is too big to be an Orders backup");
                    return;
                }
            }
            r.put("picked", true);
            r.put("name", nameOf(uri));
            r.put("text", new String(buf.toByteArray(), StandardCharsets.UTF_8));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Could not read that file");
        }
    }

    private static Uri picked(ActivityResult result) {
        if (result == null || result.getResultCode() != Activity.RESULT_OK) return null;
        Intent data = result.getData();
        return data != null ? data.getData() : null;
    }

    private String nameOf(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String name = c.getString(0);
                if (name != null) return name;
            }
        } catch (RuntimeException e) {
            // no name to show
        }
        return "";
    }
}
