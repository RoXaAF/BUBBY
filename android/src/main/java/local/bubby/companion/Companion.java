package local.bubby.companion;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.net.Uri;
import android.provider.Settings;
import android.widget.LinearLayout;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;
import android.widget.Button;

public final class Companion extends Activity {
    private WebView web;
    private FrameLayout body;
    private static final String START = "http://127.0.0.1:4173/?overlay=1";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        Button options = new Button(this);
        options.setText("Companion controls");
        options.setOnClickListener(v -> controls());
        layout.addView(options);
        body = new FrameLayout(this);
        layout.addView(body, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(layout);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !START.equals(request.getUrl().toString());
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                Button retry = new Button(Companion.this);
                retry.setText("Companion offline. Tap to reconnect.");
                retry.setOnClickListener(v -> openCompanion());
                body.removeAllViews();
                body.addView(retry, new FrameLayout.LayoutParams(-1, -2));
            }
        });
        openCompanion();
    }
    private void openCompanion() {
        body.removeAllViews();
        body.addView(web);
        web.loadUrl(START);
    }
    private void controls() {
        String[] choices = {"Show screen-edge BUBBY", "Hide screen-edge BUBBY", "Manage SuperTuxKart", "Browse a website"};
        new AlertDialog.Builder(this).setTitle("Companion controls").setItems(choices, (dialog, index) -> {
            Intent overlay = new Intent(this, EdgeCompanion.class);
            if (index == 0) {
                if (Settings.canDrawOverlays(this)) startForegroundService(overlay);
                else new AlertDialog.Builder(this).setTitle("Allow BUBBY over other apps?")
                        .setMessage("Grant overlay access in Settings, then return and choose Show screen-edge BUBBY.")
                        .setNegativeButton("Cancel", null).setPositiveButton("Open Settings", (d,w) -> {
                            try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                    Uri.parse("package:" + getPackageName()))); }
                            catch (ActivityNotFoundException e) {
                                Toast.makeText(this, "Overlay settings unavailable.", Toast.LENGTH_LONG).show();
                            }
                        }).show();
            } else if (index == 1) {
                stopService(overlay);
                Toast.makeText(this, "Screen-edge BUBBY hidden.", Toast.LENGTH_SHORT).show();
            } else if (index == 2) ManagedAdmin.choose(this);
            else startActivity(new Intent(this, SiteReader.class));
        }).show();
    }
    @Override protected void onDestroy() {
        web.stopLoading();
        body.removeAllViews();
        web.destroy();
        super.onDestroy();
    }
}
