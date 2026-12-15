package io.github.bigyws.bikespeedo;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.util.List;

/**
 * 폰의 음악 앱(삼성 뮤직 등)을 리모컨처럼 조종.
 *  - 재생·다음 곡·이전 곡·정지: 이어폰 버튼과 같은 "미디어 버튼" 신호를 보냄 (권한 필요 없음)
 *  - 볼륨: 폰의 음악 볼륨을 직접 올리고 내림
 *  - 곡 제목: 사용자가 "알림 접근"을 허용했을 때만 지금 재생 중인 곡 정보를 읽음
 */
class Music {
    private final Activity a;
    private final AudioManager am;

    Music(Activity a) {
        this.a = a;
        am = (AudioManager) a.getSystemService(Context.AUDIO_SERVICE);
    }

    /** code: 85 재생/일시정지, 86 정지, 87 다음, 88 이전 */
    @JavascriptInterface
    public void key(int code) {
        MediaController mc = active();
        if (mc != null) {                         // 알림 접근이 있으면 그 앱에 직접 보냄 (더 확실)
            MediaController.TransportControls t = mc.getTransportControls();
            PlaybackState st = mc.getPlaybackState();
            boolean playing = st != null && st.getState() == PlaybackState.STATE_PLAYING;
            switch (code) {
                case 85: if (playing) t.pause(); else t.play(); return;
                case 86: t.stop(); return;
                case 87: t.skipToNext(); return;
                case 88: t.skipToPrevious(); return;
            }
        }
        long now = SystemClock.uptimeMillis();
        am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, code, 0));
        am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, code, 0));
    }

    /** dir: +1 올리기, -1 내리기, 0 그대로. "지금,최대" */
    @JavascriptInterface
    public String volume(int dir) {
        if (dir != 0) {
            try {
                am.adjustStreamVolume(AudioManager.STREAM_MUSIC, dir > 0 ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, 0);
            } catch (Exception ignored) { }      // 방해 금지 모드 등
        }
        return am.getStreamVolume(AudioManager.STREAM_MUSIC) + "," + am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
    }

    /** 지금 곡: {"title","artist","playing","app"}. 알림 접근이 없거나 재생 중인 앱이 없으면 빈 문자열 */
    @JavascriptInterface
    public String now() {
        MediaController mc = active();
        if (mc == null) return "";
        try {
            JSONObject o = new JSONObject();
            MediaMetadata md = mc.getMetadata();
            if (md != null) {
                o.put("title", md.getString(MediaMetadata.METADATA_KEY_TITLE));
                o.put("artist", md.getString(MediaMetadata.METADATA_KEY_ARTIST));
            }
            PlaybackState st = mc.getPlaybackState();
            o.put("playing", st != null && st.getState() == PlaybackState.STATE_PLAYING);
            o.put("app", mc.getPackageName());
            return o.toString();
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public boolean hasAccess() {
        String s = Settings.Secure.getString(a.getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(a.getPackageName());
    }

    /** 알림 접근 허용 화면 열기 (곡 제목을 보려면) */
    @JavascriptInterface
    public void openAccess() {
        a.runOnUiThread(() -> {
            try { a.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
            catch (Exception e) { a.startActivity(new Intent(Settings.ACTION_SETTINGS)); }
        });
    }

    /** 삼성 뮤직(없으면 폰의 기본 음악 앱) 열기 */
    @JavascriptInterface
    public void openApp() {
        a.runOnUiThread(() -> {
            Intent i = a.getPackageManager().getLaunchIntentForPackage("com.sec.android.app.music");
            if (i == null) i = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC);
            try { a.startActivity(i); } catch (Exception ignored) { }
        });
    }

    /** 지금 소리를 내는(또는 가장 최근의) 음악 앱. 알림 접근이 있어야 알 수 있음 */
    private MediaController active() {
        if (!hasAccess()) return null;
        try {
            MediaSessionManager msm = (MediaSessionManager) a.getSystemService(Context.MEDIA_SESSION_SERVICE);
            List<MediaController> list = msm.getActiveSessions(new ComponentName(a, NotifListener.class));
            for (MediaController m : list) {
                PlaybackState st = m.getPlaybackState();
                if (st != null && st.getState() == PlaybackState.STATE_PLAYING && !m.getPackageName().equals(a.getPackageName())) return m;
            }
            for (MediaController m : list) if (!m.getPackageName().equals(a.getPackageName())) return m;
        } catch (Exception ignored) { }
        return null;
    }
}
