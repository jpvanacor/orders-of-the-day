package io.github.jpvanacor.orders;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The live notification's own alarm (a block starts or a heads-up comes due), and its Done button. */
public class LiveReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent != null && LiveNow.ACTION_DONE.equals(intent.getAction())) {
            LiveNow.done(context, intent.getStringExtra(LiveNow.EXTRA_REF));
            LivePlugin.donePressed();
            return;
        }
        LiveNow.tick(context, true);
    }
}
