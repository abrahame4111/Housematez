package com.housematez.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pings you when roommates add things while the app is closed. A background job (every ~15 minutes, the
 * Android minimum) reads the home's Firestore document and compares it with what the page last reported
 * as seen. The rules and wording mirror web/activity.js (the page sends the templates with the config).
 */
final class ActivityAlerts {
    static final String CHANNEL = "activity";
    private static final int JOB_ID = 1001;
    private static final String PREFS = "housematez";
    private static final String TYPES = "mtnegipksu";
    private static final Map<String, String> SCREEN = new HashMap<>();

    static {
        SCREEN.put("m", "plan");
        SCREEN.put("t", "chores");
        SCREEN.put("n", "notices");
        SCREEN.put("e", "expenses");
        SCREEN.put("g", "guests");
        SCREEN.put("i", "issues");
        SCREEN.put("p", "pantry");
        SCREEN.put("s", "help");
        SCREEN.put("k", "home");
        SCREEN.put("u", "members");
    }

    private ActivityAlerts() {}

    /** The page sends the home, who I am, which alerts are on and the wording; start or stop the job to match. */
    static void configure(Context ctx, String json) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("act_cfg", json).apply();
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        boolean on = false;
        try {
            on = new JSONObject(json).optBoolean("on");
        } catch (Exception ignored) {
            // treated as off
        }
        if (!on) {
            js.cancel(JOB_ID);
            return;
        }
        if (js.getPendingJob(JOB_ID) != null) return;
        js.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(ctx, ActivityJob.class))
                .setPeriodic(15 * 60 * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build());
    }

    /** What the page has already shown (field name -> hash), so the job doesn't repeat it. */
    static void syncSeen(Context ctx, String json) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("act_seen", json).apply();
    }

    static void poll(Context ctx) throws Exception {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject cfg = new JSONObject(sp.getString("act_cfg", "{}"));
        if (!cfg.optBoolean("on") || cfg.optString("code").isEmpty() || cfg.optString("projectId").isEmpty()
                || cfg.optString("refreshToken").isEmpty()) return;

        String token = idToken(cfg);                 // sign in again with the saved refresh token
        if (token == null) return;                   // signed out or revoked: nothing to check
        String base = "https://firestore.googleapis.com/v1/projects/" + cfg.getString("projectId")
                + "/databases/(default)/documents/households/" + URLEncoder.encode(cfg.getString("code"), "UTF-8");
        String me = cfg.optString("uid"), myName = cfg.optString("name");

        // My own membership first: while pending, it is the only thing the rules let me read.
        JSONObject mine = getJson(base + "/members/" + me, token);
        if (mine == null) return;
        JSONObject myFields = mine.optJSONObject("fields");
        if (myFields == null || !"active".equals(typed(myFields, "status"))) return;
        List<String[]> events = new ArrayList<>();
        if (cfg.optBoolean("pending")) {             // approved while the app was closed
            cfg.put("pending", false);
            JSONObject tpl = cfg.optJSONObject("templates");
            JSONObject t = tpl == null ? null : tpl.optJSONObject("u_in");
            if (t != null) {
                Map<String, String> v = new HashMap<>();
                v.put("home", cfg.optString("home", "the home"));
                events.add(new String[]{fill(t.optString("title"), v), fill(t.optString("body"), v), SCREEN.get("u")});
            }
        }

        JSONObject doc = getJson(base, token);       // the records
        JSONObject members = getJson(base + "/members?pageSize=100", token);
        JSONObject fields = doc == null ? new JSONObject() : doc.optJSONObject("fields");
        if (fields == null) fields = new JSONObject();

        // Members come from their own documents: turn each into a "u_<uid>" entry so the same rules apply.
        // A member counts as changed only if their status, role or name changed (see memberCanon in web/logic.js).
        Map<String, String> canon = new HashMap<>();
        JSONArray docs = members == null ? null : members.optJSONArray("documents");
        for (int i = 0; docs != null && i < docs.length(); i++) {
            JSONObject f = docs.getJSONObject(i).optJSONObject("fields");
            if (f == null) continue;
            JSONObject m = new JSONObject();
            m.put("uid", typed(f, "uid")).put("name", typed(f, "name")).put("role", typed(f, "role")).put("status", typed(f, "status"));
            String key = "u_" + typed(f, "uid");
            canon.put(key, typed(f, "status") + "|" + typed(f, "role") + "|" + typed(f, "name"));
            fields.put(key, new JSONObject().put("stringValue", m.toString()));
        }

        String seenJson = sp.getString("act_seen", null);
        JSONObject seen = seenJson == null ? null : new JSONObject(seenJson);   // null = first run: just set the baseline

        Map<String, String> users = new HashMap<>();
        for (Iterator<String> it = fields.keys(); it.hasNext(); ) {
            String k = it.next();
            if (!k.startsWith("u_")) continue;
            JSONObject u = obj(str(fields, k));
            if (u != null && !u.optString("name").isEmpty()) users.put(u.optString("uid", k.substring(2)), u.optString("name"));
        }

        JSONObject newSeen = new JSONObject();
        for (Iterator<String> it = fields.keys(); it.hasNext(); ) {
            String k = it.next(), v = str(fields, k);
            String h = String.valueOf(canon.containsKey(k) ? canon.get(k).hashCode() : v.hashCode());
            newSeen.put(k, h);
            if (seen == null || v.isEmpty() || h.equals(seen.optString(k, null))) continue;
            String[] ev = describe(cfg, k, v, !seen.has(k), users, me, myName);
            if (ev != null) events.add(ev);
        }
        sp.edit().putString("act_seen", newSeen.toString()).putString("act_cfg", cfg.toString()).apply();
        post(ctx, events);
    }

    // ---- signed-in requests ----
    /** A fresh Firebase ID token from the saved refresh token, or null if the sign-in no longer works. */
    private static String idToken(JSONObject cfg) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL("https://securetoken.googleapis.com/v1/token?key=" + cfg.getString("apiKey")).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        c.getOutputStream().write(("grant_type=refresh_token&refresh_token=" + URLEncoder.encode(cfg.getString("refreshToken"), "UTF-8")).getBytes("UTF-8"));
        if (c.getResponseCode() != 200) return null;
        return new JSONObject(readAll(c)).optString("id_token", null);
    }

    /** GET a Firestore URL with the token; null unless the server says OK (404 and 403 both mean "nothing for me"). */
    private static JSONObject getJson(String url, String token) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        c.setRequestProperty("Authorization", "Bearer " + token);
        if (c.getResponseCode() != 200) return null;
        return new JSONObject(readAll(c));
    }

    private static String readAll(HttpURLConnection c) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        }
        return sb.toString();
    }

    /** Value of a typed Firestore string field, or "". */
    private static String typed(JSONObject fields, String k) {
        JSONObject f = fields.optJSONObject(k);
        return f == null ? "" : f.optString("stringValue", "");
    }

    /** One changed field -> {title, body, screen}, or null to stay quiet. Mirrors describeEvent() in web/activity.js. */
    private static String[] describe(JSONObject cfg, String field, String value, boolean isNew,
                                     Map<String, String> users, String me, String myName) throws Exception {
        String type = field.substring(0, Math.max(0, field.indexOf('_')));
        if (type.length() != 1 || TYPES.indexOf(type) < 0) return null;
        JSONObject types = cfg.optJSONObject("types");
        if (types != null && !types.optBoolean(type, true)) return null;
        JSONObject o = obj(value), tpl = cfg.optJSONObject("templates");
        if (o == null || tpl == null) return null;

        Map<String, String> v = new HashMap<>();
        String key = type;
        if (type.equals("u")) {                                    // joins and approvals
            if (field.equals("u_" + me)) {
                if (cfg.optBoolean("pending") && "active".equals(o.optString("status"))) {
                    cfg.put("pending", false);
                    key = "u_in";
                    v.put("home", cfg.optString("home", "the home"));
                } else {
                    return null;
                }
            } else if (cfg.optBoolean("admin") && "pending".equals(o.optString("status")) && !o.optString("uid").equals(me)) {
                key = "u_pending";
                v.put("who", o.optString("name"));
            } else {
                return null;
            }
        } else {
            if (!isNew) return null;                               // edits don't ping
            if (type.equals("m")) {                                // meals store the adder's name
                String by = o.optString("by");
                if (by.isEmpty() || by.equalsIgnoreCase(myName)) return null;
                String k = o.optString("k");
                int bar = k.indexOf('|');
                v.put("who", by);
                int bar2 = k.indexOf('|', bar + 1);              // keys look like date|Slot or date|Slot|id
                v.put("slot", bar >= 0 ? k.substring(bar + 1, bar2 < 0 ? k.length() : bar2) : "");
                v.put("title", o.optString("query"));
                v.put("when", bar > 0 ? whenWord(k.substring(0, bar)) : "");
            } else {
                String by = type.equals("k") ? o.optString("uid") : o.optString("by");
                if (by.isEmpty() || by.equals(me)) return null;
                v.put("who", users.containsKey(by) ? users.get(by) : "Someone");
                v.put("title", o.has("title") ? o.optString("title") : o.optString("name"));
                v.put("amount", o.has("amount") ? money(o.optDouble("amount")) : "");
                if (type.equals("e") && "settle".equals(o.optString("kind"))) {
                    key = "e_settle";
                    String from = o.optString("from");
                    v.put("who", users.containsKey(from) ? users.get(from) : "Someone");
                }
                if (type.equals("g")) v.put("when", o.has("date") ? whenWord(o.optString("date")) : "");
                if (type.equals("t") && me.equals(o.optString("assignee"))) key = "t_mine";
                if (type.equals("s")) {                            // home-help booking: "today 5:00 pm" or ASAP
                    String when = o.optBoolean("asap") ? "ASAP"
                            : (o.has("date") ? whenWord(o.optString("date")) : "") + (o.optString("time").isEmpty() ? "" : " " + time12(o.optString("time")));
                    v.put("when", when);
                    if (me.equals(o.optString("door"))) key = "s_mine";
                }
            }
        }
        JSONObject t = tpl.optJSONObject(key);
        if (t == null) return null;
        return new String[]{fill(t.optString("title"), v), fill(t.optString("body"), v), SCREEN.get(type)};
    }

    private static void post(Context ctx, List<String[]> events) {
        if (events.isEmpty()) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Roommate activity", NotificationManager.IMPORTANCE_DEFAULT));
        if (!nm.areNotificationsEnabled()) return;
        if (events.size() <= 3) {
            for (String[] e : events) show(ctx, nm, e[0], e[1], e[2]);
        } else {                                                   // a burst becomes one summary
            StringBuilder lines = new StringBuilder();
            for (String[] e : events) lines.append(e[0]).append(": ").append(e[1]).append('\n');
            show(ctx, nm, events.size() + " new updates from your flat 👀", lines.toString().trim(), "home");
        }
    }

    private static void show(Context ctx, NotificationManager nm, String title, String body, String screen) {
        int id = (title + body).hashCode();
        Intent open = new Intent(ctx, MainActivity.class).putExtra("open", screen)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(id, new Notification.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_home)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_SOCIAL)
                .build());
    }

    // ---- small helpers ----
    private static String str(JSONObject fields, String k) {
        JSONObject f = fields.optJSONObject(k);
        return f == null ? "" : f.optString("stringValue", "");
    }

    private static JSONObject obj(String s) {
        try {
            return new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    private static String fill(String t, Map<String, String> v) {
        Matcher m = Pattern.compile("\\{(\\w+)\\}").matcher(t);
        StringBuffer sb = new StringBuffer();
        while (m.find()) m.appendReplacement(sb, Matcher.quoteReplacement(v.containsKey(m.group(1)) ? v.get(m.group(1)) : ""));
        m.appendTail(sb);
        return sb.toString();
    }

    private static String money(double d) {
        return d == Math.rint(d) ? "₹" + (long) d : String.format(Locale.US, "₹%.2f", d);
    }

    /** "17:05" -> "5:05 pm" */
    private static String time12(String hm) {
        try {
            String[] p = hm.split(":");
            int h = Integer.parseInt(p[0]), m = Integer.parseInt(p[1]);
            return String.format(Locale.US, "%d:%02d %s", h % 12 == 0 ? 12 : h % 12, m, h < 12 ? "am" : "pm");
        } catch (Exception e) {
            return "";
        }
    }

    private static String whenWord(String ymd) {
        try {
            LocalDate d = LocalDate.parse(ymd);
            long diff = ChronoUnit.DAYS.between(LocalDate.now(), d);
            if (diff == 0) return "today";
            if (diff == 1) return "tomorrow";
            if (diff == -1) return "yesterday";
            return d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.UK);
        } catch (Exception e) {
            return "";
        }
    }
}
