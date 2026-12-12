package io.github.jejubadang28.mybasewidget;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;

/**
 * 위젯 목록의 칸을 누르면 잠깐 거쳐 가는 보이지 않는 화면이에요.
 * 사이트의 그 화면을 열거나(hash), 우리말 칸이면 다음 말로 넘겨요.
 */
public class ClickActivity extends Activity {
    static final String EXTRA_HASH = "hash";
    static final String EXTRA_KO = "ko";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Intent in = getIntent();
        if (in != null && in.getBooleanExtra(EXTRA_KO, false)) {
            SharedPreferences p = Data.prefs(this);
            p.edit().putInt("koIdx", p.getInt("koIdx", 0) + 1).apply();
            Render.updateAll(this);
        } else {
            String h = in == null ? null : in.getStringExtra(EXTRA_HASH);
            if (h != null && h.startsWith("app:")) {   // 위젯 앱의 알람·업데이트 내역 탭
                startActivity(new Intent(this, MainActivity.class).putExtra(MainActivity.EXTRA_TAB, "app:log".equals(h) ? 2 : 1)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
                finish();
                return;
            }
            try {
                startActivity(Render.siteIntent(this, h == null ? "" : h));
            } catch (RuntimeException ignored) {
            }
        }
        finish();
    }
}
