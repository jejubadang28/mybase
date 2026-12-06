package io.github.jejubadang28.mybasewidget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** 위젯 앱 첫 화면: 연결 상태, 위젯 놓기, 새로 고치기. 사이트의 '위젯 연결' 버튼도 여기로 와요. */
public class MainActivity extends Activity {
    static final String APK = "https://github.com/jejubadang28/mybase/releases/download/widget/mybase-widget.apk";
    private TextView status;

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private Button button(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(10);
        b.setLayoutParams(lp);
        return b;
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(24), dp(24), dp(24), dp(32));

        TextView title = new TextView(this);
        title.setText("MY BASE 위젯");
        title.setTextSize(24);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        box.addView(title);

        status = new TextView(this);
        status.setTextSize(15);
        status.setPadding(0, dp(12), 0, dp(8));
        box.addView(status);

        box.addView(button("홈 화면에 위젯 놓기", new View.OnClickListener() {
            @Override
            public void onClick(View v) { pinWidget(); }
        }));
        box.addView(button("위젯 꾸미기 (칸 배치·글자 크기·모양)", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startActivity(new Intent(MainActivity.this, SettingsActivity.class));
            }
        }));
        box.addView(button("지금 새로 고치기", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (!Data.connected(MainActivity.this)) { toast("먼저 MY BASE에서 위젯 연결을 눌러 주세요"); return; }
                refreshNow();
            }
        }));
        box.addView(button("MY BASE 열기", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try { startActivity(Render.siteIntent(MainActivity.this, "")); } catch (RuntimeException e) { toast("MY BASE를 열지 못했어요"); }
            }
        }));
        box.addView(button("위젯 앱 새 버전 받기", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK)));
                } catch (RuntimeException e) {
                    toast("브라우저를 열지 못했어요");
                }
            }
        }));

        TextView help = new TextView(this);
        help.setTextSize(14);
        help.setLineSpacing(0, 1.3f);
        help.setPadding(0, dp(24), 0, 0);
        help.setText("처음 한 번만\n"
                + "1. 홈 화면의 MY BASE 앱을 열어요.\n"
                + "2. 자기 구글 계정으로 로그인한 채 오른쪽 위 '나' → '위젯 연결'을 눌러요. 이 앱이 열리면서 그 계정으로 연결돼요.\n"
                + "3. '홈 화면에 위젯 놓기'를 누르거나, 홈 화면을 길게 눌러 위젯 → MY BASE 위젯을 골라요.\n\n"
                + "위젯에서\n"
                + "• 칸마다 따로 위아래로 밀어 봐요. 비어 있는 칸은 저절로 숨어요.\n"
                + "• 그 계정의 메모·일정·학습 플랜과, 허락받은 메뉴(아침 읽기 등)만 나와요.\n"
                + "• 칸을 누르면 MY BASE의 그 화면이 열려요. 우리말 칸은 누르면 다음 말로 넘어가요.\n"
                + "• '위젯 꾸미기'에서 칸 차례·너비·높이, 글자 크기, 모서리, 바탕, 색을 바꿔요. 위젯을 길게 눌러 설정(연필)을 눌러도 돼요(그 위젯만).\n"
                + "• 위젯 모서리를 길게 눌러 끌면 크기를 바꿀 수 있어요.\n"
                + "• ↻ 를 누르면 바로 새로 고쳐요. 그냥 두면 한 시간쯤마다 새로 고쳐요.");
        box.addView(help);

        ScrollView sv = new ScrollView(this);
        sv.setFitsSystemWindows(true);   // 안드로이드 15: 위·아래 막대에 글이 가리지 않게
        sv.addView(box);
        setContentView(sv);

        handle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        showStatus();
    }

    private void handle(Intent intent) {
        Uri d = intent == null ? null : intent.getData();
        if (d == null || !"mybasewidget".equals(d.getScheme())) return;
        String u = d.getQueryParameter("u"), k = d.getQueryParameter("k"), t = d.getQueryParameter("t");
        boolean okToken = t != null && t.length() >= 32, okKey = k != null && k.length() >= 8;
        if (!Data.validUrl(u) || (!okToken && !okKey)) {
            toast("연결 정보가 올바르지 않아요");
            return;
        }
        // 바로 디스크에 써요(commit). 예전에는 저장되기 전에 앱이 멈춰서 연결이 사라졌어요.
        if (okToken) Data.connectSession(this, u, t);
        else Data.connectKey(this, u, k);
        setIntent(new Intent(this, MainActivity.class));   // 화면을 돌려도 다시 연결하지 않게
        RefreshJob.schedulePeriodic(this);
        toast("MY BASE와 연결했어요");
        refreshNow();
    }

    /** 지금 바로 드라이브에서 받아 위젯과 이 화면을 고쳐요. */
    private void refreshNow() {
        final Context app = getApplicationContext();
        Data.prefs(app).edit().putBoolean("busy", true).remove("err").apply();
        Render.updateAll(app);
        showStatus();
        new Thread(new Runnable() {
            @Override
            public void run() {
                Data.refresh(app);
                Render.updateAll(app);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        showStatus();
                        String err = Data.prefs(app).getString("err", null);
                        toast(err == null ? "새로 고쳤어요" : err);
                    }
                });
            }
        }).start();
    }

    private void showStatus() {
        if (status == null) return;
        SharedPreferences p = Data.prefs(this);
        if (!Data.connected(this)) {
            status.setText("아직 연결 안 됨\nMY BASE 앱 → 나 → 위젯 연결을 눌러 주세요.\n앱 버전 " + version());
            return;
        }
        long at = p.getLong("at", 0);
        String err = p.getString("err", null);
        String who = p.getString("name", "");
        String line = (who.isEmpty() ? "연결됨 ✓" : "연결됨 ✓ · " + who + ("friend".equals(p.getString("role", "")) ? "" : " (주인)"))
                + (p.getBoolean("busy", false) ? " · 새로 고치는 중…" : "");
        if (at > 0) line += "\n마지막 새로 고침: " + new SimpleDateFormat("M월 d일 HH:mm", Locale.KOREAN).format(new Date(at));
        if (err != null) line += "\n" + err;
        line += "\n앱 버전 " + version();
        status.setText(line);
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    private void pinWidget() {
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        if (m != null && m.isRequestPinAppWidgetSupported()) {
            m.requestPinAppWidget(new ComponentName(this, WidgetProvider.class), null, null);
        } else {
            toast("홈 화면을 길게 눌러 위젯 → MY BASE 위젯을 골라 주세요");
        }
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }
}
