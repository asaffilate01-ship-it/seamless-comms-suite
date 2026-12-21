package uk.co.itechlounge.omniqora.screens;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

/** A fixed-origin player. Device management, including kiosk allowlisting, remains with the operator. */
public final class PlayerActivity extends Activity {
    private static final String PLAYER = "https://omniqora.itechlounge.co.uk/screens-player";
    private WebView browser;
    private TextView error;
    private boolean failed;
    private final Runnable retry = () -> {
        if (browser != null && !isFinishing() && failed) {
            failed = false;
            browser.loadUrl(PLAYER);
        }
    };

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        browser = new WebView(this);
        setContentView(browser);
        error = new TextView(this);
        error.setGravity(Gravity.CENTER);
        error.setTextSize(22);
        error.setText("Omniqora Screens\nUnable to load the player. Retrying…");
        error.setBackgroundColor(0xff11142b);
        error.setTextColor(0xffffffff);
        error.setVisibility(View.GONE);
        addContentView(error, new android.view.ViewGroup.LayoutParams(-1,-1));

        WebView.setWebContentsDebuggingEnabled(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(browser, false);
        WebSettings settings = browser.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(false);
        browser.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return !req.isForMainFrame() || !PLAYER.equals(req.getUrl().toString());
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError e) {
                if (req.isForMainFrame()) showError();
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest req, WebResourceResponse res) {
                if (req.isForMainFrame()) showError();
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (PLAYER.equals(url) && !failed) error.setVisibility(View.GONE);
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                if (browser == v) {
                    v.removeCallbacks(retry);
                    ((android.view.ViewGroup)v.getParent()).removeView(v);
                    browser = null;
                    v.destroy();
                    recreate();
                }
                return true;
            }
        });
        browser.loadUrl(PLAYER);
    }

    private void showError() {
        if (browser == null) return;
        failed = true;
        error.setVisibility(View.VISIBLE);
        browser.removeCallbacks(retry);
        browser.postDelayed(retry, 30000);
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus && android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        }
    }

    @Override protected void onDestroy() {
        if (browser != null) {
            browser.removeCallbacks(retry);
            browser.stopLoading();
            ((android.view.ViewGroup)browser.getParent()).removeView(browser);
            browser.destroy();
            browser = null;
        }
        super.onDestroy();
    }
}
