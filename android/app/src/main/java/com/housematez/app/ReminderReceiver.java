package com.housematez.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fires when a scheduled reminder alarm goes off. */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String title = intent.getStringExtra("title"), body = intent.getStringExtra("body");
        if (title != null) Reminders.show(ctx, title, body == null ? "" : body);
    }
}
