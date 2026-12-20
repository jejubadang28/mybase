package io.github.jejubadang28.mybasewidget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognizerIntent;
import android.text.Editable;
import android.text.InputType;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.TextWatcher;
import android.text.style.RelativeSizeSpan;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * 다이어리 바로 쓰기: 23:30 알람(진동)이 울리면 잠금 화면 위에 바로 떠요.
 * 기분 · 오늘 있었던 일 · (MB 일정/공부 한 줄 넣기, 말로 쓰기) · 먹은 것. 저장하면 MY BASE 다이어리의 그날 일기로 들어가요.
 */
public class DiaryActivity extends Activity {
    // 기분: 무드 미터처럼 '기운(높음·낮음) × 기분(좋음·불편함)' 네 칸에 넷씩. 넷째 값은 칸 번호(0 왼쪽 위부터).
    // 키·글자는 사이트 script.js 의 MOOD_QUADS 와 같아요. 예전 다섯 키(great·good·soso·down·sad)는 그대로.
    static final String[][] MOODS = {
            {"anxious", "😰", "불안해요", "0"}, {"annoyed", "😤", "짜증 나요", "0"}, {"angry", "😠", "화나요", "0"}, {"stressed", "🤯", "스트레스", "0"},
            {"great", "😄", "아주 좋아요", "1"}, {"excited", "🤩", "신나요", "1"}, {"proud", "😎", "뿌듯해요", "1"}, {"flutter", "🥰", "설레요", "1"},
            {"soso", "😐", "그저 그래요", "2"}, {"tired", "🥱", "피곤해요", "2"}, {"down", "😕", "별로예요", "2"}, {"sad", "😢", "힘들어요", "2"},
            {"good", "🙂", "좋아요", "3"}, {"calm", "😌", "편안해요", "3"}, {"grateful", "🤗", "고마워요", "3"}, {"relieved", "😮\u200d💨", "후련해요", "3"}};
    static final String[] QUAD_NAME = {"날카로운 기분", "신나는 기분", "가라앉은 기분", "편안한 기분"};
    static final int[] QUAD_BG = {0xFFFDECEC, 0xFFFFF4D6, 0xFFE8EFFC, 0xFFE5F5EA};
    static final String[][] MEALS = {{"b", "아침"}, {"l", "점심"}, {"d", "저녁"}, {"e", "기타"}};
    private static final int BG = 0xFF1C1B2E, ACCENT = 0xFF4A3F8C, LAV = 0xFFB9AEF5, SUBTLE = 0xFFB8B5D6;

