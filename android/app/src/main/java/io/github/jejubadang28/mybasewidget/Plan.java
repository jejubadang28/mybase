package io.github.jejubadang28.mybasewidget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;

/**
 * 오늘 할 공부를 위젯에 있는 자료만으로 살펴요: 아침 읽기를 했는지, 오늘의 문제를 다 풀었는지,
 * 다이어리를 썼는지, MB 캘린더를 보고 오늘의 문제를 언제 풀지.
 */
final class Plan {
    private Plan() {}

    /** 오늘의 문제 기본 시각과 고르는 범위(분) */
    static final int PREFER = 21 * 60, EARLIEST = 19 * 60 + 30, LATEST_END = 23 * 60, LEN = 40, REST = 20;

    static JSONObject store(Context c) {
        return Data.parse(Data.prefs(c).getString("store", "{}"));
    }

    static JSONObject days(Context c) {
        return Data.parse(Data.prefs(c).getString("days", "{}"));
    }

    static List<String> dates(JSONObject days) {
        List<String> ds = new ArrayList<>();
        Iterator<String> it = days.keys();
        while (it.hasNext()) ds.add(it.next());
        Collections.sort(ds, Collections.reverseOrder());
        return ds;
    }

    /** 아침 읽기를 오늘 했는지(글 1편 + 핵심 질문 = 최소 몫, 또는 다 풀었어요) */
    static boolean readingDone(Context c, String date) {
        JSONObject m = store(c).optJSONObject("marks");
        JSONObject x = m == null ? null : m.optJSONObject(date);
        return x != null && (x.optBoolean("done") || x.optInt("k") > 0);
    }

    /** 오늘 올라온 아침 읽기가 있는지 */
    static boolean readingReady(Context c, String date) {
        return days(c).optJSONObject(date) != null;
    }

    /** 다이어리를 썼는지(글이나 기분) */
    static boolean diaryWritten(Context c, String date) {
        JSONObject dy = store(c).optJSONObject("diary");
        JSONObject e = dy == null ? null : dy.optJSONObject(date);
        if (e != null && (!e.optString("text", "").trim().isEmpty() || !e.optString("mood", "").isEmpty())) return true;
        return date.equals(Data.prefs(c).getString("diaryLocal", ""));
    }

    static JSONObject diaryEntry(Context c, String date) {
        JSONObject dy = store(c).optJSONObject("diary");
        JSONObject e = dy == null ? null : dy.optJSONObject(date);
        return e == null ? new JSONObject() : e;
    }

    /** 오늘의 문제: null(없음·쉬는 중) / [푼 수, 문항 수] */
    static int[] book(Context c, String today) {
        JSONObject days = days(c);
        for (String d : dates(days)) {
            JSONObject x = days.optJSONObject(d);
            JSONObject b = x == null ? null : x.optJSONObject("book");
            if (b == null) continue;
            if (b.optBoolean("paused")) return null;
            JSONArray items = b.optJSONArray("items");
            if (items == null || items.length() == 0) continue;
            if (Data.ageDays(today, d) > 3) return null;
            JSONObject all = store(c).optJSONObject("book");
            JSONObject marks = all == null ? null : all.optJSONObject(d);
            int done = 0;
            for (int i = 0; i < items.length(); i++) {
                JSONObject it = items.optJSONObject(i);
                if (it == null) continue;
                String key = it.optString("key", it.optString("ch") + "-" + it.optString("n"));
                JSONObject mk = marks == null ? null : marks.optJSONObject(key);
                if (mk != null && !mk.optString("status", "").isEmpty()) done++;
            }
            return new int[]{done, items.length()};
        }
        return null;
    }

