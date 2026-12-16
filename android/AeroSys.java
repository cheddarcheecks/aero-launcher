package com.aero.launcher;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.webkit.JavascriptInterface;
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
}
