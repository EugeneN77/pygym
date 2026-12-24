package com.testrugby.game;

import android.app.Activity;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;

/** Runs the bundled web game full screen. Files come from the APK, so it needs no internet access. */
public class GameActivity extends Activity {
    private static final String HOST = "game.invalid", START = "https://" + HOST + "/index.html";
    private static final Map<String, String> TYPES = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css",
            "webp", "image/webp", "woff2", "font/woff2", "bin", "application/octet-stream");
    private WebView web;
    private float[] safe = new float[4];

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        open();
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(0xff0b0f14);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                Log.println(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO, "TestRugby", m.message() + " @" + m.lineNumber());
                return true;
            }
        });
        // keep the score and buttons clear of the camera cut-out
        web.setOnApplyWindowInsetsListener((v, in) -> {
            DisplayCutout c = Build.VERSION.SDK_INT >= 28 ? in.getDisplayCutout() : null;
            float d = getResources().getDisplayMetrics().density;
            safe = c == null ? new float[4] : new float[] {c.getSafeInsetLeft() / d, c.getSafeInsetTop() / d, c.getSafeInsetRight() / d, c.getSafeInsetBottom() / d};
            sendSafe();
            return in;
        });
        // the joystick sits by the left edge: do not let Android take that thumb for its back swipe
        if (Build.VERSION.SDK_INT >= 29) web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            float d = getResources().getDisplayMetrics().density;
            v.setSystemGestureExclusionRects(Collections.singletonList(new Rect(0, Math.max(0, b - t - Math.round(200 * d)), Math.round(64 * d), b - t)));
        });
        setContentView(web);
        web.requestFocus();
        fullScreen();
        web.loadUrl(START);
    }

    private void sendSafe() {
        web.evaluateJavascript(String.format(Locale.ROOT, "(s=>{s.setProperty('--sl','%.1fpx');s.setProperty('--st','%.1fpx');s.setProperty('--sr','%.1fpx');s.setProperty('--sb','%.1fpx');dispatchEvent(new Event('resize'))})(document.documentElement.style)",
                safe[0], safe[1], safe[2], safe[3]), null);
    }

    private void fullScreen() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) fullScreen(); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    /** Back pauses, resumes or returns to the menu; from the menu it leaves the game. */
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.__game&&__game.back&&__game.back())", handled -> { if (!"true".equals(handled)) finish(); });
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            String path = q.getUrl().getPath(), file = path == null ? "" : path.substring(1);
            if (HOST.equals(q.getUrl().getHost()) && !file.contains("..")) {
                String type = TYPES.get(file.substring(file.lastIndexOf('.') + 1));
                try { return new WebResourceResponse(type, "text/html".equals(type) || "text/css".equals(type) || "text/javascript".equals(type) ? "utf-8" : null, getAssets().open(file)); }
                catch (IOException e) { Log.w("TestRugby", "missing " + file); }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) { return true; }
        @Override public void onPageFinished(WebView v, String url) { sendSafe(); }
        /** Android may kill the page to free memory: start it again instead of crashing. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { v.destroy(); if (!isFinishing() && !isDestroyed()) open(); return true; }
    }
}
