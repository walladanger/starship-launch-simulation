package io.github.walladanger.starship;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * One screen: the WebView that shows the start menu and the 3D viewer.
 *
 * Keys and controller input are left to the WebView on purpose. Overriding
 * dispatchKeyEvent or dispatchGenericMotionEvent here would stop Bluetooth
 * PlayStation and Xbox controllers from reaching the page's Gamepad API.
 *
 * Plugins (npm install @capacitor/..., then npm run sync) register themselves;
 * nothing needs adding here.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // the film runs 12 minutes with nobody touching the screen
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars(); // they come back after a dialog or the app switcher
    }

    /** Full screen; a swipe from the edge shows the bars for a moment. */
    private void hideBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }
}