    /** 이번 주(월~금) 칸: 푼 날 ●, 지난 평일 중 안 한 날 ○, 오늘과 앞으로 · */
    static String week(Context c) {
        JSONObject m = store(c).optJSONObject("marks");
        LocalDate t = LocalDate.now(), mon = t.minusDays(t.getDayOfWeek().getValue() - 1);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 5; i++) {
            LocalDate d = mon.plusDays(i);
            JSONObject x = m == null ? null : m.optJSONObject(d.toString());
            boolean did = x != null && (x.optBoolean("done") || x.optInt("k") > 0 || x.optInt("q") > 0);
            sb.append(did ? "●" : d.isBefore(t) ? "○" : "·");
        }
        return sb.toString();
    }

    static int streak(Context c) {
        return Data.prefs(c).getInt("streak", 0);
    }

    /** 알람 단어 미션용 단어들: 오늘 것, 없으면 가장 최근 것 */
    static List<JSONObject> missionWords(Context c) {
        List<JSONObject> out = new ArrayList<>();
        JSONObject days = days(c);
        for (String d : dates(days)) {
            JSONObject x = days.optJSONObject(d);
            JSONArray ws = x == null ? null : x.optJSONArray("mission");
            if (ws == null || ws.length() == 0) continue;
            for (int i = 0; i < ws.length(); i++) if (ws.optJSONObject(i) != null) out.add(ws.optJSONObject(i));
            break;
        }
        return out;
    }

    static int newWordCount(Context c, String date) {
        JSONObject x = days(c).optJSONObject(date);
        JSONArray ws = x == null ? null : x.optJSONArray("words");
        return ws == null ? 0 : ws.length();
    }

    // ---------- MB 캘린더를 보고 오늘의 문제 시간 고르기 ----------

    static final class Slot {
        int start = -1;       // 분, -1 이면 '최소 몫만'
        String why = "";
    }

    private static int mins(String hm) {
        try {
            String[] p = hm.trim().split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (RuntimeException e) {
            return -1;
        }
    }

    /**
     * 기본은 21:00. 그 시간에 일정이 있으면 일정이 끝나고 20분 쉰 뒤의 처음 빈 40분(23:00 전),
     * 그것도 없으면 19:30부터 앞쪽 빈 시간. 하루 종일 일정만 있으면 그 이름을 적어요.
     */
    static Slot problemSlot(JSONArray evs, LocalDate d) {
        Slot s = new Slot();
        List<int[]> busy = new ArrayList<>();
        List<String> names = new ArrayList<>();
        String allDay = "";
        if (evs != null) for (int i = 0; i < evs.length(); i++) {
            JSONObject e = evs.optJSONObject(i);
            if (e == null || !Rows.occursOn(e, d)) continue;
            int a = mins(e.optString("start", ""));
            if (a < 0) {
                if (allDay.isEmpty()) allDay = e.optString("title", "");
                continue;
            }
            int b = mins(e.optString("end", ""));
            if (b <= a) b = a + 60;
            busy.add(new int[]{a, b + REST});
            names.add(e.optString("title", "일정"));
        }
        int pick = free(busy, PREFER);
        if (pick < 0) {
            for (int t = PREFER; t + LEN <= LATEST_END && pick < 0; t += 10) pick = free(busy, t);
            for (int t = PREFER - 10; t >= EARLIEST && pick < 0; t -= 10) pick = free(busy, t);
        }
        s.start = pick;
        if (pick < 0) {
            s.why = "저녁 일정이 꽉 찼어요 · 최소 몫만";
            return s;
        }
        // 바로 앞에 끝난 일정 이름
        String before = "";
        int gap = 9999;
        for (int i = 0; i < busy.size(); i++) {
            int end = busy.get(i)[1];
            if (end <= pick && pick - end < gap && pick - end <= 90) {
                gap = pick - end;
                before = names.get(i);
            }
        }
        if (!before.isEmpty()) s.why = before + " 끝나고";
        else if (busy.isEmpty() && allDay.isEmpty()) s.why = "오늘은 일정이 없어요";
        else if (!allDay.isEmpty()) s.why = allDay + " 있는 날 · 바쁘면 최소 몫만";
        else s.why = "저녁에 빈 시간";
        return s;
    }

    private static int free(List<int[]> busy, int t) {
        if (t < 0 || t + LEN > LATEST_END) return -1;
        for (int[] b : busy) if (t < b[1] && b[0] < t + LEN) return -1;
        return t;
    }

    static boolean weekday(LocalDate d) {
        return d.getDayOfWeek() != DayOfWeek.SATURDAY && d.getDayOfWeek() != DayOfWeek.SUNDAY;
    }

    /** 위젯 '오늘 할 때' 칸의 줄들: {시각, 할 일, 덧붙임, 다 했으면 "1"} */
    static List<String[]> todayLines(Context c) {
        List<String[]> out = new ArrayList<>();
        SharedPreferences p = Data.prefs(c);
        String today = Data.today();
        LocalDate d = LocalDate.now();
        boolean reading = Data.may(p, "reading") && Data.connected(c);
        Alarms.Alarm wake = null, diary = null;
        for (Alarms.Alarm a : Alarms.load(c)) {
            if (!a.on) continue;
            if ("reading".equals(a.after) && wake == null) wake = a;
            if ("diary".equals(a.after) && diary == null) diary = a;
        }
        if (reading && weekday(d) && readingReady(c, today)) {
            String t = wake == null ? "아침" : Alarms.hm(missionTime(wake));
            boolean done = readingDone(c, today);
            out.add(new String[]{t, "아침 읽기", done ? "" : "최소 몫: 글 1편 + 핵심 질문", done ? "1" : ""});
        }
        int[] bk = reading && weekday(d) ? book(c, today) : null;
        if (bk != null) {
            boolean done = bk[0] >= bk[1];
            Slot s = problemSlot(store(c).optJSONArray("events"), d);
            out.add(new String[]{s.start < 0 ? "저녁" : Alarms.hm(s.start), "오늘의 문제" + (done ? "" : " " + bk[0] + "/" + bk[1]),
                    done ? "" : s.why + (s.start < 0 ? "" : " · 약 30분"), done ? "1" : ""});
        }
        if (diary != null || Data.connected(c)) {
            boolean done = diaryWritten(c, today);
            if (diary != null || done) out.add(new String[]{diary == null ? "밤" : Alarms.hm(diary.times[0]), "다이어리", "", done ? "1" : ""});
        }
        return out;
    }

    static int missionTime(Alarms.Alarm a) {
        for (int m : a.times) if (m >= a.missionFrom) return m;
        return a.times[0];
    }
}
