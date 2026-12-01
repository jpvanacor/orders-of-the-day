package io.github.jpvanacor.orders;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The live notification's own alarm: a block starts or a heads-up comes due. */
public class LiveReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        LiveNow.tick(context, true);
    }
}
