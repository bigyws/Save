package io.github.bigyws.bikespeedo;

import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothStatusCodes;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.ArrayAdapter;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * 블루투스 센서 연결 (속도/케이던스, 파워미터, 심박계).
 * 앱 안의 웹 화면은 웹 블루투스를 쓸 수 없어서, 여기서 연결하고 받은 값을 그대로 웹 화면에 넘깁니다.
 * 웹 화면 쪽(native.js)이 이것을 웹 블루투스와 같은 모양으로 감싸서, 속도계 계산은 그대로 씁니다.
 *
 * 자바스크립트로 돌려주는 방법: window.__ble.resolve(id, 값) / reject(id, 메시지, 이름)
 *                              / value(주소, 특성UUID, base64) / disconnected(주소)
 */
@SuppressLint("MissingPermission")
class Ble {
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private final MainActivity a;
    private final BluetoothAdapter ad;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Map<String, Conn> conns = new HashMap<>();

    private static class Op {
        final int id; final String type; final String svc, chr; Runnable timeout;
        byte[] data; boolean noResp;
        Op(int id, String type, String svc, String chr) { this.id = id; this.type = type; this.svc = svc; this.chr = chr; }
    }

    private class Conn {
        String addr; BluetoothGatt g; int connectId; boolean ready; Runnable timeout;
        final ArrayDeque<Op> q = new ArrayDeque<>(); Op cur;
    }

    Ble(MainActivity a) {
        this.a = a;
        BluetoothManager bm = (BluetoothManager) a.getSystemService(Context.BLUETOOTH_SERVICE);
        ad = bm == null ? null : bm.getAdapter();
    }

    // ───────── 자바스크립트로 결과 보내기 ─────────
    private static String q(String s) { return JSONObject.quote(s == null ? "" : s); }
    private void ok(int id, String jsonValue) { if (id > 0) a.js("window.__ble&&__ble.resolve(" + id + "," + jsonValue + ")"); }
    private void err(int id, String msg, String name) { if (id > 0) a.js("window.__ble&&__ble.reject(" + id + "," + q(msg) + "," + q(name) + ")"); }

