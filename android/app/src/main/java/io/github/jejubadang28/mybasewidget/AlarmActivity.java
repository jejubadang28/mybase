package io.github.jejubadang28.mybasewidget;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.ActionMode;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Random;

/**
 * 잠금 화면 위에 뜨는 알람 화면: 울릴 때 → 미션 → 끈 다음(오늘 몫), 그리고 '깨어 있어요?' 확인.
 * 미션: 오늘의 단어(MY BASE) · 수학 · 따라 쓰기 · 흔들기 · 걸음 수 · 기억 타일.
 */
public class AlarmActivity extends Activity {
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Random rnd = new Random();
    private Alarms.Alarm a;
    private int min;
    private String mode = "ring";
    private LinearLayout box;
    private ScrollView scroll;
    private boolean ringing, inMission, loudAgain, missionWasWord;
    private SensorManager sm;
    private SensorEventListener listener;
    private final Runnable idle = () -> {
        if (!inMission) return;
        AlarmService.send(this, AlarmService.ACTION_LOUD);
        loudAgain = true;
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        scroll.setFillViewport(true);
        box = Ui.col(this);
        int pad = Ui.dp(this, 20);
        box.setPadding(pad, Ui.dp(this, 28), pad, Ui.dp(this, 28));
        scroll.addView(box);
        setContentView(scroll);
        open(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        open(intent);
    }

    private void open(Intent in) {
        stopSensors();
        a = Alarms.get(this, in.getIntExtra("id", 0));
        min = in.getIntExtra("min", 0);
        mode = in.getStringExtra("mode") == null ? "ring" : in.getStringExtra("mode");
        if (a == null) {
            AlarmService.send(this, AlarmService.ACTION_STOP);
            finish();
            return;
        }
        if ("check".equals(mode)) showCheck();
        else showRing();
    }

    @Override
    public void onBackPressed() {
        if (!ringing) super.onBackPressed();
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (inMission && ev.getAction() == MotionEvent.ACTION_DOWN) {
            if (loudAgain) {
                AlarmService.send(this, AlarmService.ACTION_QUIET);
                loudAgain = false;
            }
            h.removeCallbacks(idle);
            h.postDelayed(idle, 30000);
        }
        return super.dispatchTouchEvent(ev);
    }

    @Override
    protected void onDestroy() {
        stopSensors();
        h.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    // ---------- 꾸미기 ----------

    private void dark() {
        box.removeAllViews();
        scroll.setBackgroundColor(Ui.NIGHT);
        scroll.scrollTo(0, 0);
    }

    private TextView t(CharSequence s, float sp, int color, boolean bold) {
        TextView v = Ui.text(this, s, sp, color, bold);
        box.addView(v, Ui.full(this, 6));
        return v;
    }

    private TextView center(CharSequence s, float sp, int color, boolean bold) {
        TextView v = t(s, sp, color, bold);
        v.setGravity(Gravity.CENTER_HORIZONTAL);
        return v;
    }

    private LinearLayout glass() {
        LinearLayout c = Ui.card(this, 0x14FFFFFF);
        box.addView(c, Ui.full(this, 14));
        return c;
    }

    private boolean study() {
        return "reading".equals(a.after);
    }

    // ---------- 울릴 때 ----------

    private void showRing() {
        ringing = true;
        inMission = false;
        dark();
        boolean need = a.needsMission(min);
        center(new SimpleDateFormat("M월 d일 EEEE", Locale.KOREAN).format(new Date()), 15, Ui.SUB, false).setPadding(0, Ui.dp(this, 30), 0, 0);
        TextView clock = center(Alarms.hm(min), 84, 0xFFFFFFFF, true);
        clock.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        center(a.title(), 22, 0xFFFFFFFF, true);
        String today = Data.today();
        if (study() && Plan.readingReady(this, today)) {
            int n = Plan.newWordCount(this, today);
            center("오늘 글이 준비됐어요" + (n > 0 ? " · 새 단어 " + n + "개" : ""), 14, Ui.SUB, false);
        }
        if (need) {
            LinearLayout g = glass();
            g.addView(Ui.text(this, "끄는 방법", 13, Ui.SUB, false));
            g.addView(Ui.text(this, missionTitle(), 17, 0xFFFFFFFF, true), Ui.full(this, 4));
            g.addView(Ui.text(this, "풀다가 30초 손을 놓으면 소리가 다시 커져요.", 13, Ui.SUB, false), Ui.full(this, 4));
        }
        if (study() && Data.connected(this)) {
            LinearLayout r = Ui.row(this);
            r.addView(Ui.text(this, "이번 주", 13, Ui.SUB, false), Ui.weight(this, 1, 0));
            TextView w = Ui.text(this, Plan.week(this), 15, Ui.YELLOW, true);
            w.setLetterSpacing(0.3f);
            r.addView(w);
            int st = Plan.streak(this);
            if (st > 0) r.addView(Ui.text(this, "  연속 " + st + "일", 13, Ui.SUB, false));
            box.addView(r, Ui.full(this, 14));
        }
        View sp = new View(this);
        box.addView(sp, new LinearLayout.LayoutParams(1, 0, 1f));
        Button go = Ui.button(this, need ? "미션 시작" : "끄기", Ui.YELLOW, Ui.NIGHT, v -> {
            if (need) startMission();
            else dismissed();
        });
        go.setMinHeight(Ui.dp(this, 60));
        go.setTextSize(18);
        box.addView(go, Ui.full(this, 24));
        int left = Alarms.snoozesLeft(this, a);
        if (left > 0) {
            box.addView(Ui.ghost(this, a.snoozeMin + "분 뒤 다시 · " + left + "번 남음", 0xFFFFFFFF, 0x59FFFFFF, v -> snooze()), Ui.full(this, 10));
        } else {
            String nx = nextInGroup();
            if (!nx.isEmpty()) center(nx, 13, Ui.SUB, false);
        }
        if (canSleep()) addSleepButton();
        center("잠금 화면 위에 떠요. 1시간이 지나면 저절로 꺼져요.", 12, 0xFF8FA3BF, false);
    }

    // ---------- 오늘은 그냥 잘래요 (3초 꾹 눌러야 해요) ----------

    private static final long SLEEP_HOLD = 3000L;
    private static final String SLEEP_LABEL = "오늘은 그냥 잘래요 · 3초 꾹";

    /** 기상 알람(묶음이거나 미션이 있는 것)에만. 다이어리처럼 쓰기 화면이 뜨는 알람은 빼요. */
    private boolean canSleep() {
        return !"diary".equals(a.after) && (a.times.length > 1 || a.needsMission(min));
    }

    private void addSleepButton() {
        final FrameLayout f = new FrameLayout(this);
        f.setBackground(Ui.outline(this, 0x00000000, 0x59FFFFFF, 1, 24));
        f.setClipToOutline(true);
        final View fill = new View(this);
        fill.setBackgroundColor(0x38FFFFFF);
        f.addView(fill, new FrameLayout.LayoutParams(0, FrameLayout.LayoutParams.MATCH_PARENT));
        final TextView label = Ui.text(this, SLEEP_LABEL, 15, 0xFFFFFFFF, false);
        label.setGravity(Gravity.CENTER);
        f.addView(label, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        f.setContentDescription("오늘은 그냥 잘래요. 3초 동안 누르고 있으면 오늘 남은 기상 알람이 꺼져요");
        final long[] start = {0};
        final Runnable reset = () -> {
            start[0] = 0;
            fill.getLayoutParams().width = 0;
            fill.requestLayout();
            label.setText(SLEEP_LABEL);
        };
        final Runnable tick = new Runnable() {
            @Override
            public void run() {
                if (start[0] == 0) return;
                long el = System.currentTimeMillis() - start[0];
                float p = Math.min(1f, el / (float) SLEEP_HOLD);
                fill.getLayoutParams().width = Math.round(f.getWidth() * p);
                fill.requestLayout();
                if (p >= 1f) {
                    start[0] = 0;
                    sleepIn();
                    return;
                }
                label.setText("손을 떼지 마세요 · " + ((SLEEP_HOLD - el + 999) / 1000) + "초");
                h.postDelayed(this, 40);
            }
        };
        f.setOnTouchListener((v, ev) -> {
            int act = ev.getActionMasked();
            if (act == MotionEvent.ACTION_DOWN) {
                if (v.getParent() != null) v.getParent().requestDisallowInterceptTouchEvent(true);
                start[0] = System.currentTimeMillis();
                h.removeCallbacks(tick);
                h.post(tick);
            } else if (act == MotionEvent.ACTION_UP || act == MotionEvent.ACTION_CANCEL) {
                if (start[0] != 0) {
                    h.removeCallbacks(tick);
                    reset.run();
                }
            }
            return true;
        });
        LinearLayout.LayoutParams lp = Ui.full(this, 14);
        lp.height = Ui.dp(this, 48);
        box.addView(f, lp);
    }

    private void sleepIn() {
        inMission = false;
        ringing = false;
        h.removeCallbacksAndMessages(null);
        stopSensors();
        AlarmService.send(this, AlarmService.ACTION_STOP);
        boolean test = Alarms.isTest(mode);
        java.util.Calendar now = java.util.Calendar.getInstance();
        int nowMin = now.get(java.util.Calendar.HOUR_OF_DAY) * 60 + now.get(java.util.Calendar.MINUTE);
        List<Integer> rest = new ArrayList<>();
        for (int m : a.times) if (m > nowMin) rest.add(m);
        Alarms.clearPending(this, a.id);
        if (!test) Alarms.sleepToday(this, a.id);
        Alarms.schedule(this);
        Render.updateAll(this);
        showSlept(rest, test);
    }

    private void showSlept(List<Integer> rest, boolean test) {
        dark();
        box.addView(new View(this), new LinearLayout.LayoutParams(1, Ui.dp(this, 70)));
        center("☾", 56, Ui.YELLOW, false);
        center("알았어요, 푹 자요", 28, 0xFFFFFFFF, true).setPadding(0, Ui.dp(this, 8), 0, 0);
        center("소리가 꺼졌어요", 15, Ui.SUB, false);
        LinearLayout g = glass();
        ((LinearLayout.LayoutParams) g.getLayoutParams()).topMargin = Ui.dp(this, 28);
        if (test) {
            g.addView(Ui.text(this, "울려 보기라서 진짜 알람은 그대로예요.", 15, 0xFFFFFFFF, false));
        } else {
            if (rest.isEmpty()) {
                g.addView(Ui.text(this, "오늘 남은 기상 알람은 없어요.", 15, 0xFFFFFFFF, false));
            } else {
                g.addView(Ui.text(this, "오늘 남은 기상 알람 " + rest.size() + "개를 껐어요", 15, 0xFFFFFFFF, false));
                StringBuilder sb = new StringBuilder();
                for (int m : rest) sb.append(sb.length() == 0 ? "" : " · ").append(Alarms.hm(m));
                g.addView(Ui.text(this, sb.toString(), 13, Ui.SUB, false), Ui.full(this, 4));
            }
            String nx = Alarms.nextWakeLine(this);
            if (!nx.isEmpty()) {
                g.addView(Ui.text(this, "다음 기상 알람", 13, Ui.SUB, false), Ui.full(this, 14));
                g.addView(Ui.text(this, nx, 16, Ui.YELLOW, true), Ui.full(this, 2));
            }
            if (study()) g.addView(Ui.text(this, "오늘 아침 읽기는 저녁에 해도 이번 주 칸이 채워져요.", 13, Ui.SUB, false), Ui.full(this, 12));
        }
        box.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1f));
        if (!test && !rest.isEmpty()) {
            box.addView(Ui.ghost(this, "잘못 눌렀어요 · 되돌리기", 0xFFFFFFFF, 0x59FFFFFF, v -> {
                Alarms.unsleep(this, a.id);
                Alarms.schedule(this);
                Render.updateAll(this);
                String n2 = Alarms.nextWakeLine(this);
                Toast.makeText(this, "남은 알람을 다시 켰어요" + (n2.isEmpty() ? "" : " · 다음 " + n2), Toast.LENGTH_LONG).show();
                finish();
            }), Ui.full(this, 24));
        }
        box.addView(Ui.ghost(this, "닫기", Ui.SUB, 0x00000000, v -> finish()), Ui.full(this, 8));
    }

    private String nextInGroup() {
        for (int m : a.times) if (m > min) return "끄지 않으면 " + Alarms.hm(m) + "에 또 울려요";
        return "";
    }

    private String missionTitle() {
        switch (a.mission) {
            case "word": return "오늘의 단어 " + a.count + "문제 풀기";
            case "math": return "수학 " + a.count + "문제 풀기";
            case "type": return "문장 그대로 따라 쓰기";
            case "shake": return "폰 " + (a.count * 10) + "번 흔들기";
            case "steps": return (a.count * 10) + "걸음 걷기";
            case "tiles": return "빛난 칸 순서대로 누르기";
            default: return "";
        }
    }

    private void snooze() {
        if (Alarms.isTest(mode)) Alarms.addPending(this, a.id, "test", min, System.currentTimeMillis() + a.snoozeMin * 60000L);
        else {
            Alarms.useSnooze(this, a);
            Alarms.addPending(this, a.id, "snooze", min, System.currentTimeMillis() + a.snoozeMin * 60000L);
        }
        AlarmService.send(this, AlarmService.ACTION_STOP);
        ringing = false;
        finish();
    }

    // ---------- 미션 ----------

    private void startMission() {
        inMission = true;
        AlarmService.send(this, AlarmService.ACTION_QUIET);
        h.removeCallbacks(idle);
        h.postDelayed(idle, 30000);
        String m = a.mission;
        if ("word".equals(m) && Plan.missionWords(this).size() < 2) m = "math";
        missionWasWord = "word".equals(m);
        switch (m) {
            case "word": wordMission(); break;
            case "type": typeMission(); break;
            case "shake": shakeMission(false); break;
            case "steps": shakeMission(true); break;
            case "tiles": tilesMission(); break;
            default: mathMission(); break;
        }
    }

    private void missionHead(String name, int at, int total) {
        dark();
        LinearLayout r = Ui.row(this);
        r.addView(Ui.text(this, name, 14, Ui.SUB, false), Ui.weight(this, 1, 0));
        if (total > 0) r.addView(Ui.text(this, at + " / " + total, 16, 0xFFFFFFFF, true));
        box.addView(r, Ui.full(this, 0));
        if (total > 0) {
            LinearLayout bar = Ui.row(this);
            bar.setBackground(Ui.round(this, 0x26FFFFFF, 3));
            View fill = new View(this);
            fill.setBackground(Ui.round(this, Ui.YELLOW, 3));
            bar.addView(fill, new LinearLayout.LayoutParams(0, Ui.dp(this, 6), Math.max(0.02f, (at - 1f) / total)));
            bar.addView(new View(this), new LinearLayout.LayoutParams(0, Ui.dp(this, 6), Math.max(0.02f, 1f - (at - 1f) / total)));
            box.addView(bar, Ui.full(this, 10));
        }
    }

    // 오늘의 단어: 뜻 고르기, 마지막 한 문제는 철자 쓰기. 틀린 단어는 한 번 더 나와요.
    private List<JSONObject> wq;
    private int wi, wTotal;
    private final List<String> missed = new ArrayList<>();

    private void wordMission() {
        List<JSONObject> all = Plan.missionWords(this);
        wq = new ArrayList<>(all.subList(0, Math.min(a.count, all.size())));
        wi = 0;
        wTotal = wq.size();
        missed.clear();
        wordStep();
    }

    private void wordStep() {
        if (wi >= wq.size()) {
            if (!missed.isEmpty()) {
                try {
                    JSONArray arr = new JSONArray(Data.prefs(this).getString("missed_" + Data.today(), "[]"));
                    for (String w : missed) arr.put(w);
                    Data.prefs(this).edit().putString("missed_" + Data.today(), arr.toString()).apply();
                } catch (Exception ignored) {
                }
            }
            dismissed();
            return;
        }
        JSONObject w = wq.get(wi);
        boolean spell = wTotal >= 3 && wi == wq.size() - 1 && w.optString("w").matches("[A-Za-z][A-Za-z\\- ]{2,}");
        missionHead("오늘의 단어", Math.min(wi + 1, wTotal), wTotal);
        t("손을 놓은 지 30초가 되면 소리가 다시 커져요", 12, 0xFF8FA3BF, false);
        LinearLayout card = Ui.card(this, 0xFFFFFFFF);
        box.addView(card, Ui.full(this, 16));
        card.addView(Ui.text(this, spell ? "뜻을 보고 철자를 쓰세요" : "뜻을 고르세요", 13, Ui.GREY, false));
        if (spell) {
            card.addView(Ui.text(this, w.optString("ko"), 22, Ui.NAVY, true), Ui.full(this, 6));
            card.addView(Ui.text(this, hint(w.optString("w")), 22, Ui.INK, false), Ui.full(this, 6));
            final EditText in = new EditText(this);
            in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
            in.setTextSize(20);
            in.setHint("영어로 쓰기");
            card.addView(in, Ui.full(this, 10));
            final TextView msg = Ui.text(this, "", 13, Ui.RED, false);
            card.addView(msg, Ui.full(this, 4));
            Button ok = Ui.button(this, "확인", Ui.NAVY, 0xFFFFFFFF, v -> {
                if (in.getText().toString().trim().equalsIgnoreCase(w.optString("w").trim())) {
                    wi++;
                    wordStep();
                } else {
                    msg.setText("다시 써 보세요 · 첫 글자는 " + w.optString("w").charAt(0));
                    if (!missed.contains(w.optString("w"))) missed.add(w.optString("w"));
                }
            });
            card.addView(ok, Ui.full(this, 10));
            in.setOnEditorActionListener((v, id, e) -> {
                if (id == EditorInfo.IME_ACTION_DONE) ok.performClick();
                return false;
            });
            return;
        }
        card.addView(Ui.text(this, w.optString("w"), 32, Ui.NAVY, true), Ui.full(this, 6));
        String s = w.optString("s");
        if (!s.isEmpty()) card.addView(Ui.text(this, "오늘 글의 문장: " + s, 14, 0xFF3C4043, false), Ui.full(this, 6));
        String right = w.optString("ko");
        List<String> opts = new ArrayList<>();
        opts.add(right);
        JSONArray ch = w.optJSONArray("ch");
        if (ch != null) for (int i = 0; i < ch.length() && opts.size() < 3; i++) {
            String o = ch.optString(i);
            if (!o.isEmpty() && !o.equals(right) && !opts.contains(o)) opts.add(o);
        }
        List<JSONObject> others = Plan.missionWords(this);
        Collections.shuffle(others, rnd);
        for (JSONObject o : others) {
            if (opts.size() >= 4) break;
            String k = o.optString("ko");
            if (!k.isEmpty() && !opts.contains(k) && !o.optString("w").equals(w.optString("w"))) opts.add(k);
        }
        Collections.shuffle(opts, rnd);
        for (int i = 0; i < opts.size(); i++) {
            final String o = opts.get(i);
            final Button b = Ui.ghost(this, (char) ('①' + i) + " " + o, 0xFFFFFFFF, 0x33FFFFFF, null);
            b.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            b.setPadding(Ui.dp(this, 16), 0, Ui.dp(this, 16), 0);
            b.setBackground(Ui.round(this, 0x1AFFFFFF, 16));
            b.setOnClickListener(v -> {
                if (o.equals(right)) {
                    b.setBackground(Ui.outline(this, 0x267FD49A, 0xFF7FD49A, 2, 16));
                    b.setText(b.getText() + "  ✓");
                    wi++;
                    h.postDelayed(this::wordStep, 450);
                } else {
                    b.setBackground(Ui.outline(this, 0x26FF8A80, 0xFFFF8A80, 2, 16));
                    if (!missed.contains(w.optString("w"))) {
                        missed.add(w.optString("w"));
                        wq.add(w);   // 한 번 더
                    }
                    wi++;
                    h.postDelayed(this::wordStep, 900);
                }
            });
            box.addView(b, Ui.full(this, 8));
        }
        t("틀리면 같은 단어가 한 번 더 나와요. 틀린 단어는 위젯 '오늘의 단어' 맨 위로 올라가요.", 12, 0xFF8FA3BF, false);
    }

    /** 첫 글자와 세 글자마다 하나를 보여 줘요: c _ g n _ t i v e */
    private static String hint(String w) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < w.length(); i++) {
            char ch = w.charAt(i);
            if (sb.length() > 0) sb.append(' ');
            sb.append(ch == ' ' || ch == '-' || i == 0 || i % 3 == 2 ? (ch == ' ' ? '·' : ch) : '_');
        }
        return sb.toString();
    }

    // 수학
    private int mi;

    private void mathMission() {
        mi = 0;
        mathStep();
    }

    private void mathStep() {
        if (mi >= a.count) {
            dismissed();
            return;
        }
        missionHead("수학", mi + 1, a.count);
        int x, y, z;
        String q;
        final int ans;
        if (a.level <= 0) {
            x = 10 + rnd.nextInt(40);
            y = 10 + rnd.nextInt(40);
            q = x + " + " + y;
            ans = x + y;
        } else if (a.level == 1) {
            x = 11 + rnd.nextInt(39);
            y = 3 + rnd.nextInt(7);
            z = 10 + rnd.nextInt(90);
            q = x + " × " + y + " + " + z;
            ans = x * y + z;
        } else {
            x = 12 + rnd.nextInt(28);
            y = 12 + rnd.nextInt(18);
            z = 10 + rnd.nextInt(90);
            q = x + " × " + y + " + " + z;
            ans = x * y + z;
        }
        center(q + " = ?", 36, 0xFFFFFFFF, true).setPadding(0, Ui.dp(this, 30), 0, Ui.dp(this, 10));
        final EditText in = new EditText(this);
        in.setInputType(InputType.TYPE_CLASS_NUMBER);
        in.setTextSize(28);
        in.setGravity(Gravity.CENTER);
        in.setTextColor(0xFFFFFFFF);
        in.setHintTextColor(0x88FFFFFF);
        in.setHint("답");
        in.setBackground(Ui.round(this, 0x1FFFFFFF, 14));
        box.addView(in, Ui.full(this, 10));
        final TextView msg = t("", 14, 0xFFFF8A80, false);
        Button ok = Ui.button(this, "확인", Ui.YELLOW, Ui.NIGHT, v -> {
            String s = in.getText().toString().trim();
            if (s.equals(String.valueOf(ans))) {
                mi++;
                mathStep();
            } else {
                msg.setText("다시 계산해 보세요");
                in.setText("");
            }
        });
        box.addView(ok, Ui.full(this, 14));
        in.setOnEditorActionListener((v, id, e) -> {
            if (id == EditorInfo.IME_ACTION_DONE) ok.performClick();
            return false;
        });
        in.requestFocus();
    }

    // 따라 쓰기 (붙여 넣기 안 돼요)
    private void typeMission() {
        missionHead("따라 쓰기", 0, 0);
        final String target = a.phrase == null || a.phrase.trim().isEmpty() ? Alarms.DEFAULT_PHRASE : a.phrase.trim();
        t(target, 20, 0xFFFFFFFF, true).setPadding(0, Ui.dp(this, 20), 0, 0);
        t("그대로 입력하세요 (붙여 넣기 안 돼요)", 13, Ui.SUB, false);
        final EditText in = new EditText(this);
        in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        in.setTextSize(18);
        in.setBackground(Ui.round(this, 0xFFFFFFFF, 12));
        in.setPadding(Ui.dp(this, 12), Ui.dp(this, 12), Ui.dp(this, 12), Ui.dp(this, 12));
        in.setLongClickable(false);
        ActionMode.Callback no = new ActionMode.Callback() {
            public boolean onCreateActionMode(ActionMode m, Menu menu) { return false; }
            public boolean onPrepareActionMode(ActionMode m, Menu menu) { return false; }
            public boolean onActionItemClicked(ActionMode m, MenuItem i) { return false; }
            public void onDestroyActionMode(ActionMode m) {}
        };
        in.setCustomSelectionActionModeCallback(no);
        in.setCustomInsertionActionModeCallback(no);
        box.addView(in, Ui.full(this, 12));
        final TextView prog = t("", 13, Ui.SUB, false);
        in.addTextChangedListener(new TextWatcher() {
            int last = 0;
            public void beforeTextChanged(CharSequence s, int st, int c, int af) {}
            public void onTextChanged(CharSequence s, int st, int before, int count) {
                if (count - before > 3) {   // 한꺼번에 들어오면 붙여 넣기로 봐요
                    h.post(() -> in.setText(""));
                }
            }
            public void afterTextChanged(Editable e) {
                String typed = norm(e.toString()), want = norm(target);
                int ok = 0;
                while (ok < typed.length() && ok < want.length() && typed.charAt(ok) == want.charAt(ok)) ok++;
                prog.setText(ok + " / " + want.length() + " 글자 맞음");
                if (typed.equals(want)) dismissed();
                last = typed.length();
            }
        });
        in.requestFocus();
    }

    private static String norm(String s) {
        return s.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    // 흔들기 · 걸음 수
    private int count;

    private void shakeMission(boolean steps) {
        sm = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        Sensor step = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
        boolean allowed = Build.VERSION.SDK_INT < 29 || checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
        boolean useSteps = steps && step != null && allowed;
        final int target = a.count * 10;
        count = 0;
        missionHead(useSteps ? "걸음 수" : "흔들기", 0, 0);
        if (steps && !useSteps) t("걸음 센서를 쓸 수 없어서 흔들기로 바꿨어요", 13, Ui.SUB, false);
        final TextView big = center("0 / " + target, 56, 0xFFFFFFFF, true);
        big.setPadding(0, Ui.dp(this, 60), 0, Ui.dp(this, 10));
        center(useSteps ? "폰을 들고 걸어요" : "폰을 세게 흔들어요", 16, Ui.SUB, false);
        if (sm == null) {
            mathMission();
            return;
        }
        listener = new SensorEventListener() {
            long lastAt = 0;
            @Override
            public void onSensorChanged(SensorEvent e) {
                if (e.sensor.getType() == Sensor.TYPE_ACCELEROMETER) {
                    float x = e.values[0], y = e.values[1], z = e.values[2];
                    double g = Math.sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH;
                    long now = System.currentTimeMillis();
                    if (g < 2.0 || now - lastAt < 260) return;
                    lastAt = now;
                }
                count++;
                h.removeCallbacks(idle);
                h.postDelayed(idle, 30000);
                if (loudAgain) {
                    AlarmService.send(AlarmActivity.this, AlarmService.ACTION_QUIET);
                    loudAgain = false;
                }
                big.setText(Math.min(count, target) + " / " + target);
                if (count >= target) {
                    stopSensors();
                    dismissed();
                }
            }
            @Override
            public void onAccuracyChanged(Sensor s, int acc) {}
        };
        Sensor s = useSteps ? step : sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (s == null) {
            mathMission();
            return;
        }
        sm.registerListener(listener, s, SensorManager.SENSOR_DELAY_GAME);
    }

    private void stopSensors() {
        if (sm != null && listener != null) sm.unregisterListener(listener);
        listener = null;
    }

    // 기억 타일: 빛난 칸을 차례대로
    private final View[] tiles = new View[12];
    private int[] seq;
    private int ti;
    private boolean showing;

    private void tilesMission() {
        missionHead("기억 타일", 0, 0);
        final TextView msg = t("빛나는 칸을 잘 보세요", 16, Ui.SUB, false);
        LinearLayout grid = Ui.col(this);
        for (int r = 0; r < 3; r++) {
            LinearLayout line = Ui.row(this);
            for (int k = 0; k < 4; k++) {
                final int idx = r * 4 + k;
                View v = new View(this);
                v.setBackground(Ui.round(this, 0x1AFFFFFF, 12));
                v.setClickable(true);
                v.setContentDescription("칸 " + (idx + 1));
                v.setOnClickListener(x -> tap(idx, msg));
                tiles[idx] = v;
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, Ui.dp(this, 64), 1f);
                lp.leftMargin = k == 0 ? 0 : Ui.dp(this, 8);
                line.addView(v, lp);
            }
            grid.addView(line, Ui.full(this, r == 0 ? 0 : 8));
        }
        box.addView(grid, Ui.full(this, 24));
        newSeq(msg);
    }

    private void newSeq(final TextView msg) {
        int n = Math.min(8, a.count + 1);
        seq = new int[n];
        for (int i = 0; i < n; i++) seq[i] = rnd.nextInt(12);
        ti = 0;
        showing = true;
        msg.setText("빛나는 칸을 잘 보세요 (" + n + "개)");
        for (int i = 0; i < n; i++) {
            final int k = seq[i];
            h.postDelayed(() -> tiles[k].setBackground(Ui.round(this, Ui.YELLOW, 12)), 700L + i * 700L);
            h.postDelayed(() -> tiles[k].setBackground(Ui.round(this, 0x1AFFFFFF, 12)), 700L + i * 700L + 450L);
        }
        h.postDelayed(() -> {
            showing = false;
            msg.setText("이제 같은 차례로 눌러요");
        }, 700L + n * 700L);
    }

    private void tap(int idx, TextView msg) {
        if (showing || seq == null) return;
        final View v = tiles[idx];
        if (seq[ti] == idx) {
            v.setBackground(Ui.round(this, 0xFF7FD49A, 12));
            h.postDelayed(() -> v.setBackground(Ui.round(this, 0x1AFFFFFF, 12)), 200);
            ti++;
            if (ti >= seq.length) dismissed();
        } else {
            v.setBackground(Ui.round(this, 0xFFFF8A80, 12));
            h.postDelayed(() -> v.setBackground(Ui.round(this, 0x1AFFFFFF, 12)), 300);
            msg.setText("틀렸어요. 다시 보여 줄게요");
            showing = true;
            h.postDelayed(() -> newSeq(msg), 900);
        }
    }

    // ---------- 끈 다음 ----------

    private void dismissed() {
        inMission = false;
        ringing = false;
        h.removeCallbacks(idle);
        stopSensors();
        AlarmService.send(this, AlarmService.ACTION_STOP);
        if (Alarms.isTest(mode)) Toast.makeText(this, "울려 보기 끝 · 진짜 알람 기록은 그대로예요", Toast.LENGTH_LONG).show();
        else if (a.wake) Alarms.addPending(this, a.id, "check", min, System.currentTimeMillis() + 5 * 60000L);
        else if (a.stopsRest(min)) Alarms.markUp(this, a.id);
        Render.updateAll(this);
        showAfter();
    }

    private void showAfter() {
        box.removeAllViews();
        scroll.setBackgroundColor(Ui.LIGHT);
        LinearLayout top = Ui.card(this, 0xFFFFFFFF);
        box.addView(top, Ui.full(this, 0));
        top.addView(Ui.text(this, "끈 시각 " + new SimpleDateFormat("HH:mm", Locale.KOREAN).format(new Date()), 13, 0xFF5B8A4B, true));
        top.addView(Ui.text(this, "좋은 아침이에요", 22, Ui.INK, true), Ui.full(this, 4));
        if (study() && Data.connected(this)) {
            LinearLayout r = Ui.row(this);
            r.addView(Ui.text(this, "이번 주  ", 14, Ui.GREY, false));
            TextView w = Ui.text(this, Plan.week(this), 15, 0xFFE0A800, true);
            w.setLetterSpacing(0.3f);
            r.addView(w, Ui.weight(this, 1, 0));
            int st = Plan.streak(this);
            if (st > 0) r.addView(Ui.text(this, "연속 " + st + "일", 14, Ui.GREY, false));
            top.addView(r, Ui.full(this, 6));
        }
        if (study()) {
            String today = Data.today();
            LinearLayout c = Ui.card(this, 0xFFFFFFFF);
            box.addView(c, Ui.full(this, 12));
            c.addView(Ui.text(this, "오늘 최소 몫", 13, Ui.NAVY, true));
            line(c, "아침 읽기 1편", "약 5분", Plan.readingDone(this, today));
            line(c, "핵심 문제 1개", "약 2분", Plan.readingDone(this, today));
            if (missionWasWord) line(c, "새 단어 미리 보기", "미션에서 끝", true);
            c.addView(Ui.button(this, Plan.readingReady(this, today) ? "아침 읽기 시작" : "MY BASE 열기", Ui.NAVY, 0xFFFFFFFF,
                    v -> openSite(Plan.readingReady(this, today) ? "#reading" : "")), Ui.full(this, 12));
            c.addView(Ui.ghost(this, "나중에 할게요", Ui.GREY, 0x00000000, v -> finish()), Ui.full(this, 4));
        } else {
            String hash = "book".equals(a.after) ? "#book" : "home".equals(a.after) ? "" : null;
            if (hash != null) box.addView(Ui.button(this, "book".equals(a.after) ? "오늘의 문제 열기" : "MY BASE 열기", Ui.NAVY, 0xFFFFFFFF, v -> openSite(hash)), Ui.full(this, 14));
            else if ("diary".equals(a.after)) box.addView(Ui.button(this, "다이어리 쓰기", Ui.NAVY, 0xFFFFFFFF, v -> {
                startActivity(new Intent(this, DiaryActivity.class));
                finish();
            }), Ui.full(this, 14));
            box.addView(Ui.ghost(this, "닫기", Ui.GREY, Ui.LINE, v -> finish()), Ui.full(this, 8));
        }
        int nextMission = a.stopRest && !a.stopsRest(min) ? a.missionAfter(min) : -1;
        if (nextMission >= 0 && !Alarms.isTest(mode)) {
            box.addView(Ui.text(this, Alarms.hm(nextMission) + " 미션 알람은 그대로 울려요. 미션을 풀면 그날 남은 알람이 조용해져요.", 14, Ui.GREY, false), Ui.full(this, 12));
        }
        if (a.wake) {
            LinearLayout n = Ui.card(this, Ui.NIGHT);
            box.addView(n, Ui.full(this, 14));
            n.addView(Ui.text(this, "5분 뒤 · 다시 잠들기 막기", 12, 0xFF8FA3BF, false));
            n.addView(Ui.text(this, "'깨어 있어요?'를 한 번 더 물어요. 1분 안에 누르지 않으면 알람이 다시 울려요.", 14, 0xFFFFFFFF, false), Ui.full(this, 4));
        }
    }

    private void line(LinearLayout c, String what, String note, boolean done) {
        LinearLayout r = Ui.row(this);
        r.setMinimumHeight(Ui.dp(this, 44));
        r.addView(Ui.text(this, done ? "✓" : "○", 18, done ? Ui.GREEN : Ui.NAVY, true));
        TextView w = Ui.text(this, "  " + what, 15, done ? Ui.GREY : Ui.INK, false);
        r.addView(w, Ui.weight(this, 1, 0));
        r.addView(Ui.text(this, note, 13, done ? Ui.GREEN : Ui.GREY, false));
        c.addView(r, Ui.full(this, 4));
    }

    private void openSite(final String hash) {
        final Intent go = Render.siteIntent(this, hash);
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km != null && km.isKeyguardLocked() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override
                public void onDismissSucceeded() {
                    launch(go);
                }
            });
        } else {
            launch(go);
        }
    }

    private void launch(Intent go) {
        try {
            startActivity(go);
        } catch (RuntimeException ignored) {
        }
        finish();
    }

    // ---------- 깨어 있어요? ----------

    private int left;

    private void showCheck() {
        ringing = true;
        inMission = false;
        dark();
        center("다시 잠들기 막기", 14, Ui.SUB, false).setPadding(0, Ui.dp(this, 80), 0, 0);
        center("깨어 있어요?", 34, 0xFFFFFFFF, true);
        center("1분 안에 누르지 않으면 알람이 다시 울려요.", 15, Ui.SUB, false);
        View sp = new View(this);
        box.addView(sp, new LinearLayout.LayoutParams(1, 0, 1f));
        left = 60;
        final Button b = Ui.button(this, "깨어 있어요 · 1:00", Ui.YELLOW, Ui.NIGHT, v -> {
            h.removeCallbacksAndMessages(null);
            AlarmService.send(this, AlarmService.ACTION_STOP);
            if (a.stopsRest(min)) Alarms.markUp(this, a.id);
            Alarms.clearPending(this, a.id);
            Alarms.schedule(this);
            Render.updateAll(this);
            ringing = false;
            finish();
        });
        b.setMinHeight(Ui.dp(this, 64));
        b.setTextSize(18);
        box.addView(b, Ui.full(this, 30));
        h.postDelayed(new Runnable() {
            @Override
            public void run() {
                left--;
                if (left < 0) return;
                b.setText(String.format(Locale.US, "깨어 있어요 · %d:%02d", left / 60, left % 60));
                h.postDelayed(this, 1000);
            }
        }, 1000);
    }
}
