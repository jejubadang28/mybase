package io.github.jejubadang28.mybasewidget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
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
        box.addView(button("지금 새로 고치기", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (!Data.connected(MainActivity.this)) { toast("먼저 MY BASE에서 위젯 연결을 눌러 주세요"); return; }
                Data.prefs(MainActivity.this).edit().putBoolean("busy", true).apply();
                Render.updateAll(MainActivity.this);
                RefreshJob.runNow(MainActivity.this);
                toast("새로 고치는 중이에요");
            }
        }));
        box.addView(button("MY BASE 열기", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try { startActivity(Render.siteIntent(MainActivity.this, "")); } catch (RuntimeException e) { toast("MY BASE를 열지 못했어요"); }
            }
        }));

        TextView help = new TextView(this);
        help.setTextSize(14);
        help.setLineSpacing(0, 1.3f);
        help.setPadding(0, dp(24), 0, 0);
        help.setText("처음 한 번만\n"
                + "1. 홈 화면의 MY BASE 앱을 열어요.\n"
                + "2. 오른쪽 위 '나' → '위젯 연결'을 눌러요. 이 앱이 열리면서 연결돼요.\n"
                + "3. '홈 화면에 위젯 놓기'를 누르거나, 홈 화면을 길게 눌러 위젯 → MY BASE 위젯을 골라요.\n\n"
                + "위젯에서\n"
                + "• 오늘의 문제를 누르면 문제 화면, 오늘의 단어를 누르면 그날 읽기가 열려요.\n"
                + "• 우리말 칸을 누르면 다음 말로 넘어가요.\n"
                + "• ↻ 를 누르면 바로 새로 고쳐요. 그냥 두면 한 시간쯤마다 새로 고쳐요.");
        box.addView(help);

        ScrollView sv = new ScrollView(this);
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
        String u = d.getQueryParameter("u"), k = d.getQueryParameter("k");
        if (!Data.validUrl(u) || k == null || k.length() < 8) {
            toast("연결 정보가 올바르지 않아요");
            return;
        }
        Data.prefs(this).edit().putString("url", u).putString("key", k).remove("err").putBoolean("busy", true).apply();
        RefreshJob.schedulePeriodic(this);
        RefreshJob.runNow(this);
        Render.updateAll(this);
        toast("MY BASE와 연결했어요");
        showStatus();
    }

    private void showStatus() {
        if (status == null) return;
        SharedPreferences p = Data.prefs(this);
        if (!Data.connected(this)) {
            status.setText("아직 연결 안 됨\nMY BASE 앱 → 나 → 위젯 연결을 눌러 주세요.");
            return;
        }
        long at = p.getLong("at", 0);
        String err = p.getString("err", null);
        String line = "연결됨 ✓";
        if (at > 0) line += "\n마지막 새로 고침: " + new SimpleDateFormat("M월 d일 HH:mm", Locale.KOREAN).format(new Date(at));
        if (err != null) line += "\n" + err;
        status.setText(line);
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
