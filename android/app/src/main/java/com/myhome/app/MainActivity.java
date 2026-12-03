package com.myhome.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
    private WebView web;

    /** Home code from a myhome://join?code=... link; the page picks it up. */
    private volatile String pendingInvite;
    /** Screen to open, from tapping a notification. */
    private volatile String pendingOpen;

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
        readIntent(getIntent());
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readIntent(intent);
        web.evaluateJavascript("if (window.checkNative) checkNative();", null);
    }

    private void readIntent(Intent i) {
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
        public String takeInvite() { String r = pendingInvite; pendingInvite = null; return r; }

        @JavascriptInterface
        public String takeOpen() { String r = pendingOpen; pendingOpen = null; return r; }

        /** Opens a web link the person tapped (e.g. a shop's search page). Only https links are allowed. */
        @JavascriptInterface
        public void openUrl(String url) {
            if (url == null || !url.startsWith("https://")) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                    // no app can open it
                }
            });
        }

        /** Opens another app (e.g. Snabbit); if it isn't installed, its Play Store page, or a web page as a last resort. */
        @JavascriptInterface
        public void openApp(String pkg, String fallbackUrl) {
            runOnUiThread(() -> {
                Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
                if (launch != null) { startActivity(launch); return; }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg)));
                } catch (Exception e) {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)));
                }
            });
        }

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
                startActivity(Intent.createChooser(send, "Share"));
            });
        }
    }
}
