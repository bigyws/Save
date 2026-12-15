package io.github.bigyws.bikespeedo;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;

/**
 * 폰의 음악 앱(삼성 뮤직 등)을 리모컨처럼 조종. 특별한 권한이 필요 없음.
 *  - 재생·다음 곡·이전 곡·정지: 이어폰 버튼과 같은 "미디어 버튼" 신호를 보냄
 *  - 볼륨: 폰의 음악 볼륨을 직접 올리고 내림
 *  - 지금 음악이 나오는지(재생 중인지)만 알 수 있음. 곡 제목은 알림 접근 권한이 있어야 해서 쓰지 않음
 *    (그 권한을 넣으면 Google Play 프로텍트가 인터넷에서 받은 앱의 설치를 막음)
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

    /** 지금 폰에서 음악이 나오고 있는지 */
    @JavascriptInterface
    public boolean playing() { return am.isMusicActive(); }

    /** 곡 제목은 알 수 없음 (위 설명) */
    @JavascriptInterface
    public String now() { return ""; }

    @JavascriptInterface
    public boolean hasAccess() { return false; }

    @JavascriptInterface
    public boolean canTitle() { return false; }

    @JavascriptInterface
    public void openAccess() { }

    /** 삼성 뮤직(없으면 폰의 기본 음악 앱) 열기 */
    @JavascriptInterface
    public void openApp() {
        a.runOnUiThread(() -> {
            Intent i = a.getPackageManager().getLaunchIntentForPackage("com.sec.android.app.music");
            if (i == null) i = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC);
            try { a.startActivity(i); } catch (Exception ignored) { }
        });
    }
}
