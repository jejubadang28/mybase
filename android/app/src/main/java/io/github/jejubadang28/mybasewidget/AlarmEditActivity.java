package io.github.jejubadang28.mybasewidget;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.TimePickerDialog;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** 알람 하나 고치기: 시각(여러 개) · 반복 · 이름 · 미션 · 소리 · 다시 울림 · 다시 잠들기 막기 · 끈 뒤에 열기 · 건너뛰기 */
public class AlarmEditActivity extends Activity {
    private Alarms.Alarm a;
    private LinearLayout box;
    private ScrollView sv;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        int id = getIntent().getIntExtra("id", 0);
        a = id == 0 ? null : Alarms.get(this, id);
        if (a == null) {
            a = new Alarms.Alarm();
            a.label = "";
            a.times = new int[]{7 * 60};
            a.mission = "math";
            a.snoozeMax = 2;
        }
        sv = new ScrollView(this);
        sv.setFitsSystemWindows(true);
        sv.setBackgroundColor(Ui.LIGHT);
        box = Ui.col(this);
        int pad = Ui.dp(this, 16);
        box.setPadding(pad, Ui.dp(this, 12), pad, Ui.dp(this, 32));
        sv.addView(box);
        setContentView(sv);
        draw();
    }

    private LinearLayout section(String title) {
        LinearLayout c = Ui.card(this, 0xFFFFFFFF);
        if (title != null) c.addView(Ui.text(this, title, 13, Ui.NAVY, true));
        box.addView(c, Ui.full(this, 12));
        return c;
    }

    private Switch toggle(LinearLayout parent, String label, boolean on, android.widget.CompoundButton.OnCheckedChangeListener l) {
        Switch s = new Switch(this);
        s.setText(label);
        s.setTextSize(15);
        s.setChecked(on);
        s.setMinHeight(Ui.dp(this, 48));
        s.setOnCheckedChangeListener(l);
        parent.addView(s, Ui.full(this, 2));
        return s;
    }

    private void draw() {
        int y = sv.getScrollY();
        box.removeAllViews();

        LinearLayout head = Ui.row(this);
        TextView back = Ui.text(this, "‹", 28, Ui.NAVY, false);
        back.setPadding(Ui.dp(this, 4), 0, Ui.dp(this, 16), 0);
        back.setMinHeight(Ui.dp(this, 48));
        back.setGravity(Gravity.CENTER_VERTICAL);
        back.setContentDescription("뒤로");
        back.setClickable(true);
        back.setOnClickListener(v -> finish());
        head.addView(back);
        head.addView(Ui.text(this, a.id == 0 ? "새 알람" : "알람 고치기", 18, Ui.INK, true), Ui.weight(this, 1, 0));
        TextView save = Ui.chip(this, "저장", true, v -> save());
        head.addView(save);
        box.addView(head, Ui.full(this, 0));

        // 시각
        LinearLayout tc = section(a.times.length > 1 ? "시각 " + a.times.length + "개 (눌러서 바꾸기, 길게 눌러 빼기)" : "시각 (눌러서 바꾸기)");
        View[] chips = new View[a.times.length + 1];
        for (int i = 0; i < a.times.length; i++) {
            final int idx = i;
            TextView c = Ui.chip(this, Alarms.hm(a.times[i]), a.times[i] >= a.missionFrom && !"none".equals(a.mission) && a.times.length > 1, v -> pickTime(idx));
            c.setTextSize(a.times.length == 1 ? 40 : 17);
            c.setOnLongClickListener(v -> {
                if (a.times.length <= 1) return true;
                List<Integer> l = list();
                l.remove(idx);
                setTimes(l);
                draw();
                return true;
            });
            chips[i] = c;
        }
        chips[a.times.length] = Ui.chip(this, "＋ 시각", false, v -> pickTime(-1));
        tc.addView(Ui.wrapRows(this, chips, a.times.length == 1 ? 2 : 4), Ui.full(this, 8));
        if (a.times.length > 1 && !"none".equals(a.mission)) {
            tc.addView(Ui.text(this, "남색 시각부터 미션이 있어요. 미션은 이 시각부터:", 12, Ui.GREY, false), Ui.full(this, 8));
            View[] from = new View[a.times.length];
            for (int i = 0; i < a.times.length; i++) {
                final int m = a.times[i];
                from[i] = Ui.chip(this, Alarms.hm(m), firstMission() == m, v -> { a.missionFrom = m; draw(); });
            }
            tc.addView(Ui.wrapRows(this, from, 4), Ui.full(this, 6));
            toggle(tc, "none".equals(a.mission) ? "일어나면 그날 남은 시각은 건너뛰기" : "미션을 풀면 그날 남은 시각은 건너뛰기", a.stopRest, (b, on) -> a.stopRest = on);
        }

        // 반복
        LinearLayout dc = section("반복");
        View[] days = new View[7];
        for (int i = 0; i < 7; i++) {
            final int bit = 1 << i;
            days[i] = Ui.chip(this, Alarms.DAY_NAMES[i], (a.days & bit) != 0, v -> { a.days ^= bit; draw(); });
        }
        dc.addView(Ui.wrapRows(this, days, 7), Ui.full(this, 8));
        String[] qn = {"평일", "매일", "주말", "한 번만"};
        int[] qv = {0x1F, 0x7F, 0x60, 0};
        View[] quick = new View[4];
        for (int i = 0; i < 4; i++) {
            final int v0 = qv[i];
            quick[i] = Ui.chip(this, qn[i], a.days == v0, v -> { a.days = v0; draw(); });
        }
        dc.addView(Ui.wrapRows(this, quick, 4), Ui.full(this, 8));

        // 이름
        LinearLayout nc = section("이름");
        EditText name = new EditText(this);
        name.setSingleLine(true);
        name.setText(a.label);
        name.setHint("예: 기상, 영어 몫");
        name.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int st, int c, int af) {}
            public void onTextChanged(CharSequence s, int st, int b, int c) {}
            public void afterTextChanged(Editable e) { a.label = e.toString(); }
        });
        nc.addView(name, Ui.full(this, 4));

        // 미션
        LinearLayout mc = section("끄는 방법 (미션)");
        boolean wordOk = Data.connected(this) && Data.may(Data.prefs(this), "reading");
        View[] ms = new View[Alarms.MISSIONS.length];
        for (int i = 0; i < ms.length; i++) {
            final String key = Alarms.MISSIONS[i];
            boolean off = "word".equals(key) && !wordOk;
            TextView c = Ui.chip(this, Alarms.MISSION_NAMES[i], key.equals(a.mission), off ? null : v -> {
                a.mission = key;
                if ("steps".equals(key)) askSteps();
                draw();
            });
            c.setMinHeight(Ui.dp(this, 56));
            if (off) c.setAlpha(0.4f);
            ms[i] = c;
        }
        mc.addView(Ui.wrapRows(this, ms, 3), Ui.full(this, 8));
        if (!wordOk) mc.addView(Ui.text(this, "'오늘의 단어'는 MY BASE에 연결하고 아침 읽기를 허락받은 계정만 써요.", 12, Ui.GREY, false), Ui.full(this, 6));
        if ("word".equals(a.mission)) mc.addView(Ui.text(this, "오늘 아침 글의 새 단어로 뜻 고르기, 마지막 한 문제는 철자 쓰기예요. 단어가 아직 없으면 수학으로 바뀌어요.", 12, Ui.GREY, false), Ui.full(this, 6));
        if (!"none".equals(a.mission) && !"type".equals(a.mission)) {
            LinearLayout r = Ui.row(this);
            r.addView(Ui.text(this, "shake".equals(a.mission) || "steps".equals(a.mission) ? "횟수 (×10)" : "tiles".equals(a.mission) ? "어려움" : "문제 수", 14, Ui.INK, false), Ui.weight(this, 1, 0));
            for (int n : new int[]{1, 3, 5}) {
                final int v0 = n;
                r.addView(Ui.chip(this, String.valueOf(n), a.count == n, v -> { a.count = v0; draw(); }), Ui.wrap(this, 6, 0));
            }
            mc.addView(r, Ui.full(this, 10));
        }
        if ("math".equals(a.mission)) {
            LinearLayout r = Ui.row(this);
            r.addView(Ui.text(this, "어려움", 14, Ui.INK, false), Ui.weight(this, 1, 0));
            String[] ln = {"쉬움", "보통", "어려움"};
            for (int i = 0; i < 3; i++) {
                final int v0 = i;
                r.addView(Ui.chip(this, ln[i], a.level == i, v -> { a.level = v0; draw(); }), Ui.wrap(this, 6, 0));
            }
            mc.addView(r, Ui.full(this, 8));
        }
        if ("type".equals(a.mission)) {
            EditText ph = new EditText(this);
            ph.setText(a.phrase);
            ph.setHint(Alarms.DEFAULT_PHRASE);
            ph.addTextChangedListener(new TextWatcher() {
                public void beforeTextChanged(CharSequence s, int st, int c, int af) {}
                public void onTextChanged(CharSequence s, int st, int b, int c) {}
                public void afterTextChanged(Editable e) { a.phrase = e.toString(); }
            });
            mc.addView(Ui.text(this, "따라 쓸 문장 (내가 정하기)", 13, Ui.INK, false), Ui.full(this, 10));
            mc.addView(ph, Ui.full(this, 4));
        }

        // 소리
        LinearLayout sc = section("소리");
        toggle(sc, "소리", a.sound, (b, on) -> { a.sound = on; });
        toggle(sc, "소리 점점 크게 (30초)", a.ramp, (b, on) -> a.ramp = on);
        toggle(sc, "진동", a.vibrate, (b, on) -> a.vibrate = on);

        // 다시 울림 · 다시 잠들기 막기
        LinearLayout zc = section("다시 울림");
        String[] zn = {"끔", "5분 × 2번", "10분 × 1번", "15분 × 2번"};
        int[][] zv = {{5, 0}, {5, 2}, {10, 1}, {15, 2}};
        View[] zs = new View[4];
        for (int i = 0; i < 4; i++) {
            final int[] v0 = zv[i];
            boolean on = a.snoozeMax == 0 ? v0[1] == 0 : (a.snoozeMin == v0[0] && a.snoozeMax == v0[1]);
            zs[i] = Ui.chip(this, zn[i], on, v -> { a.snoozeMin = v0[0]; a.snoozeMax = v0[1]; draw(); });
        }
        zc.addView(Ui.wrapRows(this, zs, 2), Ui.full(this, 8));
        toggle(zc, "다시 잠들기 막기", a.wake, (b, on) -> a.wake = on);
        zc.addView(Ui.text(this, "끄고 5분 뒤 '깨어 있어요?'를 한 번 더 물어요. 1분 안에 안 누르면 다시 울려요.", 12, Ui.GREY, false), Ui.full(this, 2));

        // 끈 뒤에 · 건너뛰기
        LinearLayout ac = section("끈 뒤에 열기");
        View[] af = new View[Alarms.AFTER.length];
        for (int i = 0; i < af.length; i++) {
            final String key = Alarms.AFTER[i];
            af[i] = Ui.chip(this, Alarms.AFTER_NAMES[i], key.equals(a.after), v -> { a.after = key; draw(); });
        }
        ac.addView(Ui.wrapRows(this, af, 3), Ui.full(this, 8));
        if ("diary".equals(a.after)) ac.addView(Ui.text(this, "'다이어리'면 울릴 때 바로 쓰기 화면이 떠요.", 12, Ui.GREY, false), Ui.full(this, 6));
        LinearLayout kc = section("건너뛰기");
        View[] sk = new View[Alarms.SKIP.length];
        for (int i = 0; i < sk.length; i++) {
            final String key = Alarms.SKIP[i];
            sk[i] = Ui.chip(this, Alarms.SKIP_NAMES[i], key.equals(a.skip), v -> { a.skip = key; draw(); });
        }
        kc.addView(Ui.wrapRows(this, sk, 1), Ui.full(this, 8));

        LinearLayout testBox = section("울려 보기");
        testBox.addView(Ui.text(this, "지금 고친 설정 그대로 울려요. 저장하지 않아도 돼요. 시험이라 '일어났어요' 기록, 다시 울림 횟수, 다시 잠들기 막기는 건드리지 않아요.", 12, Ui.GREY, false), Ui.full(this, 4));
        LinearLayout testRow = Ui.row(this);
        LinearLayout.LayoutParams testL = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        LinearLayout.LayoutParams testR = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        testR.leftMargin = Ui.dp(this, 8);
        testRow.addView(Ui.ghost(this, "지금", Ui.NAVY, Ui.LINE, v -> testRing(0)), testL);
        testRow.addView(Ui.button(this, "1분 뒤", Ui.NAVY, 0xFFFFFFFF, v -> testRing(60)), testR);
        testBox.addView(testRow, Ui.full(this, 10));
        testBox.addView(Ui.text(this, "'1분 뒤'를 누르고 화면을 꺼 두면, 잠긴 화면에서도 진짜처럼 뜨는지 볼 수 있어요.", 12, Ui.GREY, false), Ui.full(this, 8));

        if (a.id != 0) {
            box.addView(Ui.ghost(this, "이 알람 지우기", Ui.RED, Ui.LINE, v -> new AlertDialog.Builder(this)
                    .setMessage("'" + a.title() + "' 알람을 지울까요?")
                    .setPositiveButton("지우기", (d, w) -> { Alarms.remove(this, a.id); Render.updateAll(this); finish(); })
                    .setNegativeButton("그대로 두기", null).show()), Ui.full(this, 20));
        }
        sv.post(() -> sv.scrollTo(0, y));
    }

    private int firstMission() {
        for (int m : a.times) if (m >= a.missionFrom) return m;
        return a.times[0];
    }

    private List<Integer> list() {
        List<Integer> l = new ArrayList<>();
        for (int m : a.times) l.add(m);
        return l;
    }

    private void setTimes(List<Integer> l) {
        List<Integer> u = new ArrayList<>();
        for (Integer m : l) if (!u.contains(m)) u.add(m);
        Collections.sort(u);
        a.times = new int[u.size()];
        for (int i = 0; i < u.size(); i++) a.times[i] = u.get(i);
    }

    private void pickTime(final int idx) {
        int base = idx < 0 ? a.times[a.times.length - 1] + 30 : a.times[idx];
        base = Math.floorMod(base, 1440);
        new TimePickerDialog(this, (v, hh, mm) -> {
            List<Integer> l = list();
            if (idx < 0) l.add(hh * 60 + mm);
            else l.set(idx, hh * 60 + mm);
            setTimes(l);
            draw();
        }, base / 60, base % 60, true).show();
    }

    private void askSteps() {
        if (Build.VERSION.SDK_INT >= 29 && checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.ACTIVITY_RECOGNITION}, 3);
        }
    }

    private void testRing(int afterSec) {
        if ("steps".equals(a.mission)) askSteps();
        try {
            Alarms.test(this, a, afterSec);
        } catch (RuntimeException e) {
            Toast.makeText(this, "울리지 못했어요. 알람 탭에서 권한을 확인해 주세요", Toast.LENGTH_LONG).show();
            return;
        }
        if (afterSec > 0) Toast.makeText(this, "1분 뒤에 울려요. 화면을 꺼 두고 기다려 보세요", Toast.LENGTH_LONG).show();
    }

    private void save() {
        if (a.days == 0 && a.times.length > 1) {
            Toast.makeText(this, "한 번만 울리는 알람은 시각을 하나만 넣어요", Toast.LENGTH_LONG).show();
            return;
        }
        if (a.missionFrom > a.times[a.times.length - 1]) a.missionFrom = 0;
        a.on = true;
        Alarms.put(this, a);
        Render.updateAll(this);
        String nx = Alarms.nextLine(this);
        Toast.makeText(this, nx.isEmpty() ? "저장했어요" : "다음 알람: " + nx, Toast.LENGTH_LONG).show();
        finish();
    }
}
