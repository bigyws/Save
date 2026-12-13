package io.github.bigyws.bikespeedo;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.JavascriptInterface;

/**
 * 벨: 앞사람에게 들리도록 폰 스피커로 울림.
 *  - 알람 소리로 내보냄: 블루투스 이어폰이 연결돼 있어도 안드로이드는 알람을 폰 스피커로도 냄
 *  - 그리고 이 소리만 폰 스피커로 가도록 지정 (setPreferredDevice)
 *  - 울리는 동안 알람 볼륨을 최대로 올렸다가 끝나면 되돌림
 * 소리 자체는 웹 화면이 만든 PCM(16비트, 모노)을 받아서 재생합니다.
 */
class Bell {
    private final AudioManager am;
    private final Handler h = new Handler(Looper.getMainLooper());
    private AudioTrack track;
    private int savedVol = -1;
    private final Runnable end = this::stop;

    Bell(Context ctx) {
        am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
    }

    @JavascriptInterface
    public synchronized void play(String b64, int rate, int ms) {
        stopInternal();
        byte[] pcm = Base64.decode(b64, Base64.DEFAULT);
        if (pcm.length < 2) return;
        int len = pcm.length & ~1;

        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        AudioFormat fmt = new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(rate)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build();
        track = new AudioTrack(attrs, fmt, len, AudioTrack.MODE_STATIC, AudioManager.AUDIO_SESSION_ID_GENERATE);
        track.write(pcm, 0, len);

        AudioDeviceInfo spk = speaker();
        if (spk != null) track.setPreferredDevice(spk);

        try {
            savedVol = am.getStreamVolume(AudioManager.STREAM_ALARM);
            am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
        } catch (Exception e) {
            savedVol = -1; // 방해 금지 모드 등으로 막힌 경우: 지금 볼륨 그대로
        }

        track.play();
        h.removeCallbacks(end);
        h.postDelayed(end, Math.max(300, ms) + 300L);
    }

    @JavascriptInterface
    public synchronized void stop() {
        stopInternal();
    }

    private void stopInternal() {
        h.removeCallbacks(end);
        if (track != null) {
            try { track.stop(); } catch (Exception ignored) { }
            track.release();
            track = null;
        }
        if (savedVol >= 0) {
            try { am.setStreamVolume(AudioManager.STREAM_ALARM, savedVol, 0); } catch (Exception ignored) { }
            savedVol = -1;
        }
    }

    private AudioDeviceInfo speaker() {
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) return d;
        }
        return null;
    }
}
