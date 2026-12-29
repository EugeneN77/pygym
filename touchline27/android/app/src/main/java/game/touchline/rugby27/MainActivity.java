package game.touchline.rugby27;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Rect;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.Display;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.function.Supplier;

/** Shows the game, which is a web page kept inside the app. Nothing is ever loaded from the network. */
public final class MainActivity extends Activity {
    /** A made-up address reserved by Android for pages that live inside an app. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final Map<String, String> TYPES = Map.of(
            "html", "text/html", "js", "text/javascript", "css", "text/css", "txt", "text/plain", "json", "application/json",
            "webp", "image/webp", "png", "image/png", "woff2", "font/woff2", "bin", "application/octet-stream");

    /** Two crashes closer together than this, in milliseconds, mean that starting again will not help. */
    private static final long TOO_SOON = 60_000;

    /** The thumb that steers often starts at the left edge, where a swipe would go back. So many dp of it belong to the game. Back still works from the right edge. */
    private static final int EDGE = 48;

    /** Refreshes of the screen in a second. The game never draws more often, and a screen that rests keeps the phone cool. */
    private static final float RATE = 60;

    /** Null only once the page has crashed for good. */
    private WebView web;
    private long lastClosed = -TOO_SOON;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window window = getWindow();
        WindowManager.LayoutParams look = window.getAttributes();
        look.preferredRefreshRate = calmRate();
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            look.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        }
        window.setAttributes(look);
        showGame("");
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
    }

    /** The rate of this screen that comes closest to RATE, because older Androids take none that the screen does not have to the last digit. 0 leaves it to Android. */
    @SuppressWarnings("deprecation")
    private float calmRate() {
        Display display = Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay();
        if (display == null) return 0;
        float best = 0;
        for (Display.Mode mode : display.getSupportedModes()) {
            if (Math.abs(mode.getRefreshRate() - RATE) < Math.abs(best - RATE)) best = mode.getRefreshRate();
        }
        return Math.abs(best - RATE) < 2 ? best : 0;
    }

    /** Opens the game. The query tells it why the last page was closed, if it was. */
    @SuppressLint("SetJavaScriptEnabled")
    private void showGame(String query) {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 29, 20));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // keeps the last results
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setSupportZoom(false);
        settings.setTextZoom(100); // large system text would push buttons off the screen
        web.setWebViewClient(new GameClient());
        web.addJavascriptInterface(new Touch(), "tl27Touch");
        web.addJavascriptInterface(new Phone(), "tl27Phone");
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // the page before this one may have set it
        if (Build.VERSION.SDK_INT >= 29) {
            int strip = Math.round(EDGE * getResources().getDisplayMetrics().density);
            web.addOnLayoutChangeListener((view, left, top, right, bottom, l, t, r, b) ->
                    view.setSystemGestureExclusionRects(Collections.singletonList(new Rect(0, 0, strip, bottom - top))));
        }
        setContentView(web);
        web.loadUrl(HOME + query);
    }

    /** The page crashes again and again. Says so instead of trying forever. */
    private void showStopped() {
        web = null;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        TextView text = new TextView(this);
        text.setText(R.string.stopped);
        text.setTextSize(20);
        text.setTextColor(Color.rgb(243, 246, 241));
        text.setGravity(Gravity.CENTER);
        text.setPadding(96, 48, 96, 48);
        setContentView(text);
    }

    /** Lets the game step back a screen, and closes the app when it is already on the menu. */
    private void goBack() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("!!(window.__tl27 && window.__tl27.back && window.__tl27.back())", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    /** Before Android 13. Newer versions use the callback registered above. */
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        goBack();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    /** Lets the game tap the player's thumb, with the touch feedback that Android gives for a long press or a key. That needs no permission. */
    private final class Touch {
        /** Two taps closer together than this, in milliseconds, would feel like a buzz. */
        private static final long APART = 80;
        private long last = -APART;

        @JavascriptInterface
        public synchronized void feel(String kind) {
            int tap;
            if ("tackle".equals(kind)) tap = HapticFeedbackConstants.LONG_PRESS;
            else if ("kick".equals(kind)) tap = HapticFeedbackConstants.VIRTUAL_KEY;
            else return;
            long now = SystemClock.elapsedRealtime();
            if (now - last < APART) return;
            last = now;
            runOnUiThread(() -> {
                if (web != null) web.performHapticFeedback(tap);
            });
        }
    }

    /** Tells the game how warm the phone is, so that it can draw less in time. None of this needs a permission. */
    private final class Phone {
        @JavascriptInterface
        public String heat() {
            PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
            return "{\"status\":" + ask(() -> Build.VERSION.SDK_INT >= 29 ? (float) power.getCurrentThermalStatus() : Float.NaN)
                    + ",\"headroom\":" + ask(() -> Build.VERSION.SDK_INT >= 30 ? power.getThermalHeadroom(10) : Float.NaN)
                    + ",\"battery\":" + ask(this::battery) + ",\"saver\":" + power.isPowerSaveMode() + "}";
        }

        /** The last report about the battery stays with Android, so nobody has to be registered for the next. */
        private float battery() {
            Intent report = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int tenths = report == null ? Integer.MIN_VALUE : report.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE);
            return tenths == Integer.MIN_VALUE ? Float.NaN : tenths / 10f;
        }

        /** One number for the page. One that this phone cannot give takes none of the others with it. */
        private String ask(Supplier<Float> number) {
            try {
                float value = number.get();
                return Float.isNaN(value) || Float.isInfinite(value) ? "null" : String.valueOf(value);
            } catch (RuntimeException unknown) {
                return "null";
            }
        }

        /** Whether the screen has to stay on. In the menus it may sleep as usual. */
        @JavascriptInterface
        public void awake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }

    private final class GameClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String path = request.getUrl().getPath();
            boolean ours = "https".equals(request.getUrl().getScheme()) && HOST.equals(request.getUrl().getHost());
            if (ours && path != null && path.length() > 1 && !path.contains("..")) {
                String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
                if (type != null) {
                    try {
                        return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200, "OK",
                                Collections.singletonMap("Cache-Control", "no-store"), getAssets().open("www" + path));
                    } catch (IOException missing) {
                        // Falls through to "not found".
                    }
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        /** Never leaves the game. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost());
        }

        /** Android closed the page to free memory, or it crashed. Start it again rather than close the app. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view == web) {
                long now = SystemClock.elapsedRealtime();
                boolean again = now - lastClosed < TOO_SOON;
                lastClosed = now;
                web.destroy();
                if (again) showStopped();
                else showGame(detail.didCrash() ? "?closed=crash" : "?closed=memory");
            }
            return true;
        }
    }
}
