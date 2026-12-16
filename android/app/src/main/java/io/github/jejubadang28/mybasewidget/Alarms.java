package io.github.jejubadang28.mybasewidget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * 알람 목록(이 폰에만 저장)과 예약. 알라미에서 따온 것: 미션으로 끄기, 다시 울림 횟수 제한, 소리 점점 크게,
 * 다시 잠들기 막기(끄고 5분 뒤 '깨어 있어요?'), 끈 뒤에 열 화면. 여기에 더해 한 알람에 시각 여러 개(기상 묶음)를 넣고,
 * 일어나면 그날 남은 시각은 건너뛰어요.
 * 가장 가까운 한 번만 AlarmManager.setAlarmClock 으로 예약하고, 울릴 때마다 다음 것을 다시 예약해요.
 */
final class Alarms {
    private Alarms() {}

    static final String[] MISSIONS = {"word", "math", "type", "shake", "steps", "tiles", "none"};
    static final String[] MISSION_NAMES = {"오늘의 단어", "수학", "따라 쓰기", "흔들기", "걸음 수", "기억 타일", "미션 없음"};
    static final String[] AFTER = {"reading", "book", "home", "diary", "none"};
    static final String[] AFTER_NAMES = {"아침 읽기", "오늘의 문제", "MY BASE 홈", "다이어리", "없음"};
    static final String[] SKIP = {"none", "study", "diary"};
    static final String[] SKIP_NAMES = {"늘 울리기", "아침 몫을 했으면 건너뛰기", "다이어리를 썼으면 건너뛰기"};
    static final String[] DAY_NAMES = {"월", "화", "수", "목", "금", "토", "일"};
    static final String DEFAULT_PHRASE = "I will read one article before school.";

    static final class Alarm {
        int id;
        String label = "";
        int[] times = {7 * 60};   // 하루 안의 분, 작은 것부터
        int days = 0x1F;          // 월=1, 화=2 … 일=64. 0 이면 한 번만
        boolean on = true;
        String mission = "none";
        int count = 3;            // 문제 수
        int level = 1;            // 수학 어려움 0 쉬움 1 보통 2 어려움
        String phrase = "";
        int missionFrom = 0;      // 이 시각(분)부터 울리는 것에만 미션
        boolean sound = true, vibrate = true, ramp = true;
        int snoozeMin = 5, snoozeMax = 2;
        boolean wake = false;     // 다시 잠들기 막기
        boolean stopRest = false; // 일어나면 그날 남은 시각 건너뛰기
        String after = "none";
        String skip = "none";
        String kind = "";         // study_wake / study_diary / study_weekend (학습 계획 알람)

        JSONObject toJson() throws JSONException {
            JSONArray t = new JSONArray();
            for (int m : times) t.put(m);
            return new JSONObject().put("id", id).put("label", label).put("times", t).put("days", days).put("on", on)
                    .put("mission", mission).put("count", count).put("level", level).put("phrase", phrase)
                    .put("missionFrom", missionFrom).put("sound", sound).put("vibrate", vibrate).put("ramp", ramp)
                    .put("snoozeMin", snoozeMin).put("snoozeMax", snoozeMax).put("wake", wake).put("stopRest", stopRest)
                    .put("after", after).put("skip", skip).put("kind", kind);
        }

        static Alarm from(JSONObject o) {
            Alarm a = new Alarm();
            a.id = o.optInt("id");
            a.label = o.optString("label", "");
            JSONArray t = o.optJSONArray("times");
            if (t != null && t.length() > 0) {
                List<Integer> l = new ArrayList<>();
                for (int i = 0; i < t.length(); i++) {
                    int m = t.optInt(i, -1);
                    if (m >= 0 && m < 1440 && !l.contains(m)) l.add(m);
                }
                Collections.sort(l);
                a.times = new int[l.size()];
                for (int i = 0; i < l.size(); i++) a.times[i] = l.get(i);
            }
            if (a.times.length == 0) a.times = new int[]{7 * 60};
            a.days = o.optInt("days", 0x1F) & 0x7F;
            a.on = o.optBoolean("on", true);
            a.mission = o.optString("mission", "none");
            a.count = Math.max(1, Math.min(10, o.optInt("count", 3)));
            a.level = Math.max(0, Math.min(2, o.optInt("level", 1)));
            a.phrase = o.optString("phrase", "");
            a.missionFrom = o.optInt("missionFrom", 0);
            a.sound = o.optBoolean("sound", true);
            a.vibrate = o.optBoolean("vibrate", true);
            a.ramp = o.optBoolean("ramp", true);
            a.snoozeMin = Math.max(1, o.optInt("snoozeMin", 5));
            a.snoozeMax = Math.max(0, o.optInt("snoozeMax", 2));
            a.wake = o.optBoolean("wake", false);
            a.stopRest = o.optBoolean("stopRest", false);
            a.after = o.optString("after", "none");
            a.skip = o.optString("skip", "none");
            a.kind = o.optString("kind", "");
            return a;
        }