    private boolean fromAlarm, typed;
    private int alarmId, min;
    private String date, mood = "";
    private EditText text;
    private final EditText[] meals = new EditText[4];
    private final List<TextView> moodBtns = new ArrayList<>();
    private LinearLayout mealBox;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Intent in = getIntent();
        fromAlarm = in.getBooleanExtra("fromAlarm", false);
        alarmId = in.getIntExtra("id", 0);
        min = in.getIntExtra("min", 0);
        if (fromAlarm) {
            if (Build.VERSION.SDK_INT >= 27) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            } else {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
            }
        }
        date = AlarmReceiver.diaryDate();
        JSONObject e = Plan.diaryEntry(this, date);
        mood = e.optString("mood", "");

        ScrollView sv = new ScrollView(this);
        sv.setFitsSystemWindows(true);
        sv.setBackgroundColor(BG);
        LinearLayout box = Ui.col(this);
        int pad = Ui.dp(this, 16);
        box.setPadding(pad, Ui.dp(this, 24), pad, Ui.dp(this, 24));
        sv.addView(box);

        LinearLayout head = Ui.row(this);
        TextView clock = Ui.text(this, new SimpleDateFormat("HH:mm", Locale.KOREAN).format(new Date()), 36, 0xFFFFFFFF, true);
        head.addView(clock);
        LinearLayout ht = Ui.col(this);
        ht.addView(Ui.text(this, "다이어리 쓸 시간", 16, 0xFFFFFFFF, true));
        String day = new SimpleDateFormat("M월 d일 EEEE", Locale.KOREAN).format(java.sql.Date.valueOf(date));
        ht.addView(Ui.text(this, day + (fromAlarm ? " · 진동 중" : ""), 12, SUBTLE, false));
        head.addView(ht, Ui.weight(this, 1, 12));
        if (fromAlarm) {
            TextView mute = Ui.chip(this, "진동 끄기", false, v -> noVibrate());
            mute.setTextSize(13);
            head.addView(mute);
        }
        box.addView(head, Ui.full(this, 0));
        if (fromAlarm) box.addView(Ui.text(this, "한 글자라도 적으면 진동이 멈춰요.", 12, SUBTLE, false), Ui.full(this, 6));

        LinearLayout card = Ui.card(this, 0xFFFFFFFF);
        box.addView(card, Ui.full(this, 12));
        card.addView(Ui.text(this, "오늘 기분", 13, ACCENT, true));
        LinearLayout grid = Ui.col(this);
        for (int r = 0; r < 2; r++) {
            LinearLayout qr = Ui.row(this);
            for (int cq = 0; cq < 2; cq++) {
                int q = r * 2 + cq;
                LinearLayout qb = Ui.col(this);
                qb.setBackground(Ui.round(this, QUAD_BG[q], 14));
                int pad = Ui.dp(this, 5);
                qb.setPadding(pad, Ui.dp(this, 7), pad, pad);
                TextView qn = Ui.text(this, QUAD_NAME[q], 11, 0xFF6B6880, false);
                qn.setGravity(Gravity.CENTER);
                qb.addView(qn, Ui.full(this, 0));
                LinearLayout line = null;
                int n = 0;
                for (int i = 0; i < MOODS.length; i++) {
                    if (!MOODS[i][3].equals(String.valueOf(q))) continue;
                    if (n % 2 == 0) {
                        line = Ui.row(this);
                        qb.addView(line, Ui.full(this, 4));
                    }
                    line.addView(moodBtn(i), Ui.weight(this, 1, n % 2 == 0 ? 0 : 4));
                    n++;
                }
                qr.addView(qb, Ui.weight(this, 1, cq == 0 ? 0 : 8));
            }
            grid.addView(qr, Ui.full(this, r == 0 ? 0 : 8));
        }
        card.addView(grid, Ui.full(this, 8));
        paintMoods();

        TextView lbl = Ui.text(this, "오늘 있었던 일", 13, ACCENT, true);
        card.addView(lbl, Ui.full(this, 14));
        text = new EditText(this);
        text.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        text.setMinLines(6);
        text.setGravity(Gravity.TOP | Gravity.START);
        text.setTextSize(15);
        text.setText(e.optString("text", ""));
        text.setHint("한 줄이라도 괜찮아요");
        text.setBackground(Ui.outline(this, 0xFFFFFFFF, 0xFFE0DEEE, 1, 14));
        text.setPadding(Ui.dp(this, 12), Ui.dp(this, 10), Ui.dp(this, 12), Ui.dp(this, 10));
        text.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            public void onTextChanged(CharSequence s, int a, int b, int c) {}
            public void afterTextChanged(Editable s) {
                if (!typed) {
                    typed = true;
                    noVibrate();
                }
            }
        });
        card.addView(text, Ui.full(this, 6));

        View[] adds = {
                small("＋ 오늘 일정 넣기", v -> append(scheduleLine())),
                small("＋ 오늘 공부 넣기", v -> append(studyLine())),
                small("말로 쓰기", v -> speak())};
        card.addView(Ui.wrapRows(this, adds, 3), Ui.full(this, 8));
        card.addView(Ui.text(this, "'오늘 일정 넣기'는 MB 캘린더의 오늘 일정을, '오늘 공부 넣기'는 아침 읽기·문제 결과를 한 줄로 붙여요.", 12, 0xFF6B6880, false), Ui.full(this, 6));

        JSONObject m = e.optJSONObject("meals");
        TextView mealToggle = Ui.text(this, "먹은 것 ▾", 13, ACCENT, true);
        mealToggle.setMinHeight(Ui.dp(this, 44));
        mealToggle.setGravity(Gravity.CENTER_VERTICAL);
        mealToggle.setClickable(true);
        card.addView(mealToggle, Ui.full(this, 6));
        mealBox = Ui.col(this);
        View[] cells = new View[4];
        for (int i = 0; i < 4; i++) {
            EditText f = new EditText(this);
            f.setHint(MEALS[i][1]);
            f.setTextSize(14);
            f.setSingleLine(true);
            f.setText(m == null ? "" : m.optString(MEALS[i][0], ""));
            meals[i] = f;
            cells[i] = f;
        }
        mealBox.addView(Ui.wrapRows(this, cells, 2));
        boolean anyMeal = m != null && m.length() > 0;
        mealBox.setVisibility(anyMeal ? View.VISIBLE : View.GONE);
        mealToggle.setText(anyMeal ? "먹은 것 ▴" : "먹은 것 ▾");
        mealToggle.setOnClickListener(v -> {
            boolean open = mealBox.getVisibility() != View.VISIBLE;
            mealBox.setVisibility(open ? View.VISIBLE : View.GONE);
            mealToggle.setText(open ? "먹은 것 ▴" : "먹은 것 ▾");
        });
        card.addView(mealBox, Ui.full(this, 4));

        box.addView(Ui.button(this, fromAlarm ? "저장하고 끄기" : "저장", LAV, BG, v -> save()), Ui.full(this, 18));
        if (fromAlarm) {
            LinearLayout r = Ui.row(this);
            Alarms.Alarm al = Alarms.get(this, alarmId);
            if (al != null && Alarms.snoozesLeft(this, al) > 0) {
                r.addView(Ui.ghost(this, al.snoozeMin + "분 뒤 다시", 0xFFFFFFFF, 0x4DFFFFFF, v -> {
                    Alarms.useSnooze(this, al);
                    Alarms.addPending(this, al.id, "snooze", min, System.currentTimeMillis() + al.snoozeMin * 60000L);
                    AlarmService.send(this, AlarmService.ACTION_STOP);
                    finish();
                }), Ui.weight(this, 1, 0));
            }
            r.addView(Ui.ghost(this, "오늘은 쉬기", 0xFFFFFFFF, 0x4DFFFFFF, v -> {
                AlarmService.send(this, AlarmService.ACTION_STOP);
                finish();
            }), Ui.weight(this, 1, r.getChildCount() == 0 ? 0 : 8));
            box.addView(r, Ui.full(this, 8));
        } else {
            box.addView(Ui.ghost(this, "닫기", 0xFFFFFFFF, 0x4DFFFFFF, v -> finish()), Ui.full(this, 8));
        }
        TextView foot = Ui.text(this, "적은 내용은 MY BASE 다이어리의 그날 일기로 바로 들어가요(나만 봐요).", 12, 0xFF8F8BB0, false);
        foot.setGravity(Gravity.CENTER_HORIZONTAL);
        box.addView(foot, Ui.full(this, 12));
        setContentView(sv);
    }

    @Override
    public void onBackPressed() {
        if (fromAlarm && AlarmService.ringingId >= 0) return;   // 울리는 중에는 아래 단추로 끄기
        super.onBackPressed();
    }

    private TextView small(String s, View.OnClickListener l) {
        TextView t = Ui.text(this, s, 13, ACCENT, false);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(Ui.dp(this, 40));
        t.setPadding(Ui.dp(this, 6), 0, Ui.dp(this, 6), 0);
        t.setBackground(Ui.outline(this, 0xFFFFFFFF, 0xFFE0DEEE, 1, 12));
        t.setClickable(true);
        t.setOnClickListener(l);
        return t;
    }

    /** 기분 단추 하나: 위에 그림 글자, 아래에 작은 이름. MOODS 차례대로 만들어야 paintMoods 와 맞아요. */
    private TextView moodBtn(int i) {
        final String key = MOODS[i][0];
        String emo = MOODS[i][1];
        SpannableStringBuilder sb = new SpannableStringBuilder(emo + "\n" + MOODS[i][2]);
        sb.setSpan(new RelativeSizeSpan(0.5f), emo.length() + 1, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        TextView b = Ui.text(this, sb, 22, 0xFF2A2840, false);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(Ui.dp(this, 56));
        b.setPadding(0, Ui.dp(this, 4), 0, Ui.dp(this, 4));
        b.setContentDescription(MOODS[i][2]);
        b.setClickable(true);
        b.setOnClickListener(v -> {
            mood = key.equals(mood) ? "" : key;
            paintMoods();
            noVibrate();
        });
        moodBtns.add(b);
        return b;
    }

    private void paintMoods() {
        for (int i = 0; i < moodBtns.size(); i++) {
            boolean on = MOODS[i][0].equals(mood);
            moodBtns.get(i).setBackground(on ? Ui.outline(this, 0xFFFFFFFF, ACCENT, 2, 12) : Ui.round(this, 0x00FFFFFF, 12));
        }
    }

    private void noVibrate() {
        if (fromAlarm) AlarmService.send(this, AlarmService.ACTION_NO_VIBRATE);
    }

    private void append(String line) {
        if (line == null || line.isEmpty()) {
            Toast.makeText(this, "넣을 내용이 없어요", Toast.LENGTH_SHORT).show();
            return;
        }
        String cur = text.getText().toString();
        text.setText(cur.isEmpty() ? line : cur + (cur.endsWith("\n") ? "" : "\n") + line);
        text.setSelection(text.getText().length());
    }

    private String scheduleLine() {
        JSONArray evs = Plan.store(this).optJSONArray("events");
        if (evs == null) return "";
        LocalDate d = LocalDate.parse(date);
        List<String> items = new ArrayList<>();
        for (int i = 0; i < evs.length(); i++) {
            JSONObject e = evs.optJSONObject(i);
            if (e == null || !Rows.occursOn(e, d)) continue;
            String st = e.optString("start", "");
            items.add((st.isEmpty() ? "" : st + " ") + e.optString("title", ""));
        }
        Collections.sort(items);
        return items.isEmpty() ? "" : "일정: " + String.join(", ", items);
    }

    private String studyLine() {
        List<String> parts = new ArrayList<>();
        if (Plan.readingDone(this, date)) parts.add("아침 읽기 ✓");
        int[] bk = Plan.book(this, date);
        if (bk != null && bk[0] > 0) parts.add("오늘의 문제 " + bk[0] + "/" + bk[1]);
        return parts.isEmpty() ? "" : "공부: " + String.join(", ", parts);
    }

    private void speak() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR")
                .putExtra(RecognizerIntent.EXTRA_PROMPT, "오늘 있었던 일을 말해 주세요");
        try {
            startActivityForResult(i, 7);
            noVibrate();
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "이 폰에서는 말로 쓰기를 쓸 수 없어요", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != 7 || res != RESULT_OK || data == null) return;
        ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (r != null && !r.isEmpty()) append(r.get(0));
    }

    private void save() {
        JSONObject entry = new JSONObject();
        try {
            entry.put("text", text.getText().toString().trim());
            entry.put("mood", mood);
            JSONObject m = new JSONObject();
            for (int i = 0; i < 4; i++) m.put(MEALS[i][0], meals[i].getText().toString().trim());
            entry.put("meals", m);
        } catch (JSONException ignored) {
        }
        final Context app = getApplicationContext();
        Data.prefs(app).edit().putString("diaryLocal", date).apply();
        if (fromAlarm) AlarmService.send(this, AlarmService.ACTION_STOP);
        final String d = date;
        new Thread(() -> {
            String err = Data.diaryPut(app, d, entry);
            Render.updateAll(app);
            new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(app,
                    err == null ? "다이어리에 저장했어요" : "이 폰에 저장했어요. 인터넷이 되면 MY BASE로 보내요 (" + err + ")", Toast.LENGTH_LONG).show());
        }).start();
        finish();
    }
}
