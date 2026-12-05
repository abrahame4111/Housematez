package com.housematez.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Chore reminders. The web app computes the schedule ([{at, title, body}]) and hands it to
 * schedule(); each entry becomes an alarm that shows a notification, even when the app is closed.
 * The last schedule is saved so BootReceiver can restore it after a reboot or app update.
 */
final class Reminders {
    static final String CHANNEL = "chores";
    private static final String PREFS = "housematez";

    private Reminders() {}

    private static PendingIntent alarmIntent(Context ctx, int code, String title, String body, int flags) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        if (title != null) i.putExtra("title", title).putExtra("body", body);
        return PendingIntent.getBroadcast(ctx, code, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    static void schedule(Context ctx, String json) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        int old = sp.getInt("rem_count", 0);
        for (int i = 0; i < old; i++) { // drop the previous schedule
            PendingIntent p = alarmIntent(ctx, i, null, null, PendingIntent.FLAG_NO_CREATE);
            if (p != null) { am.cancel(p); p.cancel(); }
        }
        int n = 0;
        try {
            JSONArray a = new JSONArray(json);
            long now = System.currentTimeMillis();
            for (int i = 0; i < a.length() && n < 60; i++) {
                JSONObject o = a.getJSONObject(i);
                long at = o.getLong("at");
                if (at <= now) continue;
                // Inexact on purpose: no special permission, and a reminder a few minutes late is fine.
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at,
                        alarmIntent(ctx, n, o.getString("title"), o.getString("body"), PendingIntent.FLAG_UPDATE_CURRENT));
                n++;
            }
        } catch (Exception e) {
            Log.e("HouseMatez", "bad reminder schedule", e);
        }
        sp.edit().putString("rem_json", json).putInt("rem_count", n).apply();
    }

    static void restore(Context ctx) {
        String json = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("rem_json", null);
        if (json != null) schedule(ctx, json);
    }

    static void show(Context ctx, String title, String body) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Chore reminders", NotificationManager.IMPORTANCE_DEFAULT));
        if (!nm.areNotificationsEnabled()) return;
        int id = (title + body).hashCode();
        Intent open = new Intent(ctx, MainActivity.class).putExtra("open", "chores")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(id, new Notification.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_home)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_REMINDER)
                .build());
    }
}
