package com.aero.launcher;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/** Lets the user choose a picture on the phone for a game's cover. The picture is shrunk, saved inside the app and handed back to Aero. */
public class PickActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (b != null) return;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.setType("image/*");
        i.addCategory(Intent.CATEGORY_OPENABLE);
        try { startActivityForResult(Intent.createChooser(i, "Choose a cover"), 7); }
        catch (Throwable t) { AeroSys.setPicked(this, "ERROR"); finish(); }
    }
    @Override protected void onActivityResult(int req, int res, Intent data) {
        String out = "CANCEL";
        try {
            Uri u = data != null ? data.getData() : null;
            if (res == RESULT_OK && u != null) {
                BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true;
                try (InputStream in = getContentResolver().openInputStream(u)) { BitmapFactory.decodeStream(in, null, o); }
                int s = 1; while (Math.max(o.outWidth, o.outHeight) / (s * 2) >= 900) s *= 2;
                BitmapFactory.Options o2 = new BitmapFactory.Options(); o2.inSampleSize = s;
                Bitmap bmp; try (InputStream in = getContentResolver().openInputStream(u)) { bmp = BitmapFactory.decodeStream(in, null, o2); }
                if (bmp != null) {
                    File dir = new File(getFilesDir(), "mycovers"); dir.mkdirs();
                    File f = new File(dir, "c" + System.currentTimeMillis() + ".jpg");
                    try (FileOutputStream fo = new FileOutputStream(f)) { bmp.compress(Bitmap.CompressFormat.JPEG, 90, fo); }
                    out = Uri.fromFile(f).toString();
                } else out = "ERROR";
            }
        } catch (Throwable t) { out = "ERROR"; }
        AeroSys.setPicked(this, out);
        finish();
    }
}
