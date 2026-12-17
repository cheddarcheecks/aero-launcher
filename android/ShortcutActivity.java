package com.aero.launcher;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Opened by a game shortcut on the phone's home screen: remembers which game, then opens Aero Launcher, which starts it. */
public class ShortcutActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String id = getIntent() != null ? getIntent().getStringExtra("game") : null;
        if (id != null) AeroSys.setPending(this, id);
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(i);
        finish();
    }
}