        String title() {
            return label == null || label.trim().isEmpty() ? (times.length > 1 ? "알람 묶음" : "알람") : label.trim();
        }

        boolean needsMission(int minute) {
            return !"none".equals(mission) && minute >= missionFrom;
        }

        /** 이 시각을 끄고 깨어 있으면 '일어났어요'로 쳐서 그날 남은 시각을 건너뛸지.
         *  미션이 있는 묶음은 미션 시각(missionFrom) 뒤의 알람을 끈 때만이에요 — 미션 전 알람(예: 5:30)을 끄면 미션 알람(6:00)은 그대로 울려요. */
        boolean stopsRest(int minute) {
            return stopRest && ("none".equals(mission) || minute >= missionFrom);
        }

        /** minute 뒤로 처음 미션이 걸리는 시각(분). 없으면 -1. */
        int missionAfter(int minute) {
            if ("none".equals(mission)) return -1;
            for (int m : times) if (m > minute && m >= missionFrom) return m;
            return -1;
        }
    }

    // ---------- 저장 ----------

    static List<Alarm> load(Context c) {
        List<Alarm> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(Data.prefs(c).getString("alarms", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o != null) out.add(Alarm.from(o));
            }
        } catch (JSONException ignored) {
        }
        return out;
    }

    static void save(Context c, List<Alarm> list) {
        JSONArray a = new JSONArray();
        for (Alarm x : list) {
            try {
                a.put(x.toJson());
            } catch (JSONException ignored) {
            }
        }
        Data.prefs(c).edit().putString("alarms", a.toString()).commit();
        schedule(c);
    }

    static Alarm get(Context c, int id) {
        if (id == TEST_ID) return testAlarm(c);
        for (Alarm a : load(c)) if (a.id == id) return a;
        return null;
    }

    // ---------- 울려 보기 (시험) ----------

    /** 울려 보기용 알람 번호. 고치는 화면의 설정을 그대로 복사해 따로 두고, 진짜 알람 목록·기록은 건드리지 않아요. */
    static final int TEST_ID = -7;

    private static Alarm testAlarm(Context c) {
        try {
            Alarm a = Alarm.from(new JSONObject(Data.prefs(c).getString("alarmTest", "")));
            a.id = TEST_ID;
            a.on = true;
            return a;
        } catch (JSONException e) {
            return null;
        }
    }

    /** a 의 설정으로 울려 봐요. afterSec 이 0 이면 바로, 아니면 그만큼 뒤에 진짜 알람처럼 예약해서 울려요. */
    static void test(Context c, Alarm a, int afterSec) {
        int minute = a.times[0];
        for (int m : a.times) if (m >= a.missionFrom) { minute = m; break; }   // 미션이 걸리는 시각으로
        try {
            JSONObject o = a.toJson().put("id", TEST_ID).put("on", true).put("label", "울려 보기 · " + a.title());
            Data.prefs(c).edit().putString("alarmTest", o.toString()).remove("snz_" + TEST_ID).commit();
        } catch (JSONException e) {
            return;
        }
        if (afterSec <= 0) {
            clearPending(c, TEST_ID);
            Intent svc = new Intent(c, AlarmService.class).setAction(AlarmService.ACTION_RING)
                    .putExtra("id", TEST_ID).putExtra("min", minute).putExtra("mode", "test");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) c.startForegroundService(svc);
            else c.startService(svc);
        } else {
            addPending(c, TEST_ID, "test", minute, System.currentTimeMillis() + afterSec * 1000L);
        }
    }

    static boolean isTest(String mode) {
        return "test".equals(mode);
    }

    static void put(Context c, Alarm a) {
        List<Alarm> list = load(c);
        if (a.id == 0) {
            int max = 0;
            for (Alarm x : list) max = Math.max(max, x.id);
            a.id = max + 1;
            list.add(a);
        } else {
            boolean found = false;
            for (int i = 0; i < list.size(); i++) if (list.get(i).id == a.id) { list.set(i, a); found = true; }
            if (!found) list.add(a);
        }
        save(c, list);
    }

    static void remove(Context c, int id) {
        List<Alarm> list = load(c);
        for (int i = list.size() - 1; i >= 0; i--) if (list.get(i).id == id) list.remove(i);
        save(c, list);
    }

    // ---------- 글자 ----------

    static String hm(int min) {
        return String.format(Locale.US, "%02d:%02d", min / 60, min % 60);
    }

    static String daysText(int days) {
        if (days == 0) return "한 번만";
        if (days == 0x7F) return "매일";
        if (days == 0x1F) return "평일";
        if (days == 0x60) return "주말";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 7; i++) if ((days & (1 << i)) != 0) sb.append(sb.length() == 0 ? "" : " ").append(DAY_NAMES[i]);
        return sb.toString();
    }

    static String missionName(String m) {
        for (int i = 0; i < MISSIONS.length; i++) if (MISSIONS[i].equals(m)) return MISSION_NAMES[i];
        return "미션 없음";
    }

    static String afterName(String m) {
        for (int i = 0; i < AFTER.length; i++) if (AFTER[i].equals(m)) return AFTER_NAMES[i];
        return "없음";
    }

    /** 월=0 … 일=6 */
    static int dayIndex(Calendar cal) {
        return (cal.get(Calendar.DAY_OF_WEEK) + 5) % 7;
    }

    static String ymd(Calendar cal) {
        return String.format(Locale.US, "%04d-%02d-%02d", cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH));
    }

    // ---------- 그날 기록 ----------

    /** 오늘 '일어났어요'(미션·깨어 있어요까지) — 기상 묶음의 남은 시각을 건너뛰어요. */
    static void markUp(Context c, int id) {
        Data.prefs(c).edit().putString("up_" + id, Data.today()).apply();
    }

    static boolean upToday(Context c, int id) {
        return Data.today().equals(Data.prefs(c).getString("up_" + id, ""));
    }

    /** 오늘은 그냥 잘래요: 미션·일어났어요와 상관없이 그 알람의 오늘 남은 시각을 모두 건너뛰어요. */
    static void sleepToday(Context c, int id) {
        Data.prefs(c).edit().putString("sleep_" + id, Data.today()).commit();
    }

    static void unsleep(Context c, int id) {
        Data.prefs(c).edit().remove("sleep_" + id).commit();
    }

    static boolean sleptToday(Context c, int id) {
        return Data.today().equals(Data.prefs(c).getString("sleep_" + id, ""));
    }

    /** 오늘 남은 시각을 건너뛰는 알람이면 내일부터 찾아요(그냥 잘래요, 또는 일어났어요 + 남은 시각 건너뛰기). */
    private static long nextFor(Context c, Alarm a, long from) {
        long t = nextOf(a, from);
        if (t <= 0 || !(sleptToday(c, a.id) || (a.stopRest && upToday(c, a.id)))) return t;
        Calendar end = Calendar.getInstance();
        end.set(Calendar.HOUR_OF_DAY, 23);
        end.set(Calendar.MINUTE, 59);
        end.set(Calendar.SECOND, 59);
        end.set(Calendar.MILLISECOND, 999);
        return t <= end.getTimeInMillis() ? nextOf(a, end.getTimeInMillis()) : t;
    }

    static int snoozesLeft(Context c, Alarm a) {
        String v = Data.prefs(c).getString("snz_" + a.id, "");
        int used = v.startsWith(Data.today() + ":") ? parse(v.substring(11), 0) : 0;
        return Math.max(0, a.snoozeMax - used);
    }

    static void useSnooze(Context c, Alarm a) {
        String v = Data.prefs(c).getString("snz_" + a.id, "");
        int used = v.startsWith(Data.today() + ":") ? parse(v.substring(11), 0) : 0;
        Data.prefs(c).edit().putString("snz_" + a.id, Data.today() + ":" + (used + 1)).apply();
    }

    private static int parse(String s, int d) {
        try {
            return Integer.parseInt(s.trim());
        } catch (NumberFormatException e) {
            return d;
        }
    }

    // ---------- 한 번만 울리는 것 (다시 울림, 깨어 있어요 확인) ----------

    /** mode: snooze(다시 울림) / check(깨어 있어요?) */
    static void addPending(Context c, int id, String mode, int minute, long at) {
        SharedPreferences p = Data.prefs(c);
        JSONArray arr = pending(p);
        JSONArray next = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && !(o.optInt("id") == id && mode.equals(o.optString("mode")))) next.put(o);
        }
        try {
            next.put(new JSONObject().put("id", id).put("mode", mode).put("min", minute).put("at", at));
        } catch (JSONException ignored) {
        }
        p.edit().putString("alarmPend", next.toString()).commit();
        schedule(c);
    }

    static void clearPending(Context c, int id) {
        SharedPreferences p = Data.prefs(c);
        JSONArray arr = pending(p), next = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && o.optInt("id") != id) next.put(o);
        }
        p.edit().putString("alarmPend", next.toString()).commit();
    }

    private static JSONArray pending(SharedPreferences p) {
        try {
            return new JSONArray(p.getString("alarmPend", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    // ---------- 다음 울릴 때 ----------

    /** from 보다 뒤에 처음 울릴 때(밀리초). 없으면 -1. 한 번만 알람은 다음 24시간 안에서 찾아요. */
    static long nextOf(Alarm a, long from) {
        if (!a.on) return -1;
        Calendar cal = Calendar.getInstance();
        for (int d = 0; d <= 7; d++) {
            for (int m : a.times) {
                cal.setTimeInMillis(from);
                cal.add(Calendar.DAY_OF_MONTH, d);
                cal.set(Calendar.HOUR_OF_DAY, m / 60);
                cal.set(Calendar.MINUTE, m % 60);
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);
                long t = cal.getTimeInMillis();
                if (t <= from) continue;
                if (a.days == 0) {
                    if (t - from <= 86400000L) return t;
                    continue;
                }
                if ((a.days & (1 << dayIndex(cal))) != 0) return t;
            }
        }
        return -1;
    }

    static final class Next {
        long at = -1;
        int id;
        int minute;
        String mode = "ring";
    }

    static Next next(Context c, long from) {
        Next best = new Next();
        for (Alarm a : load(c)) {
            long t = nextFor(c, a, from);
            if (t > 0 && (best.at < 0 || t < best.at)) {
                best.at = t;
                best.id = a.id;
                Calendar cal = Calendar.getInstance();
                cal.setTimeInMillis(t);
                best.minute = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
                best.mode = "ring";
            }
        }
        JSONArray arr = pending(Data.prefs(c));
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            long t = o.optLong("at");
            if (t > from - 60000L && (best.at < 0 || t < best.at)) {
                best.at = Math.max(t, from + 1000L);
                best.id = o.optInt("id");
                best.minute = o.optInt("min");
                best.mode = o.optString("mode", "snooze");
            }
        }
        return best;
    }

    /** 가장 가까운 하나만 예약해요. 알람을 바꿀 때, 울린 뒤, 폰을 켰을 때, 시간이 바뀌었을 때 불러요. */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent fire = new Intent(c, AlarmReceiver.class).setAction(AlarmReceiver.ACTION_FIRE);
        PendingIntent old = PendingIntent.getBroadcast(c, 900, fire, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (old != null) am.cancel(old);
        Next n = next(c, System.currentTimeMillis() + 30000L);
        SharedPreferences.Editor ed = Data.prefs(c).edit();
        if (n.at < 0) {
            ed.remove("nextAt").remove("nextId").remove("nextMode").apply();
            return;
        }
        fire.putExtra("id", n.id).putExtra("min", n.minute).putExtra("mode", n.mode).putExtra("at", n.at);
        PendingIntent pi = PendingIntent.getBroadcast(c, 900, fire, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent show = new Intent(c, MainActivity.class).putExtra(MainActivity.EXTRA_TAB, 1).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent showPi = PendingIntent.getActivity(c, 901, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        boolean exact = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) exact = false;
            if (exact) am.setAlarmClock(new AlarmManager.AlarmClockInfo(n.at, showPi), pi);
        } catch (SecurityException e) {
            exact = false;
        }
        if (!exact) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, n.at, pi);
        ed.putLong("nextAt", n.at).putInt("nextId", n.id).putString("nextMode", n.mode).putBoolean("exactOk", exact).apply();
    }

    /** 다음 기상 알람(다이어리처럼 쓰기 화면이 뜨는 알람은 빼고) 한 줄: "토요일 06:00 주말 기상" (없으면 빈 글자) */
    static String nextWakeLine(Context c) {
        long now = System.currentTimeMillis(), best = -1;
        Alarm pick = null;
        for (Alarm a : load(c)) {
            if ("diary".equals(a.after)) continue;
            long t = nextFor(c, a, now);
            if (t > 0 && (best < 0 || t < best)) {
                best = t;
                pick = a;
            }
        }
        if (pick == null) return "";
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(best);
        Calendar today = Calendar.getInstance();
        Calendar tomorrow = Calendar.getInstance();
        tomorrow.add(Calendar.DAY_OF_MONTH, 1);
        String day = ymd(cal).equals(ymd(today)) ? "오늘 " : ymd(cal).equals(ymd(tomorrow)) ? "내일 " : DAY_NAMES[dayIndex(cal)] + "요일 ";
        return day + hm(cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)) + " " + pick.title();
    }

    /** '다음 알람' 한 줄: "06:00 기상 묶음" (없으면 빈 글자) */
    static String nextLine(Context c) {
        SharedPreferences p = Data.prefs(c);
        long at = p.getLong("nextAt", -1);
        if (at < System.currentTimeMillis()) return "";
        Alarm a = get(c, p.getInt("nextId", 0));
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(at);
        Calendar now = Calendar.getInstance();
        String day = cal.get(Calendar.DAY_OF_YEAR) == now.get(Calendar.DAY_OF_YEAR) ? "" :
                cal.getTimeInMillis() - now.getTimeInMillis() < 2 * 86400000L ? "내일 " : DAY_NAMES[dayIndex(cal)] + "요일 ";
        String mode = p.getString("nextMode", "ring");
        String what = a == null ? "알람" : a.title();
        if ("snooze".equals(mode)) what += " (다시 울림)";
        if ("check".equals(mode)) what = "깨어 있어요? 확인";
        return day + hm(cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)) + "  " + what;
    }

    // ---------- 학습 계획 알람 (사용자가 정한 것, 2026-12-13) ----------

    static void addStudyPreset(Context c) {
        List<Alarm> list = load(c);
        for (int i = list.size() - 1; i >= 0; i--) if (list.get(i).kind.startsWith("study_")) list.remove(i);
        int max = 0;
        for (Alarm x : list) max = Math.max(max, x.id);

        Alarm wake = new Alarm();
        wake.id = ++max;
        wake.kind = "study_wake";
        wake.label = "기상 묶음 · 영어 몫";
        wake.times = new int[]{5 * 60 + 30, 6 * 60, 6 * 60 + 30, 7 * 60, 7 * 60 + 30, 7 * 60 + 55, 8 * 60, 8 * 60 + 10};
        wake.days = 0x1F;
        wake.mission = "word";
        wake.count = 3;
        wake.missionFrom = 6 * 60;
        wake.wake = true;
        wake.stopRest = true;
        wake.after = "reading";
        wake.snoozeMax = 0;   // 묶음 안의 다음 시각이 다시 울림 몫을 해요
        list.add(wake);

        Alarm diary = new Alarm();
        diary.id = ++max;
        diary.kind = "study_diary";
        diary.label = "다이어리";
        diary.times = new int[]{23 * 60 + 30};
        diary.days = 0x7F;
        diary.sound = false;
        diary.vibrate = true;
        diary.ramp = false;
        diary.after = "diary";
        diary.skip = "diary";
        diary.snoozeMin = 15;
        diary.snoozeMax = 2;
        list.add(diary);

        Alarm weekend = new Alarm();
        weekend.id = ++max;
        weekend.kind = "study_weekend";
        weekend.label = "주말 기상";
        weekend.times = new int[]{6 * 60};
        weekend.days = 0x60;
        weekend.mission = "math";
        weekend.count = 3;
        weekend.snoozeMin = 5;
        weekend.snoozeMax = 2;
        list.add(weekend);

        Collections.sort(list, (x, y) -> Integer.compare(x.id, y.id));
        save(c, list);
    }

    static boolean hasStudyPreset(Context c) {
        for (Alarm a : load(c)) if (a.kind.startsWith("study_")) return true;
        return false;
    }
}
