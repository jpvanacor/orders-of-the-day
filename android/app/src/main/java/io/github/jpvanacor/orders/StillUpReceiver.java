package io.github.jpvanacor.orders;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The still-up check's own moments: the question is due, it was answered, or time is up. */
public class StillUpReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (StillUp.ACTION_ASK.equals(action)) StillUp.ask(context);
        else if (StillUp.ACTION_OK.equals(action)) StillUp.confirm(context);
        else if (StillUp.ACTION_DUE.equals(action)) StillUp.due(context);
    }
}
