package local.bubby.companion;

import android.app.Activity;
import android.os.Bundle;
import android.text.Html;
import android.text.InputType;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.*;

/** Text reader. Only the document itself is fetched, after an Android site decision. */
public final class SiteReader extends Activity {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private TextView page;
    private Button open;
    private EditText address;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setFitsSystemWindows(true);
        address = new EditText(this);
        address.setSingleLine();
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setHint("Website address");
        layout.addView(address);
        open = new Button(this);
        open.setText("Read page");
        open.setOnClickListener(v -> navigate());
        layout.addView(open);
        ScrollView scroll = new ScrollView(this);
        page = new TextView(this);
        page.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        int pad = Math.round(16 * getResources().getDisplayMetrics().density);
        page.setPadding(pad, pad, pad, pad);
        scroll.addView(page);
        layout.addView(scroll);
        setContentView(layout);
    }

    private void navigate() {
        String typed = address.getText().toString().trim();
        open.setEnabled(false);
        address.setEnabled(false);
        page.setText("Checking site policy...");
        worker.execute(() -> {
            String result;
            try {
                URI dest = new URI(typed.contains("://") ? typed : "https://" + typed);
                result = readPage(dest);
            } catch (URISyntaxException e) {
                result = "Enter a valid HTTPS website address.";
            } catch (IOException e) {
                result = e.getMessage();
            } catch (Exception e) {
                result = "Unable to verify the site policy or read this page.";
            }
            final String display = result;
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                page.setText(display);
                address.setEnabled(true);
                open.setEnabled(true);
            });
        });
    }

    private String readPage(URI dest) throws Exception {
        for (int hop = 0; hop <= 5; hop++) {
            if (Thread.currentThread().isInterrupted()) throw new IOException("Reader closed.");
            if (!"https".equalsIgnoreCase(dest.getScheme()) || dest.getHost() == null ||
                    dest.getRawUserInfo() != null || (dest.getPort() != -1 && dest.getPort() != 443))
                throw new IOException("Enter an HTTPS address without credentials or a custom port.");
            String host = URLEncoder.encode(dest.getHost(), "UTF-8");
            HttpURLConnection policy = connection(new URL(
                    "http://127.0.0.1:4173/api/policy?deviceId=android&kind=site&target=" + host));
            try {
                if (policy.getResponseCode() != 200) throw new IOException();
                JSONObject decision = new JSONObject(body(policy, 8192));
                if (!Boolean.TRUE.equals(decision.get("allowed"))) return "Site blocked by BUBBY policy.";
                switch (decision.getString("reason")) {
                    case "unpaired": return "Pair the Android companion before browsing.";
                    case "school": case "unrestricted": case "available": case "recovery": break;
                    default: throw new IOException();
                }
            } catch (Exception e) {
                throw new IOException("Site policy unavailable. Reconnect to the desktop server and retry.");
            } finally { policy.disconnect(); }
            HttpURLConnection site = connection(dest.toURL());
            try {
                int status = site.getResponseCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    String next = site.getHeaderField("Location");
                    if (next == null) throw new IOException("The website sent an incomplete redirect.");
                    dest = dest.resolve(new URI(next));
                    continue;
                }
                if (status != 200) throw new IOException("Website returned HTTP " + status + ".");
                String mime = String.valueOf(site.getContentType()).split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
                if (!mime.equals("text/html") && !mime.equals("text/plain")) return "This page is not a text document.";
                String source = body(site, 512 * 1024);
                String visible = mime.equals("text/html") ? Html.fromHtml(source, Html.FROM_HTML_MODE_COMPACT).toString() : source;
                return dest.getHost() + "\n\n" + visible;
            } finally { site.disconnect(); }
        }
        throw new IOException("The website redirected too many times.");
    }

    private static HttpURLConnection connection(URL url) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) url.openConnection(Proxy.NO_PROXY);
        conn.setConnectTimeout(4000);
        conn.setReadTimeout(5000);
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        return conn;
    }

    private static String body(HttpURLConnection conn, int limit) throws IOException {
        try (InputStream input = conn.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (Thread.currentThread().isInterrupted()) throw new IOException("Reader closed.");
                if (out.size() + count > limit) throw new IOException("This document is too large to read.");
                out.write(buffer, 0, count);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }

    @Override protected void onDestroy() {
        worker.shutdownNow();
        super.onDestroy();
    }
}
