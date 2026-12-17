package com.aero.launcher;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.webkit.JavascriptInterface;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.drawable.Icon;
import android.util.Base64;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;

/** Phone stats for the Aero Launcher stats panel: power use, CPU speeds, heat and (if the phone allows) GPU use. */
public class AeroSys {
    private final Context ctx;
    public AeroSys(Context c) { ctx = c.getApplicationContext(); }

    private static String read(String p) {
        try (BufferedReader r = new BufferedReader(new FileReader(p))) { String l = r.readLine(); return l == null ? null : l.trim(); } catch (Throwable t) { return null; }
    }
    private static long num(String s) { try { return Long.parseLong(s.trim().split("\\s+")[0]); } catch (Throwable t) { return -1; } }

    @JavascriptInterface
    public String stats() {
        StringBuilder j = new StringBuilder("{");
        // CPU: current and max speed of each core (MHz)
        j.append("\"cpu\":[");
        for (int i = 0; i < 16; i++) {
            String base = "/sys/devices/system/cpu/cpu" + i + "/cpufreq/";
            if (!new File("/sys/devices/system/cpu/cpu" + i).exists()) break;
            long cur = num(String.valueOf(read(base + "scaling_cur_freq")));
            long max = num(String.valueOf(read(base + "cpuinfo_max_freq")));
            if (i > 0) j.append(',');
            j.append("[").append(cur > 0 ? cur / 1000 : -1).append(',').append(max > 0 ? max / 1000 : -1).append(']');
        }
        j.append("],");
        // Battery: power use, temperature, level
        try {
            BatteryManager bm = (BatteryManager) ctx.getSystemService(Context.BATTERY_SERVICE);
            long ua = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
            Intent b = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int mv = b != null ? b.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1) : -1;
            int temp = b != null ? b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) : -1;
            int lvl = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
            int plug = b != null ? b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) : 0;
            // some phones report milliamps instead of microamps
            double amps = Math.abs(ua) > 20000 ? Math.abs(ua) / 1e6 : Math.abs(ua) / 1e3;
            double watts = mv > 0 && ua != Long.MIN_VALUE && ua != 0 ? amps * mv / 1000.0 : -1;
            j.append("\"watts\":").append(watts < 0 || watts > 60 ? -1 : Math.round(watts * 10) / 10.0)
             .append(",\"charging\":").append(plug != 0)
             .append(",\"battTemp\":").append(temp > 0 ? temp / 10.0 : -1)
             .append(",\"level\":").append(lvl).append(',');
        } catch (Throwable t) { j.append("\"watts\":-1,"); }
        // Heat: Android's own thermal status (0 none ... 6 shutdown)
        int th = -1; double head = -1;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (Build.VERSION.SDK_INT >= 29) th = pm.getCurrentThermalStatus();
            if (Build.VERSION.SDK_INT >= 30) { float h = pm.getThermalHeadroom(5); if (!Float.isNaN(h)) head = Math.round(h * 100) / 100.0; }
        } catch (Throwable t) {}
        j.append("\"thermal\":").append(th).append(",\"headroom\":").append(head).append(',');
        // GPU use: Snapdragon phones sometimes let apps read this
        int gpu = -1; long gclk = -1;
        String g = read("/sys/class/kgsl/kgsl-3d0/gpu_busy_percentage");
        if (g != null) gpu = (int) num(g.replace("%", ""));
        else { String gb = read("/sys/class/kgsl/kgsl-3d0/gpubusy"); if (gb != null) { String[] p = gb.trim().split("\\s+"); if (p.length == 2) { long a = num(p[0]), t = num(p[1]); if (t > 0) gpu = (int) (100 * a / t); } } }
        String gc = read("/sys/class/kgsl/kgsl-3d0/gpuclk"); if (gc != null) gclk = num(gc) / 1000000;
        j.append("\"gpu\":").append(gpu).append(",\"gpuMhz\":").append(gclk);
        j.append('}');
        return j.toString();
    }

    /* ---------- game shortcuts on the phone's home screen ---------- */
    static void setPending(Context c, String id) {
        c.getSharedPreferences("aero", Context.MODE_PRIVATE).edit().putString("launch", id).putLong("launchT", System.currentTimeMillis()).apply();
    }
    @JavascriptInterface
    public String takeLaunch() {
        android.content.SharedPreferences p = ctx.getSharedPreferences("aero", Context.MODE_PRIVATE);
        String id = p.getString("launch", "");
        long t = p.getLong("launchT", 0);
        if (id.length() > 0) p.edit().remove("launch").remove("launchT").apply();
        return System.currentTimeMillis() - t < 60000 ? id : "";
    }
    @JavascriptInterface
    public boolean canPin() {
        ShortcutManager sm = ctx.getSystemService(ShortcutManager.class);
        return sm != null && sm.isRequestPinShortcutSupported();
    }
    @JavascriptInterface
    public boolean pinGame(String id, String name, String imageDataUrl) {
        try {
            ShortcutManager sm = ctx.getSystemService(ShortcutManager.class);
            if (sm == null || !sm.isRequestPinShortcutSupported()) return false;
            Intent i = new Intent(ctx, ShortcutActivity.class);
            i.setAction(Intent.ACTION_VIEW);
            i.putExtra("game", id);
            String label = name == null || name.isEmpty() ? "Game" : name;
            ShortcutInfo.Builder b = new ShortcutInfo.Builder(ctx, "g" + Integer.toHexString(id.hashCode()))
                .setShortLabel(label.length() > 25 ? label.substring(0, 24) + "…" : label)
                .setLongLabel(label)
                .setIntent(i);
            Bitmap bmp = null;
            if (imageDataUrl != null && imageDataUrl.startsWith("data:")) {
                byte[] raw = Base64.decode(imageDataUrl.substring(imageDataUrl.indexOf(',') + 1), Base64.DEFAULT);
                bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length);
            }
            if (bmp != null) {
                // crop the middle of the cover to a square and give it the safe margin adaptive icons need
                int s = Math.min(bmp.getWidth(), bmp.getHeight());
                Rect src = new Rect((bmp.getWidth() - s) / 2, (bmp.getHeight() - s) / 4, (bmp.getWidth() - s) / 2 + s, (bmp.getHeight() - s) / 4 + s);
                Bitmap out = Bitmap.createBitmap(432, 432, Bitmap.Config.ARGB_8888);
                Canvas cv = new Canvas(out);
                cv.drawBitmap(bmp, src, new Rect(0, 0, 432, 432), new Paint(Paint.FILTER_BITMAP_FLAG));
                b.setIcon(Icon.createWithAdaptiveBitmap(out));
            } else {
                b.setIcon(Icon.createWithResource(ctx, ctx.getApplicationInfo().icon));
            }
            return sm.requestPinShortcut(b.build(), null);
        } catch (Throwable t) { return false; }
    }

    /* ---------- your own cover pictures ---------- */
    static void setPicked(Context c, String v) { c.getSharedPreferences("aero", Context.MODE_PRIVATE).edit().putString("picked", v).apply(); }
    @JavascriptInterface
    public void pickImage() {
        ctx.getSharedPreferences("aero", Context.MODE_PRIVATE).edit().remove("picked").apply();
        Intent i = new Intent(ctx, PickActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
    }
    @JavascriptInterface
    public String takePicked() {
        android.content.SharedPreferences p = ctx.getSharedPreferences("aero", Context.MODE_PRIVATE);
        String v = p.getString("picked", "");
        if (v.length() > 0) p.edit().remove("picked").apply();
        return v;
    }
    @JavascriptInterface
    public void deleteCover(String url) {
        try { if (url != null && url.contains("/mycovers/")) new java.io.File(android.net.Uri.parse(url).getPath()).delete(); } catch (Throwable t) {}
    }
    /* a message that also shows on top of a game (used for the low battery warning) */
    @JavascriptInterface
    public void nativeToast(final String msg) {
        new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() { public void run() {
            android.widget.Toast.makeText(ctx.getApplicationContext(), msg, android.widget.Toast.LENGTH_LONG).show();
        } });
    }
}
