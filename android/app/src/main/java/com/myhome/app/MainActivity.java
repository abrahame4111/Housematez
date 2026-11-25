package com.myhome.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private WebView web;

    /** Items the service added to the cart (JSON array); the page picks them up and hides them. */
    static volatile String pendingResult;
    /** Home code from a myhome://join?code=... link; the page picks it up. */
    private volatile String pendingInvite;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        // Android 15+ draws apps edge-to-edge; this wrapper keeps the page clear of the system bars.
        FrameLayout root = new FrameLayout(this);
        root.setFitsSystemWindows(true);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        // Match the page: cream in light mode (dark status/navigation icons), deep green in dark mode (light icons).
        boolean night = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        root.setBackgroundColor(night ? 0xFF0E1D16 : 0xFFF7F2E5);
        root.setSystemUiVisibility(night ? 0 : (View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // Without a WebChromeClient, JS alert()/confirm() dialogs are silently dropped.
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        readInvite(getIntent());
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readInvite(intent);
        web.evaluateJavascript("if (window.checkNative) checkNative();", null);
    }

    /** Screen to open, from tapping a reminder notification. */
    private volatile String pendingOpen;

    private void readInvite(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u != null && "myhome".equals(u.getScheme())) pendingInvite = u.getQueryParameter("code");
        if (i != null && i.getStringExtra("open") != null) pendingOpen = i.getStringExtra("open");
    }

    @Override
    public void onBackPressed() {
        // Let the page handle Back first (close a sheet, leave a sub-screen); otherwise send the app to the background.
        web.evaluateJavascript("window.handleBack ? window.handleBack() : false", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    /** Called from the web app (window.Android.*). Runs on a binder thread. */
    private class Bridge {
        @JavascriptInterface
        public String takeResult() { String r = pendingResult; pendingResult = null; return r; }

        @JavascriptInterface
        public String takeInvite() { String r = pendingInvite; pendingInvite = null; return r; }

        @JavascriptInterface
        public String takeOpen() { String r = pendingOpen; pendingOpen = null; return r; }

        /** Which home and alerts to watch for roommate activity (starts or stops the background check). */
        @JavascriptInterface
        public void setActivity(String json) { ActivityAlerts.configure(getApplicationContext(), json); }

        /** What the page has already shown, so the background check doesn't repeat it. */
        @JavascriptInterface
        public void syncSeen(String json) { ActivityAlerts.syncSeen(getApplicationContext(), json); }

        /** The page sends its whole reminder schedule as JSON; it replaces the previous one. */
        @JavascriptInterface
        public void setReminders(String json) { Reminders.schedule(getApplicationContext(), json); }

        @JavascriptInterface
        public void testNotification(String title, String body) { Reminders.show(getApplicationContext(), title, body); }

        @JavascriptInterface
        public boolean notificationsAllowed() {
            return getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
        }

        /** Android 13+ needs a one-time runtime permission for notifications. */
        @JavascriptInterface
        public void askNotifications() {
            runOnUiThread(() -> {
                if (android.os.Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 7);
                }
            });
        }

        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(send, "Invite a roommate"));
            });
        }

        @JavascriptInterface
        public void pay(String shop) {
            runOnUiThread(() -> {
                if (OrderService.instance == null) {
                    Toast.makeText(MainActivity.this,
                            "Turn on 'MyHome auto-add' in Accessibility first.", Toast.LENGTH_LONG).show();
                    startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                    return;
                }
                OrderService.instance.beginPay(shop);
            });
        }

        @JavascriptInterface
        public void order(String shop, String itemsJson) {
            runOnUiThread(() -> {
                try {
                    JSONArray arr = new JSONArray(itemsJson);
                    List<String> items = new ArrayList<>();
                    for (int i = 0; i < arr.length(); i++) items.add(arr.getString(i));
                    if (OrderService.instance == null) {
                        Toast.makeText(MainActivity.this,
                                "Turn on 'MyHome auto-add' in Accessibility, then press Order again.",
                                Toast.LENGTH_LONG).show();
                        startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                        return;
                    }
                    OrderService.instance.begin(shop, items);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Order failed: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
    }
}
