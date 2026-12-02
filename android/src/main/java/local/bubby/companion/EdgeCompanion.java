package local.bubby.companion;

import android.app.*;
import android.content.*;
import android.graphics.PixelFormat;
import android.os.IBinder;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.*;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.widget.*;

public final class EdgeCompanion extends Service {
    private FrameLayout mascot;
    private WebView model;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private WindowManager windows;
    private static final String CHANNEL = "edge_companion";
    private static final String EDGE = "http://127.0.0.1:4173/android-edge.html";
    private final AppOpsManager.OnOpChangedListener permissionChanged = (operation, pkg) -> {
        if (getPackageName().equals(pkg) && !Settings.canDrawOverlays(this)) stopSelf();
    };

    @Override public void onCreate() {
        super.onCreate();
        getSystemService(AppOpsManager.class).startWatchingMode(
                AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW, getPackageName(), permissionChanged);
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "Screen-edge BUBBY",
                NotificationManager.IMPORTANCE_LOW));
        Intent hide = new Intent(this, EdgeCompanion.class).setAction("hide");
        PendingIntent stop = PendingIntent.getService(this, 0, hide, PendingIntent.FLAG_IMMUTABLE);
        startForeground(1, new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Screen-edge BUBBY is on")
                .addAction(android.R.drawable.ic_delete, "Hide BUBBY", stop).setOngoing(true).build());
        if (intent == null || "hide".equals(intent.getAction()) || !Settings.canDrawOverlays(this)) {
            stopSelf();
        } else if (mascot == null) {
            windows = getSystemService(WindowManager.class);
            int size = Math.round(88 * getResources().getDisplayMetrics().density);
            WindowManager.LayoutParams params = new WindowManager.LayoutParams(size, size,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                    PixelFormat.TRANSLUCENT);
            params.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
            FrameLayout surface = new FrameLayout(this);
            WebView preview = new WebView(this);
            preview.setBackgroundColor(android.graphics.Color.TRANSPARENT);
            preview.setAlpha(0f);
            preview.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            preview.getSettings().setJavaScriptEnabled(true);
            preview.getSettings().setAllowFileAccess(false);
            preview.getSettings().setAllowContentAccess(false);
            preview.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
                    return !EDGE.equals(request.getUrl().toString());
                }
            });
            surface.addView(preview, new FrameLayout.LayoutParams(-1, -1));
            ImageButton button = new ImageButton(this);
            button.setPadding(0, 0, 0, 0);
            button.setBackgroundColor(android.graphics.Color.TRANSPARENT);
            button.setImageResource(getResources().getIdentifier("bubby", "drawable", getPackageName()));
            button.setScaleType(ImageView.ScaleType.FIT_CENTER);
            button.setContentDescription("Open BUBBY. Long press to hide.");
            button.setOnClickListener(v -> startActivity(new Intent(this, Companion.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)));
            button.setOnLongClickListener(v -> { stopSelf(); return true; });
            surface.addView(button, new FrameLayout.LayoutParams(-1, -1));
            try {
                windows.addView(surface, params);
                mascot = surface;
                model = preview;
                preview.loadUrl(EDGE);
                waitForModel(button, 30);
            } catch (WindowManager.BadTokenException | SecurityException e) {
                surface.removeView(preview);
                preview.destroy();
                Toast.makeText(this, "Android could not show the overlay. Check overlay access.", Toast.LENGTH_LONG).show();
                stopSelf();
            }
        }
        return START_NOT_STICKY;
    }

    private void waitForModel(ImageButton button, int attempts) {
        ui.postDelayed(() -> {
            final WebView active = model;
            if (active == null) return;
            active.evaluateJavascript("window.bubbyEdgeReady === true", ready -> {
                if (model != active) return;
                if ("true".equals(ready)) {
                    active.setAlpha(1f);
                    button.setImageDrawable(null);
                } else if (attempts > 1) {
                    waitForModel(button, attempts - 1);
                }
            });
        }, 300);
    }

    @Override public void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        getSystemService(AppOpsManager.class).stopWatchingMode(permissionChanged);
        if (mascot != null && mascot.isAttachedToWindow()) windows.removeViewImmediate(mascot);
        if (model != null) {
            model.stopLoading();
            mascot.removeView(model);
            model.destroy();
            model = null;
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
