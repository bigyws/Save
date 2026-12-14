package io.github.bigyws.bikespeedo;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Display;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.ArrayList;
import java.util.List;

/**
 * 자전거속도계 앱.
 * 화면은 웹 속도계(GitHub Pages)를 그대로 쓰고, 웹으로는 안 되는 것만 여기서 맡습니다.
 *  - 벨: 블루투스 이어폰이 연결돼 있어도 폰 스피커로 울림 (Bell)
 *  - 블루투스 센서: 앱 안 웹 화면은 웹 블루투스를 못 쓰므로 직접 연결 (Ble)
 *  - 음악 파일 고르기, 화면 켜 두기, 폰 배터리, 블루투스 설정 열기
 */
public class MainActivity extends Activity {
    static final String HOST = "bigyws.github.io";
    static final String URL = "https://" + HOST + "/Save/bike-speedometer/?app=1";
    static final int REQ_FILE = 1, REQ_PERM = 2, REQ_LOC = 3;

    WebView web;
    Ble ble;
    Bell bell;
    ValueCallback<Uri[]> fileCb;
    Runnable permOk, permFail;

    // 기압 센서 (경사도 계산용: 높이 변화). 센서가 없는 폰은 NaN
    SensorManager sm;
    volatile float pressure = Float.NaN;
    final SensorEventListener baro = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent e) { pressure = e.values[0]; }
        @Override public void onAccuracyChanged(Sensor s, int a) { }
    };

    // 나침반: 자전거가 가는 방향 (폰이 핸들에 세워져 있을 때). 바람이 앞에서 오는지 뒤에서 오는지 보여 주려고
    volatile float headX = Float.NaN, headY = Float.NaN;
    boolean compassOn;
    final float[] rot = new float[9];
    final SensorEventListener compass = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent e) {
            SensorManager.getRotationMatrixFromVector(rot, e.values);
            // 폰 위쪽(Y)과 폰 뒷면(-Z)을 수평으로 눕힌 방향을 더함: 폰을 세우든 눕히든 앞쪽을 가리킴
            float x = rot[1] - rot[2], y = rot[4] - rot[5];
            float n = (float) Math.hypot(x, y);
            if (n < 1e-3) return;
            x /= n; y /= n;
            if (Float.isNaN(headX)) { headX = x; headY = y; }
            else { headX += 0.15f * (x - headX); headY += 0.15f * (y - headY); }
        }
        @Override public void onAccuracyChanged(Sensor s, int a) { }
    };

    // 위치: 와이파이·기지국으로 대략 (바람 정보를 받을 동네만 알면 됨)
    boolean locAsked;
    long locReqAt;
    final LocationListener locL = new LocationListener() {
        @Override public void onLocationChanged(Location l) { }
        @Override public void onStatusChanged(String p, int s, Bundle b) { }
        @Override public void onProviderEnabled(String p) { }
        @Override public void onProviderDisabled(String p) { }
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(Color.BLACK);

        sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        Sensor ps = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_PRESSURE);
        if (ps != null) sm.registerListener(baro, ps, 1_000_000);   // 1초에 한 번 정도 (전기를 거의 안 씀)

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);

        ble = new Ble(this);
        bell = new Bell(this);
        web.addJavascriptInterface(ble, "AndroidBle");
        web.addJavascriptInterface(bell, "AndroidBell");
        web.addJavascriptInterface(new AppBridge(), "AndroidApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                String html = "<html><body style='background:#000;color:#aaa;font-family:sans-serif;text-align:center;padding-top:35vh'>"
                        + "<p style='font-size:20px'>처음 한 번은 인터넷 연결이 필요해요.</p>"
                        + "<button style='font-size:20px;padding:14px 28px;margin-top:20px;background:#000;color:#9cc0ff;border:1px solid #2f6fd6;border-radius:12px'"
                        + " onclick=\"location.href='" + URL + "'\">다시 열기</button></body></html>";
                v.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("audio/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "음악 고르기"), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(URL);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req != REQ_FILE) { super.onActivityResult(req, res, data); return; }
        if (fileCb == null) return;
        List<Uri> list = new ArrayList<>();
        if (res == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++) list.add(data.getClipData().getItemAt(i).getUri());
            } else if (data.getData() != null) {
                list.add(data.getData());
            }
        }
        fileCb.onReceiveValue(list.isEmpty() ? null : list.toArray(new Uri[0]));
        fileCb = null;
    }

    /** 웹 화면의 자바스크립트 실행 (어느 스레드에서 불러도 됨) */
    void js(String code) {
        runOnUiThread(() -> web.evaluateJavascript(code, null));
    }

    /** 블루투스 권한을 확인하고, 없으면 물어본 뒤 실행 */
    void withPerms(Runnable ok, Runnable fail) {
        String[] need = Build.VERSION.SDK_INT >= 31
                ? new String[]{Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT}
                : new String[]{Manifest.permission.ACCESS_FINE_LOCATION};
        List<String> missing = new ArrayList<>();
        for (String p : need) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (missing.isEmpty()) { ok.run(); return; }
        if (permFail != null) permFail.run();
        permOk = ok;
        permFail = fail;
        requestPermissions(missing.toArray(new String[0]), REQ_PERM);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] results) {
        if (req != REQ_PERM) return;
        boolean all = results.length > 0;
        for (int r : results) if (r != PackageManager.PERMISSION_GRANTED) all = false;
        Runnable next = all ? permOk : permFail;
        permOk = null;
        permFail = null;
        if (next != null) next.run();
    }

    @Override
    public void onBackPressed() {
        // 열린 창이 있으면 닫고, 2쪽이면 1쪽으로. 아니면 앱을 뒤로 보냄 (센서 연결과 음악은 유지)
        web.evaluateJavascript("window.__back ? window.__back() : false", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        if (sm != null) { sm.unregisterListener(baro); sm.unregisterListener(compass); }
        ble.closeAll();
        bell.stop();
        web.destroy();
        super.onDestroy();
    }

    /** 웹 화면에서 부르는 앱 기능 */
    class AppBridge {
        @JavascriptInterface
        public boolean isApp() { return true; }

        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** "배터리%,충전중(1/0)" */
        @JavascriptInterface
        public String battery() {
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b == null) return "";
            int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int plugged = b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            if (level < 0 || scale <= 0) return "";
            return Math.round(level * 100f / scale) + "," + (plugged != 0 ? 1 : 0);
        }

        /** 기압(hPa). 기압 센서가 없으면 빈 문자열 */
        @JavascriptInterface
        public String pressure() { return Float.isNaN(pressure) ? "" : String.valueOf(pressure); }

        /** 나침반 켜기/끄기 (바람 표시를 쓸 때만 켬) */
        @JavascriptInterface
        public void compass(boolean on) {
            runOnUiThread(() -> {
                if (sm == null || on == compassOn) return;
                compassOn = on;
                if (!on) { sm.unregisterListener(compass); headX = Float.NaN; return; }
                // 자이로를 쓰지 않는 쪽(전기를 덜 씀)을 먼저, 없으면 일반
                Sensor s = sm.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
                if (s == null) s = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
                if (s != null) sm.registerListener(compass, s, 200_000);
            });
        }

        /** 가는 방향 (0=북, 90=동). 모르면 빈 문자열 */
        @JavascriptInterface
        public String heading() {
            if (Float.isNaN(headX)) return "";
            double d = Math.toDegrees(Math.atan2(headX, headY));
            return String.valueOf((d + 360) % 360);
        }

        /** 대략적인 위치 "위도,경도". 권한이 없으면 한 번 물어보고 빈 문자열 */
        @JavascriptInterface
        @SuppressWarnings({"MissingPermission", "deprecation"})
        public String location() {
            if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                if (!locAsked) { locAsked = true; runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC)); }
                return "";
            }
            LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
            if (lm == null) return "";
            Location best = null;
            for (String p : new String[]{LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}) {
                try {
                    Location l = lm.getLastKnownLocation(p);
                    if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                } catch (Exception ignored) { }
            }
            long now = System.currentTimeMillis();
            // 30분보다 오래됐으면 새로 한 번 (와이파이·기지국으로, 10분에 한 번까지만)
            if ((best == null || now - best.getTime() > 30 * 60_000L) && now - locReqAt > 10 * 60_000L) {
                locReqAt = now;
                runOnUiThread(() -> {
                    try {
                        if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER))
                            lm.requestSingleUpdate(LocationManager.NETWORK_PROVIDER, locL, getMainLooper());
                    } catch (Exception ignored) { }
                });
            }
            return best == null ? "" : best.getLatitude() + "," + best.getLongitude();
        }

        /** 이 앱 화면만의 밝기. 0~1, 음수면 폰 설정대로 */
        @JavascriptInterface
        public void setBrightness(float v) {
            runOnUiThread(() -> {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.screenBrightness = v < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.max(0.01f, Math.min(1f, v));
                getWindow().setAttributes(lp);
            });
        }

        /** 화면 주사율: hz > 0 이면 그 값에 가장 가까운 모드로 (예: 60), 0이면 폰 설정대로 */
        @JavascriptInterface
        public void setRefreshRate(float hz) {
            runOnUiThread(() -> {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                int modeId = 0;
                if (hz > 0) {
                    Display d = getWindowManager().getDefaultDisplay();
                    Display.Mode cur = d.getMode(), best = null;
                    for (Display.Mode m : d.getSupportedModes()) {
                        if (m.getPhysicalWidth() != cur.getPhysicalWidth() || m.getPhysicalHeight() != cur.getPhysicalHeight()) continue;
                        if (best == null || Math.abs(m.getRefreshRate() - hz) < Math.abs(best.getRefreshRate() - hz)) best = m;
                    }
                    if (best != null) modeId = best.getModeId();
                }
                lp.preferredDisplayModeId = modeId;
                lp.preferredRefreshRate = hz > 0 ? hz : 0;
                getWindow().setAttributes(lp);
            });
        }

        @JavascriptInterface
        public void openBtSettings() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)); }
                catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
            });
        }
    }
}
