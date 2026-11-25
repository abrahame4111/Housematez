package com.myhome.app;

import android.accessibilityservice.AccessibilityService;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Toast;

import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * For each grocery item: opens the delivery app's search page via its web link, waits for the
 * results, and taps the first "ADD" button. It never opens the cart or checks out.
 *
 * The screen matching is the fragile part: if the apps change their UI, adjust findAdd().
 * Run `adb logcat -s MyHome` to see what the service sees.
 */
public class OrderService extends AccessibilityService {
    static OrderService instance;
    private static final String TAG = "MyHome";
    private static final long ITEM_TIMEOUT_MS = 15000;

    private final Handler h = new Handler(Looper.getMainLooper());
    private List<String> queue = new ArrayList<>();
    private final List<String> skipped = new ArrayList<>();
    private final List<String> addedItems = new ArrayList<>();
    private String pkg, urlTemplate;
    private int idx, added;
    private long itemStart;
    private boolean running;

    @Override protected void onServiceConnected() { instance = this; }
    @Override public boolean onUnbind(Intent i) { instance = null; running = false; return super.onUnbind(i); }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) { /* we poll instead */ }
    @Override public void onInterrupt() { running = false; }

    void begin(String shop, List<String> items) {
        pkg = blinkitPackage();
        urlTemplate = "https://blinkit.com/s/?q=";
        queue = items; idx = 0; added = 0; skipped.clear(); addedItems.clear(); running = true;
        next();
    }

    // ---- Pay now: open the cart and move to the payment screen. Never presses Pay / Place order. ----
    private static final java.util.regex.Pattern PROCEED = java.util.regex.Pattern.compile("(?i)^\\s*proceed.*");
    private static final java.util.regex.Pattern CART = java.util.regex.Pattern.compile("(?i).*\\bcart\\b.*");
    private static final java.util.regex.Pattern NEVER = java.util.regex.Pattern.compile(
            "(?i).*(place order|pay now|confirm order|\\badd\\b|empty|remove|clear).*");
    private boolean payMode;
    private int payClicks;

    void beginPay(String shop) {
        pkg = blinkitPackage();
        Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
        if (i == null) { toast("Install the app (" + pkg + ") first."); return; }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(i);
        running = true; payMode = true; payClicks = 0; itemStart = System.currentTimeMillis();
        h.postDelayed(this::payPoll, 2500);
    }

    private void payPoll() {
        if (!running || !payMode) return;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root != null && pkg.contentEquals(String.valueOf(root.getPackageName()))) {
            boolean proceed = true;
            AccessibilityNodeInfo n = findLabel(root, PROCEED);
            if (n == null) { proceed = false; n = findLabel(root, CART); }
            if (n != null && n.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                payClicks++;
                itemStart = System.currentTimeMillis();
                if (proceed || payClicks >= 3) { endPay(); return; }
                h.postDelayed(this::payPoll, 2000);
                return;
            }
        }
        if (System.currentTimeMillis() - itemStart > 20000) {
            if (root != null) dump(root, 0);
            running = false; payMode = false;
            toast("Couldn't find the cart button. Open the cart in the app yourself.");
            return;
        }
        h.postDelayed(this::payPoll, 700);
    }

    private void endPay() {
        running = false; payMode = false;
        toast("Payment screen opened. MyHome turned itself off so GPay works. Check the order, then tap Pay yourself.");
        offForPayment();
    }

    /** GPay and other UPI apps refuse to pay while any accessibility service is on, so step aside once the cart is open.
     *  Turning it back on stays the user's own action (Accessibility settings). */
    private void offForPayment() {
        h.postDelayed(() -> { try { disableSelf(); } catch (Exception e) { Log.w(TAG, "disableSelf failed", e); } }, 1500);
    }

    /** First clickable node whose text/description matches p and not the NEVER list. */
    private AccessibilityNodeInfo findLabel(AccessibilityNodeInfo n, java.util.regex.Pattern p) {
        if (n == null) return null;
        for (CharSequence s : new CharSequence[]{n.getText(), n.getContentDescription()}) {
            if (s == null) continue;
            String t = s.toString().trim();
            if (p.matcher(t).matches() && !NEVER.matcher(t).matches()) {
                AccessibilityNodeInfo c = n;
                while (c != null && !c.isClickable()) c = c.getParent();
                if (c != null) return c;
            }
        }
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo r = findLabel(n.getChild(i), p);
            if (r != null) return r;
        }
        return null;
    }

    /** Regular Blinkit if installed, else the Lite build. */
    private String blinkitPackage() {
        return installed("com.grofers.customerapp") ? "com.grofers.customerapp" : "com.grofers.customerapp.lit";
    }

    private boolean installed(String p) {
        try { getPackageManager().getPackageInfo(p, 0); return true; } catch (Exception e) { return false; }
    }

    private void next() {
        if (!running) return;
        if (idx >= queue.size()) { finish(); return; }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(urlTemplate + URLEncoder.encode(queue.get(idx), "UTF-8")));
            i.setPackage(pkg);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(i);
        } catch (ActivityNotFoundException ex) {
            running = false;
            toast("Install the app (" + pkg + ") or sign in to it first.");
            return;
        } catch (Exception ex) { running = false; return; }
        itemStart = System.currentTimeMillis();
        h.postDelayed(this::poll, 2500); // give the app time to open and load results
    }

    private void poll() {
        if (!running) return;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root != null && pkg.contentEquals(String.valueOf(root.getPackageName()))) {
            AccessibilityNodeInfo add = findAdd(root);
            if (add != null && add.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                addedItems.add(queue.get(idx));
                added++; idx++;
                h.postDelayed(this::next, 1500);
                return;
            }
        }
        if (System.currentTimeMillis() - itemStart > ITEM_TIMEOUT_MS) {
            if (root != null) dump(root, 0);
            skipped.add(queue.get(idx)); idx++;
            next();
            return;
        }
        h.postDelayed(this::poll, 700);
    }

    /** First clickable node whose text/description is exactly "ADD". */
    private AccessibilityNodeInfo findAdd(AccessibilityNodeInfo n) {
        if (n == null) return null;
        CharSequence t = n.getText(), d = n.getContentDescription();
        boolean match = (t != null && "ADD".equalsIgnoreCase(t.toString().trim()))
                || (d != null && "ADD".equalsIgnoreCase(d.toString().trim()));
        if (match) {
            AccessibilityNodeInfo c = n;
            while (c != null && !c.isClickable()) c = c.getParent();
            if (c != null) return c;
        }
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo r = findAdd(n.getChild(i));
            if (r != null) return r;
        }
        return null;
    }

    private void dump(AccessibilityNodeInfo n, int depth) { // debug aid for tuning findAdd()
        if (n == null || depth > 25) return;
        Log.d(TAG, "  ".repeat(depth) + n.getClassName() + " text=" + n.getText()
                + " desc=" + n.getContentDescription() + " id=" + n.getViewIdResourceName()
                + " click=" + n.isClickable());
        for (int i = 0; i < n.getChildCount(); i++) dump(n.getChild(i), depth + 1);
    }

    private void finish() {
        running = false;
        String msg = "Added " + added + " of " + queue.size() + " items. MyHome turned itself off so GPay works; open the Blinkit cart to check out."
                + (skipped.isEmpty() ? "" : " Skipped: " + String.join(", ", skipped));
        toast(msg);
        offForPayment();   // off long before GPay starts: UPI apps check for accessibility services when they launch
        MainActivity.pendingResult = new org.json.JSONArray(addedItems).toString(); // page hides these items
        Intent back = new Intent(this, MainActivity.class);
        back.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(back);
    }

    private void toast(String s) { Toast.makeText(getApplicationContext(), s, Toast.LENGTH_LONG).show(); }
}