    private boolean ready(int id) {
        if (ad == null) { err(id, "이 폰은 블루투스를 쓸 수 없어요", "NotSupportedError"); return false; }
        if (!ad.isEnabled()) {
            try { a.startActivity(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE)); } catch (Exception ignored) { }
            err(id, "블루투스를 켠 뒤 다시 해 주세요", "NetworkError");
            return false;
        }
        return true;
    }

    // ───────── 센서 고르기 (목록 창) ─────────
    @JavascriptInterface
    public void choose(int id, String optsJson) {
        a.runOnUiThread(() -> a.withPerms(() -> doChoose(id, optsJson),
                () -> err(id, "블루투스 권한을 허용해 주세요", "SecurityError")));
    }

    private void doChoose(int id, String optsJson) {
        if (!ready(id)) return;
        BluetoothLeScanner sc = ad.getBluetoothLeScanner();
        if (sc == null) { err(id, "블루투스를 켠 뒤 다시 해 주세요", "NetworkError"); return; }

        List<ScanFilter> filters = new ArrayList<>();
        try {
            JSONObject o = new JSONObject(optsJson);
            JSONArray names = o.optJSONArray("names");
            JSONArray svcs = o.optJSONArray("services");
            if (names != null) for (int i = 0; i < names.length(); i++)
                filters.add(new ScanFilter.Builder().setDeviceName(names.getString(i)).build());
            if (svcs != null) for (int i = 0; i < svcs.length(); i++)
                filters.add(new ScanFilter.Builder().setServiceUuid(ParcelUuid.fromString(svcs.getString(i))).build());
        } catch (Exception ignored) { }

        final List<BluetoothDevice> found = new ArrayList<>();
        final List<String> foundNames = new ArrayList<>();
        final ArrayAdapter<String> list = new ArrayAdapter<>(a, android.R.layout.select_dialog_item, new ArrayList<>());
        final boolean[] done = {false};

        final ScanCallback cb = new ScanCallback() {
            @Override
            public void onScanResult(int type, ScanResult r) {
                BluetoothDevice d = r.getDevice();
                h.post(() -> {
                    for (BluetoothDevice x : found) if (x.getAddress().equals(d.getAddress())) return;
                    String n = d.getName();
                    if ((n == null || n.isEmpty()) && r.getScanRecord() != null) n = r.getScanRecord().getDeviceName();
                    if (n == null || n.isEmpty()) n = d.getAddress();
                    found.add(d);
                    foundNames.add(n);
                    list.add(n);
                    list.notifyDataSetChanged();
                });
            }
        };
        final Runnable stopScan = () -> { try { sc.stopScan(cb); } catch (Exception ignored) { } };

        AlertDialog dlg = new AlertDialog.Builder(a, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("센서 고르기 · 찾는 중…")
                .setAdapter(list, (di, which) -> {
                    done[0] = true;
                    stopScan.run();
                    try {
                        JSONObject res = new JSONObject();
                        res.put("address", found.get(which).getAddress());
                        res.put("name", foundNames.get(which));
                        ok(id, q(res.toString()));
                    } catch (Exception e) { err(id, "고르지 못했어요", "NotFoundError"); }
                })
                .setNegativeButton("취소", null)
                .create();
        dlg.setOnDismissListener(di -> {
            stopScan.run();
            if (!done[0]) { done[0] = true; err(id, "취소했어요", "NotFoundError"); }
        });
        dlg.show();

        ScanSettings set = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
        try {
            sc.startScan(filters, set, cb);
        } catch (Exception e) {
            dlg.dismiss();
            return;
        }
        h.postDelayed(() -> {
            stopScan.run();
            if (dlg.isShowing()) dlg.setTitle(found.isEmpty() ? "센서를 못 찾았어요 · 센서를 깨우고 다시 해 주세요" : "센서 고르기");
        }, 30000);
    }

    // ───────── 연결 ─────────
    @JavascriptInterface
    public void connect(int id, String addr) {
        a.runOnUiThread(() -> a.withPerms(() -> doConnect(id, addr),
                () -> err(id, "블루투스 권한을 허용해 주세요", "SecurityError")));
    }

    private void doConnect(int id, String addr) {
        if (!ready(id)) return;
        Conn old = conns.remove(addr);
        if (old != null) closeConn(old, "다시 연결해요");

        BluetoothDevice dev;
        try { dev = ad.getRemoteDevice(addr); }
        catch (Exception e) { err(id, "센서 주소가 잘못됐어요", "NotFoundError"); return; }

        Conn c = new Conn();
        c.addr = addr;
        c.connectId = id;
        conns.put(addr, c);
        c.g = dev.connectGatt(a, false, new Cb(c), BluetoothDevice.TRANSPORT_LE);
        if (c.g == null) { conns.remove(addr); err(id, "연결하지 못했어요", "NetworkError"); return; }
        c.timeout = () -> { if (!c.ready && conns.get(addr) == c) { conns.remove(addr); closeConn(c, "센서가 응답하지 않아요"); } };
        h.postDelayed(c.timeout, 15000);
    }

    @JavascriptInterface
    public void disconnect(String addr) {
        a.runOnUiThread(() -> {
            Conn c = conns.remove(addr);
            if (c != null) { c.ready = false; closeConn(c, "연결을 끊었어요"); }
        });
    }

    void closeAll() {
        for (Conn c : new ArrayList<>(conns.values())) { c.ready = false; closeConn(c, "앱을 닫았어요"); }
        conns.clear();
    }

    /** 연결을 닫고, 기다리던 일들은 실패로 알림 */
    private void closeConn(Conn c, String why) {
        if (c.timeout != null) h.removeCallbacks(c.timeout);
        try { c.g.disconnect(); } catch (Exception ignored) { }
        try { c.g.close(); } catch (Exception ignored) { }
        if (c.connectId > 0) { err(c.connectId, why, "NetworkError"); c.connectId = 0; }
        failOps(c, why);
    }

    private void failOps(Conn c, String why) {
        if (c.cur != null) { h.removeCallbacks(c.cur.timeout); err(c.cur.id, why, "NetworkError"); c.cur = null; }
        while (!c.q.isEmpty()) err(c.q.poll().id, why, "NetworkError");
    }

    // ───────── 알림 켜기 / 읽기 (한 번에 하나씩) ─────────
    @JavascriptInterface
    public void notify(int id, String addr, String svc, String chr) {
        a.runOnUiThread(() -> enqueue(addr, new Op(id, "notify", svc, chr)));
    }

    @JavascriptInterface
    public void read(int id, String addr, String svc, String chr) {
        a.runOnUiThread(() -> enqueue(addr, new Op(id, "read", svc, chr)));
    }

    /** 센서에 값 쓰기 (레이더 같은 기기에 명령을 보낼 때). noResp: 응답 없이 쓰기 */
    @JavascriptInterface
    public void write(int id, String addr, String svc, String chr, String b64, boolean noResp) {
        a.runOnUiThread(() -> {
            Op op = new Op(id, "write", svc, chr);
            try { op.data = Base64.decode(b64, Base64.DEFAULT); } catch (Exception e) { op.data = new byte[0]; }
            op.noResp = noResp;
            enqueue(addr, op);
        });
    }

    private void enqueue(String addr, Op op) {
        Conn c = conns.get(addr);
        if (c == null || !c.ready) { err(op.id, "연결이 끊겼어요", "NetworkError"); return; }
        c.q.add(op);
        next(c);
    }

    private void next(Conn c) {
        if (c.cur != null || c.q.isEmpty() || !c.ready) return;
        Op op = c.q.poll();
        c.cur = op;
        BluetoothGattCharacteristic ch = null;
        try {
            BluetoothGattService sv = c.g.getService(UUID.fromString(op.svc));
            if (sv != null) ch = sv.getCharacteristic(UUID.fromString(op.chr));
        } catch (Exception ignored) { }
        if (ch == null) { c.cur = null; err(op.id, "이 센서에는 없는 기능이에요", "NotFoundError"); next(c); return; }

        boolean started;
        if (op.type.equals("notify")) {
            c.g.setCharacteristicNotification(ch, true);
            BluetoothGattDescriptor d = ch.getDescriptor(CCCD);
            if (d == null) { c.cur = null; ok(op.id, "true"); next(c); return; }
            byte[] val = (ch.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0
                    ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                    : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE;
            started = writeDesc(c.g, d, val);
        } else if (op.type.equals("write")) {
            started = writeChr(c.g, ch, op.data, op.noResp);
            // 응답 없이 쓰기도 안드로이드가 쓰기 완료를 알려 주므로 그때 다음 일로 넘어감
        } else {
            started = c.g.readCharacteristic(ch);
        }
        if (!started) { c.cur = null; err(op.id, "센서가 바빠요", "NetworkError"); next(c); return; }
        op.timeout = () -> { if (c.cur == op) { c.cur = null; err(op.id, "센서가 응답하지 않아요", "NetworkError"); next(c); } };
        h.postDelayed(op.timeout, 6000);
    }

    @SuppressWarnings("deprecation")
    private static boolean writeChr(BluetoothGatt g, BluetoothGattCharacteristic ch, byte[] val, boolean noResp) {
        int type = noResp ? BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE : BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT;
        if (Build.VERSION.SDK_INT >= 33) return g.writeCharacteristic(ch, val, type) == BluetoothStatusCodes.SUCCESS;
        ch.setWriteType(type);
        ch.setValue(val);
        return g.writeCharacteristic(ch);
    }

    @SuppressWarnings("deprecation")
    private static boolean writeDesc(BluetoothGatt g, BluetoothGattDescriptor d, byte[] val) {
        if (Build.VERSION.SDK_INT >= 33) return g.writeDescriptor(d, val) == BluetoothStatusCodes.SUCCESS;
        d.setValue(val);
        return g.writeDescriptor(d);
    }

    private void done(Conn c, String type, int status, byte[] value) {
        Op op = c.cur;
        if (op == null || !op.type.equals(type)) return;   // 다른 일에 대한 늦은 응답은 무시
        c.cur = null;
        h.removeCallbacks(op.timeout);
        if (status == BluetoothGatt.GATT_SUCCESS) {
            ok(op.id, op.type.equals("read") ? q(Base64.encodeToString(value == null ? new byte[0] : value, Base64.NO_WRAP)) : "true");
        } else {
            err(op.id, "센서가 거절했어요 (" + status + ")", "NetworkError");
        }
        next(c);
    }

    // ───────── 블루투스 이벤트 ─────────
    private class Cb extends BluetoothGattCallback {
        private final Conn c;
        Cb(Conn c) { this.c = c; }

        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int state) {
            h.post(() -> {
                if (conns.get(c.addr) != c) { try { g.close(); } catch (Exception ignored) { } return; }
                if (state == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                    // 한 번에 받는 양을 늘림 (레이더처럼 긴 값을 보내는 기기). 안 되면 바로 기능 찾기
                    if (!g.requestMtu(247)) discover(g);
                    else h.postDelayed(() -> { if (conns.get(c.addr) == c) discover(g); }, 2000);   // 답이 없을 때 대비
                } else if (state == BluetoothProfile.STATE_DISCONNECTED || status != BluetoothGatt.GATT_SUCCESS) {
                    boolean was = c.ready;
                    c.ready = false;
                    conns.remove(c.addr);
                    closeConn(c, "연결이 끊겼어요");
                    if (was) a.js("window.__ble&&__ble.disconnected(" + q(c.addr) + ")");
                }
            });
        }

        private boolean discovering;
        private void discover(BluetoothGatt g) {
            if (discovering) return;
            discovering = true;
            if (!g.discoverServices()) { conns.remove(c.addr); closeConn(c, "연결하지 못했어요"); }
        }

        @Override
        public void onMtuChanged(BluetoothGatt g, int mtu, int status) {
            h.post(() -> { if (conns.get(c.addr) == c) discover(g); });
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            h.post(() -> {
                if (conns.get(c.addr) != c) return;
                if (status != BluetoothGatt.GATT_SUCCESS) { conns.remove(c.addr); closeConn(c, "센서 정보를 읽지 못했어요"); return; }
                h.removeCallbacks(c.timeout);
                c.ready = true;
                JSONArray arr = new JSONArray();
                // 기능(서비스)마다 그 안의 값 칸(특성)과 쓸 수 있는 방식(읽기·쓰기·알림)을 함께 알려 줌
                for (BluetoothGattService s : g.getServices()) {
                    try {
                        JSONObject so = new JSONObject();
                        so.put("uuid", s.getUuid().toString());
                        JSONArray cs = new JSONArray();
                        for (BluetoothGattCharacteristic ch : s.getCharacteristics()) {
                            JSONObject co = new JSONObject();
                            co.put("uuid", ch.getUuid().toString());
                            co.put("props", ch.getProperties());
                            cs.put(co);
                        }
                        so.put("chars", cs);
                        arr.put(so);
                    } catch (Exception ignored) { }
                }
                ok(c.connectId, q(arr.toString()));
                c.connectId = 0;
            });
        }

        @Override
        public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic ch, int status) {
            h.post(() -> done(c, "write", status, null));
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
            h.post(() -> done(c, "notify", status, null));
        }

        // 안드로이드 13 이상의 새 방식도 기본으로 이 예전 방식을 불러 주므로, 이것 하나만 받습니다 (두 번 받지 않도록)
        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic ch, int status) {
            byte[] v = ch.getValue() == null ? null : ch.getValue().clone();
            h.post(() -> done(c, "read", status, v));
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic ch) {
            byte[] v = ch.getValue();
            if (v == null) return;
            String b64 = Base64.encodeToString(v, Base64.NO_WRAP);
            a.js("window.__ble&&__ble.value(" + q(c.addr) + "," + q(ch.getUuid().toString()) + "," + q(b64) + ")");
        }
    }
}
