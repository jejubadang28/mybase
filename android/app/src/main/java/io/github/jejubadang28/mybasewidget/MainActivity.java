package io.github.jejubadang28.mybasewidget;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.widget.FrameLayout;
import android.widget.Switch;
import android.content.pm.PackageManager;
import android.os.Build;
import android.app.PendingIntent;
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
    static final String APK = "https://github.com/jejubadang28/pawddy/releases/download/widget/mybase-widget.apk";
    static final String EXTRA_UPDATE = "update";
    static final String EXTRA_TAB = "tab";
    private static final String[] TABS = {"내 위젯", "알람", "업데이트 내역"};
    private final View[] pages = new View[3];
    private final TextView[] tabBtns = new TextView[3];
    private int tab = 0;
    private LinearLayout alarmBox, logBox;

    private TextView updLine;
    private Button updBtn;
    private boolean updBusy;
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
        box.setPadding(dp(24), dp(8), dp(24), dp(32));

        // 위: 이름과 탭 (내 위젯 | 알람 | 업데이트 내역)
        LinearLayout shell = new LinearLayout(this);
        shell.setOrientation(LinearLayout.VERTICAL);
        shell.setFitsSystemWindows(true);
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.VERTICAL);
        head.setPadding(dp(16), dp(16), dp(16), dp(8));
        TextView title = new TextView(this);
        title.setText("MY BASE 위젯");
        title.setTextSize(24);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        head.addView(title);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(dp(4), dp(4), dp(4), dp(4));
        bar.setBackground(Ui.round(this, 0xFFECEFF3, 14));
        for (int i = 0; i < 3; i++) {
            final int k = i;
            TextView b = Ui.text(this, TABS[i], 14, Ui.GREY, false);
            b.setGravity(android.view.Gravity.CENTER);
            b.setMinHeight(dp(42));
            b.setClickable(true);
            b.setOnClickListener(v -> select(k));
            tabBtns[i] = b;
            bar.addView(b, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        }
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        blp.topMargin = dp(10);
        head.addView(bar, blp);
        shell.addView(head);
        FrameLayout pagesBox = new FrameLayout(this);
        shell.addView(pagesBox, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        }

        status = new TextView(this);
        status.setTextSize(15);
        status.setPadding(0, dp(12), 0, dp(8));
        box.addView(status);

        // 내 위젯: 홈 화면에 놓은 위젯마다 따로 꾸며요
        TextView mine = new TextView(this);
        mine.setText("내 위젯");
        mine.setTextSize(17);
        mine.setTypeface(Typeface.DEFAULT_BOLD);
        mine.setPadding(0, dp(12), 0, dp(4));
        box.addView(mine);
        widgets = new LinearLayout(this);
        widgets.setOrientation(LinearLayout.VERTICAL);
        box.addView(widgets);
        box.addView(button("새 위젯 놓기 (놓은 뒤 바로 꾸며요)", new View.OnClickListener() {
            @Override
            public void onClick(View v) { pinWidget(); }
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
        // 업데이트: 새 버전이 있으면 이 단추로 바로 설치해요 (사이트에 가서 받을 필요 없음)
        updLine = new TextView(this);
        updLine.setTextSize(14);
        updLine.setPadding(0, dp(14), 0, 0);
        box.addView(updLine);
        updBtn = button("새 버전 확인", new View.OnClickListener() {
            @Override
            public void onClick(View v) { startUpdate(true); }
        });
        box.addView(updBtn);

        TextView help = new TextView(this);
        help.setTextSize(14);
        help.setLineSpacing(0, 1.3f);
        help.setPadding(0, dp(24), 0, 0);
        help.setText("처음 한 번만\n"
                + "1. 홈 화면의 MY BASE 앱을 열어요.\n"
                + "2. 자기 구글 계정으로 로그인한 채 오른쪽 위 '나' → '위젯 연결'을 눌러요. 이 앱이 열리면서 그 계정으로 연결돼요.\n"
                + "3. '새 위젯 놓기'를 누르거나, 홈 화면을 길게 눌러 위젯 → MY BASE 위젯을 골라요. 놓으면 꾸미기 화면이 열려요.\n\n"
                + "위젯에서\n"
                + "• 칸마다 따로 위아래로 밀어 봐요. 비어 있는 칸은 저절로 숨어요.\n"
                + "• 그 계정의 메모·일정·학습 플랜과, 허락받은 메뉴(아침 읽기 등)만 나와요.\n"
                + "• 칸을 누르면 MY BASE의 그 화면이 열려요. 우리말 칸은 누르면 다음 말로 넘어가요.\n"
                + "• 위젯을 여러 개 놓고 저마다 다르게 꾸밀 수 있어요(메모만, 수업·일정만, 단어만 …). '내 위젯'의 꾸미기나, 위젯을 길게 눌러 설정(연필)으로 고쳐요.\n"
                + "• 크기가 같은 위젯 여러 개를 겹치면(폰이 지원할 때) 홈 화면처럼 옆으로 밀어 넘겨 봐요.\n"
                + "• 위젯 모서리를 길게 눌러 끌면 크기를 바꿀 수 있어요.\n"
                + "• ↻ 를 누르면 바로 새로 고쳐요. 그냥 두면 한 시간쯤마다 새로 고쳐요.");
        box.addView(help);

        ScrollView sv = new ScrollView(this);
        sv.addView(box);
        pages[0] = sv;
        ScrollView sa = new ScrollView(this);
        alarmBox = Ui.col(this);
        alarmBox.setPadding(dp(16), dp(8), dp(16), dp(32));
        sa.addView(alarmBox);
        pages[1] = sa;
        ScrollView sl = new ScrollView(this);
        logBox = Ui.col(this);
        logBox.setPadding(dp(16), dp(8), dp(16), dp(32));
        sl.addView(logBox);
        pages[2] = sl;
        for (View pg : pages) pagesBox.addView(pg, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        shell.setBackgroundColor(Ui.LIGHT);
        setContentView(shell);   // 안드로이드 15: 위·아래 막대에 글이 가리지 않게 (fitsSystemWindows)
        select(0);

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
        Updater.foreground = true;
        showStatus();
        showWidgets();
        showUpdate();
        showAlarms();
        showLog();
        news();
        if (System.currentTimeMillis() - Data.prefs(this).getLong("updCheckAt", 0) > 10 * 60000L) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    Updater.latest(getApplicationContext());
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() { showUpdate(); }
                    });
                }
            }).start();
        }
    }

    private void handle(Intent intent) {
        if (intent != null && intent.hasExtra(EXTRA_TAB)) {
            int k = intent.getIntExtra(EXTRA_TAB, 0);
            intent.removeExtra(EXTRA_TAB);
            if (k == 2) Data.prefs(this).edit().putBoolean("bannerOff", true).apply();
            select(k);
            Render.updateAll(this);
            return;
        }
        if (intent != null && intent.getBooleanExtra(EXTRA_UPDATE, false)) {
            intent.removeExtra(EXTRA_UPDATE);
            startUpdate(true);
            return;
        }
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

    @Override
    protected void onPause() {
        super.onPause();
        Updater.foreground = false;
    }

    private void showUpdate() {
        if (updLine == null) return;
        SharedPreferences p = Data.prefs(this);
        if (updBusy) {
            updLine.setText("새 버전을 받는 중이에요…");
            updBtn.setEnabled(false);
            return;
        }
        updBtn.setEnabled(true);
        if (Updater.newer(this)) {
            updLine.setText("새 버전 " + p.getString("updName", "") + "이 있어요 (지금 " + version() + ")"
                    + (Updater.canSilent(this) ? "\n다음부터는 저절로 깔려요." : "\n누르면 받아서 설치 화면을 열어요. 처음 한 번은 '이 출처 허용'을 켜 주세요."));
            updBtn.setText("새 버전 " + p.getString("updName", "") + " 설치");
        } else {
            long at = p.getLong("updCheckAt", 0);
            updLine.setText("최신 버전이에요 (" + version() + ")" + (at > 0 ? " · " + new SimpleDateFormat("M월 d일 HH:mm", Locale.KOREAN).format(new Date(at)) + " 확인" : ""));
            updBtn.setText("새 버전 확인");
        }
    }

    /** 새 버전이 있으면 받아서 설치를 맡겨요(확인 화면은 Updater.UpdateReceiver 가 띄워요). */
    private void startUpdate(final boolean checkFirst) {
        if (updBusy) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls() && Updater.newer(this)) {
            toast("이 앱의 '이 출처 허용'을 켜고 돌아와 주세요");
            try {
                startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            } catch (RuntimeException ignored) {
            }
            return;
        }
        updBusy = true;
        showUpdate();
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                if (checkFirst) Updater.latest(app);
                String err = null;
                boolean go = Updater.newer(app);
                if (go) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !app.getPackageManager().canRequestPackageInstalls()) go = false;
                    else err = Updater.install(app, Updater.canSilent(app));
                }
                final boolean went = go;
                final String e = err;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        updBusy = false;
                        showUpdate();
                        if (e != null) toast("업데이트하지 못했어요: " + e);
                        else if (!went && !Updater.newer(MainActivity.this)) toast("최신 버전이에요");
                        else if (!went) startUpdate(false);   // 허용 설정으로 보내요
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

    private LinearLayout widgets;

    /** 홈 화면에 놓은 위젯 목록. 누르면 그 위젯만 꾸며요. */
    private void showWidgets() {
        if (widgets == null) return;
        widgets.removeAllViews();
        int[] ids = Render.ids(this);
        if (ids.length == 0) {
            TextView t = new TextView(this);
            t.setText("아직 홈 화면에 놓은 위젯이 없어요.");
            t.setTextSize(14);
            t.setPadding(0, dp(2), 0, dp(4));
            widgets.addView(t);
            return;
        }
        for (int k = 0; k < ids.length; k++) {
            final int id = ids[k];
            Config c = Config.load(this, id);
            widgets.addView(button((k + 1) + ". " + c.title() + "  ·  꾸미기", new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    startActivity(new Intent(MainActivity.this, SettingsActivity.class)
                            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
                }
            }));
        }
    }

    private void pinWidget() {
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        if (m != null && m.isRequestPinAppWidgetSupported()) {
            // 놓이면 그 위젯 번호를 실어 꾸미기 화면을 열어요
            Intent cb = new Intent(this, SettingsActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent done = PendingIntent.getActivity(this, 50, cb,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
            m.requestPinAppWidget(new ComponentName(this, WidgetProvider.class), null, done);
        } else {
            toast("홈 화면을 길게 눌러 위젯 → MY BASE 위젯을 골라 주세요");
        }
    }

    // ---------- 탭 ----------

    private void select(int k) {
        tab = Math.max(0, Math.min(2, k));
        for (int i = 0; i < 3; i++) {
            if (pages[i] != null) pages[i].setVisibility(i == tab ? View.VISIBLE : View.GONE);
            if (tabBtns[i] == null) continue;
            tabBtns[i].setBackground(i == tab ? Ui.round(this, 0xFFFFFFFF, 10) : null);
            tabBtns[i].setTextColor(i == tab ? Ui.NAVY : Ui.GREY);
            tabBtns[i].setTypeface(i == tab ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        }
        if (tab == 1) showAlarms();
    }

    // ---------- 알람 ----------

    private void showAlarms() {
        if (alarmBox == null) return;
        alarmBox.removeAllViews();
        Alarms.schedule(this);
        String nx = Alarms.nextLine(this);
        alarmBox.addView(Ui.text(this, nx.isEmpty() ? "켜 둔 알람이 없어요" : "다음 알람: " + nx, 13, Ui.GREY, false), Ui.full(this, 4));

        // 권한 (정확한 시각 · 잠금 화면 위 전체 화면 · 알림)
        AlarmManager am = (AlarmManager) getSystemService(ALARM_SERVICE);
        if (Build.VERSION.SDK_INT >= 31 && am != null && !am.canScheduleExactAlarms()) {
            warn("알람이 정확한 시각에 울리려면 '알람 및 리마인더' 허용이 필요해요", "허용하러 가기",
                    new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName())));
        }
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 34 && nm != null && !nm.canUseFullScreenIntent()) {
            warn("잠금 화면 위에 알람 화면을 띄우려면 '전체 화면 알림' 허용이 필요해요", "허용하러 가기",
                    new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())));
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            warn("알람 알림을 보이려면 알림 허용이 필요해요", "알림 켜기",
                    new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
        }

        java.util.List<Alarms.Alarm> list = Alarms.load(this);
        for (final Alarms.Alarm a : list) alarmBox.addView(alarmCard(a), Ui.full(this, 12));
        if (list.isEmpty()) alarmBox.addView(Ui.text(this, "아직 알람이 없어요. 아래에서 만들어요.", 14, Ui.GREY, false), Ui.full(this, 16));

        LinearLayout info = Ui.card(this, 0xFFEEF3FA);
        info.addView(Ui.text(this, "📒 오늘의 문제는 알람 대신 위젯 '오늘 할 때' 칸에 시간이 떠요. MB 캘린더를 보고 그날 빈 시간을 골라요.", 13, Ui.NAVY, false));
        alarmBox.addView(info, Ui.full(this, 14));

        if (Data.connected(this) && Data.may(Data.prefs(this), "reading")) {
            LinearLayout pre = Ui.card(this, 0xFFFFF8E6);
            pre.setBackground(Ui.outline(this, 0xFFFFF8E6, 0xFFF2DFA6, 1, 16));
            pre.addView(Ui.text(this, "학습 계획 알람 한 번에 넣기", 14, 0xFF5A4300, true));
            pre.addView(Ui.text(this, "평일 기상 묶음(05:30 · 06:00 단어 미션 · 06:30 · 07:00 · 07:30 · 07:55 · 08:00 · 08:10), 다이어리 23:30(진동 · 바로 쓰기), 주말 기상 06:00을 만들어요."
                    + (Alarms.hasStudyPreset(this) ? " 이미 넣은 학습 계획 알람은 새로 바꿔요." : ""), 13, 0xFF5A4300, false), Ui.full(this, 4));
            pre.addView(Ui.button(this, Alarms.hasStudyPreset(this) ? "다시 넣기" : "넣기", Ui.NAVY, 0xFFFFFFFF, v -> {
                Alarms.addStudyPreset(this);
                Render.updateAll(this);
                showAlarms();
                toast("학습 계획 알람을 넣었어요");
            }), Ui.full(this, 8));
            alarmBox.addView(pre, Ui.full(this, 14));
        }
        alarmBox.addView(Ui.button(this, "＋ 새 알람", Ui.NAVY, 0xFFFFFFFF, v -> startActivity(new Intent(this, AlarmEditActivity.class))), Ui.full(this, 12));
        alarmBox.addView(Ui.text(this, "폰 시계 앱에 맞춰 둔 알람이 있으면 꺼 주세요. 같은 시각에 두 번 울려요.", 12, Ui.GREY, false), Ui.full(this, 10));
    }

    private void warn(String msg, String btn, final Intent go) {
        LinearLayout c = Ui.card(this, Ui.AMBER_BG);
        c.addView(Ui.text(this, msg, 13, Ui.AMBER, false));
        c.addView(Ui.button(this, btn, Ui.NAVY, 0xFFFFFFFF, v -> {
            try { startActivity(go); } catch (RuntimeException e) { toast("설정을 열지 못했어요"); }
        }), Ui.full(this, 8));
        alarmBox.addView(c, Ui.full(this, 10));
    }

    private View alarmCard(final Alarms.Alarm a) {
        LinearLayout c = Ui.card(this, 0xFFFFFFFF);
        LinearLayout top = Ui.row(this);
        String when = a.times.length == 1 ? Alarms.hm(a.times[0]) : a.title();
        TextView big = Ui.text(this, when, a.times.length == 1 ? 36 : 17, a.on ? Ui.INK : 0xFF9AA0A6, true);
        top.addView(big, Ui.weight(this, 1, 0));
        Switch sw = new Switch(this);
        sw.setChecked(a.on);
        sw.setContentDescription(a.title() + " 켜기");
        sw.setOnCheckedChangeListener((b, on) -> {
            a.on = on;
            Alarms.put(this, a);
            Render.updateAll(this);
            showAlarms();
        });
        top.addView(sw);
        c.addView(top);
        if (a.times.length > 1) {
            StringBuilder sb = new StringBuilder();
            for (int m : a.times) sb.append(sb.length() == 0 ? "" : "  ").append(Alarms.hm(m)).append(!"none".equals(a.mission) && m == Plan.missionTime(a) ? "★" : "");
            c.addView(Ui.text(this, sb.toString(), 16, a.on ? Ui.NAVY : 0xFF9AA0A6, true), Ui.full(this, 6));
        }
        c.addView(Ui.text(this, (a.times.length == 1 ? a.title() + " · " : "") + Alarms.daysText(a.days) + (a.times.length > 1 ? " · " + a.times.length + "개" : ""), 14, Ui.GREY, false), Ui.full(this, 2));
        LinearLayout tags = Ui.row(this);
        java.util.List<String> ts = new java.util.ArrayList<>();
        if (!"none".equals(a.mission)) ts.add((a.times.length > 1 ? "★ " : "") + "미션: " + Alarms.missionName(a.mission));
        if (!"none".equals(a.after)) ts.add("diary".equals(a.after) ? "울리면 바로 쓰기" : "끄면 → " + Alarms.afterName(a.after));
        if (!a.sound && a.vibrate) ts.add("진동만");
        if (a.stopRest) ts.add("일어나면 남은 알람 끄기");
        if (a.wake) ts.add("다시 잠들기 막기");
        if (!"none".equals(a.skip)) ts.add("diary".equals(a.skip) ? "썼으면 안 울려요" : "했으면 안 울려요");
        LinearLayout tagBox = Ui.col(this);
        LinearLayout line = null;
        for (int i = 0; i < ts.size(); i++) {
            if (i % 2 == 0) { line = Ui.row(this); tagBox.addView(line, Ui.full(this, 4)); }
            line.addView(Ui.tag(this, ts.get(i), Ui.SOFT, Ui.NAVY), Ui.wrap(this, i % 2 == 0 ? 0 : 6, 0));
        }
        c.addView(tagBox, Ui.full(this, 4));
        c.setClickable(true);
        c.setOnClickListener(v -> startActivity(new Intent(this, AlarmEditActivity.class).putExtra("id", a.id)));
        return c;
    }

    // ---------- 업데이트 내역 ----------

    private void showLog() {
        if (logBox == null) return;
        logBox.removeAllViews();
        LinearLayout r = Ui.row(this);
        r.addView(Ui.text(this, "지금 버전 " + version(), 13, Ui.GREY, false), Ui.weight(this, 1, 0));
        TextView chk = Ui.text(this, "새 버전 찾기", 13, Ui.NAVY, true);
        chk.setMinHeight(dp(40));
        chk.setGravity(android.view.Gravity.CENTER_VERTICAL);
        chk.setClickable(true);
        chk.setOnClickListener(v -> startUpdate(true));
        r.addView(chk);
        logBox.addView(r, Ui.full(this, 4));
        for (int i = 0; i < Changes.LOG.length; i++) {
            String[] e = Changes.LOG[i];
            LinearLayout c = Ui.card(this, 0xFFFFFFFF);
            if (i == 0) c.setBackground(Ui.outline(this, 0xFFFFFFFF, Ui.NAVY, 2, 18));
            LinearLayout h = Ui.row(this);
            h.addView(Ui.text(this, i == 0 ? version() : e[0], 16, Ui.INK, true));
            if (i == 0) h.addView(Ui.tag(this, "새로", Ui.NAVY, 0xFFFFFFFF), Ui.wrap(this, 8, 0));
            View sp = new View(this);
            h.addView(sp, Ui.weight(this, 1, 0));
            if (i == 0) h.addView(Ui.text(this, e[0], 12, Ui.GREY, false));
            c.addView(h);
            for (int k = 1; k < e.length; k++) c.addView(Ui.text(this, (i == 0 ? "✦ " : "· ") + e[k], i == 0 ? 14 : 13, i == 0 ? Ui.INK : 0xFF3C4043, false), Ui.full(this, 4));
            logBox.addView(c, Ui.full(this, 12));
        }
        logBox.addView(Ui.text(this, "날짜별로 묶어요. 같은 날 여러 번 바뀌면 한 칸에 모아요.", 12, 0xFF9AA0A6, false), Ui.full(this, 10));
    }

    /** 업데이트한 뒤 처음 열면 한 번: 새 버전으로 바뀌었어요 */
    private void news() {
        SharedPreferences p = Data.prefs(this);
        long cur = Updater.current(this), seen = p.getLong("seenVer", 0);
        boolean show = p.getBoolean("showNews", false) || (seen > 0 && cur > seen);
        p.edit().putLong("seenVer", cur).putBoolean("showNews", false).apply();
        if (!show) return;
        StringBuilder sb = new StringBuilder();
        String[] e = Changes.LOG[0];
        for (int k = 1; k < e.length; k++) sb.append(sb.length() == 0 ? "" : "\n").append("✦ ").append(e[k]);
        new AlertDialog.Builder(this)
                .setTitle("새 버전으로 바뀌었어요 · " + version())
                .setMessage(sb.toString())
                .setPositiveButton("확인", null)
                .setNeutralButton("전체 내역", (d, w) -> select(2))
                .show();
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }
}
