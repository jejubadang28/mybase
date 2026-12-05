package io.github.jejubadang28.mybasewidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.StrikethroughSpan;
import android.text.style.StyleSpan;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 위젯의 칸(패널)들을 만들어요. 칸마다 따로 밀어서 봐요.
 * 수업 · 일정 · 학습 플랜 · 메모 · 공부 현황 · 오늘의 단어 · 오늘의 우리말.
 * 사이트 홈의 공부 메모·캘린더·학습 플랜과 같은 규칙이에요.
 */
final class Rows {
    private Rows() {}

    /** 위젯에 놓는 칸의 순서예요. widget.xml 의 p_·t_·l_ 이름과 같아요. */
    static final String[] SECTIONS = {"classes", "sched", "plan", "memo", "study", "words", "ko"};

    static final class Row {
        String title = "";
        CharSequence body = "";
        int bg = 0;          // 배경 그림 (0 이면 없음)
        String hash = "";    // 누르면 열 사이트 화면
        boolean ko = false;  // 누르면 다음 우리말
    }

    static final class Panel {
        String title = "";
        String hash = "";
        boolean ko = false;
        final List<Row> rows = new ArrayList<>();
    }

    private static final String[] WD = {"월", "화", "수", "목", "금", "토", "일"};

    static String wd(LocalDate d) {
        return WD[d.getDayOfWeek().getValue() - 1];
    }

    static String md(LocalDate d) {
        return d.getMonthValue() + "/" + d.getDayOfMonth() + "(" + wd(d) + ")";
    }

    static LocalDate date(String s) {
        try {
            return LocalDate.parse(s);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static LocalTime time(String s) {
        try {
            return LocalTime.parse(s.length() == 4 ? "0" + s : s);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static Row row(String title, CharSequence body, String hash) {
        Row r = new Row();
        r.title = title == null ? "" : title;
        r.body = body == null ? "" : body;
        r.hash = hash == null ? "" : hash;
        return r;
    }

    /** 모든 칸. 비어 있는 칸은 넣지 않아요. */
    static Map<String, Panel> build(Context c) {
        SharedPreferences p = Data.prefs(c);
        JSONObject days = Data.parse(p.getString("days", "{}"));
        JSONObject store = Data.parse(p.getString("store", "{}"));
        List<String> dates = new ArrayList<>();
        Iterator<String> it = days.keys();
        while (it.hasNext()) dates.add(it.next());
        Collections.sort(dates, Collections.reverseOrder());
        LocalDateTime now = LocalDateTime.now();

        Map<String, Panel> out = new LinkedHashMap<>();
        put(out, "classes", classes(Data.parse(p.getString("tt", "{}")), now));
        put(out, "sched", schedule(store.optJSONArray("events"), now.toLocalDate()));
        put(out, "plan", plan(store.optJSONObject("plan"), now.toLocalDate()));
        put(out, "memo", memos(store));
        put(out, "study", study(p, days, dates, store));
        put(out, "words", words(days, dates, store));
        put(out, "ko", kowords(p, days, dates));
        return out;
    }

    /** 한 칸의 줄들 (위젯 목록이 채울 때 써요). */
    static List<Row> rows(Context c, String sec) {
        Panel pn = build(c).get(sec);
        return pn == null ? new ArrayList<>() : pn.rows;
    }

    private static void put(Map<String, Panel> out, String sec, Panel pn) {
        if (pn != null && !pn.rows.isEmpty()) out.put(sec, pn);
    }

    private static void bold(SpannableStringBuilder sb, int from) {
        sb.setSpan(new StyleSpan(Typeface.BOLD), from, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
    }

    // ---------- 수업 (기본 시간표, 한 교시에 한 줄) ----------
    private static Panel classes(JSONObject tt, LocalDateTime now) {
        JSONObject table = tt.optJSONObject("timetable");
        if (table == null) return null;
        JSONArray periods = tt.optJSONArray("periods");
        LocalDate day = now.toLocalDate();
        LocalTime t = now.toLocalTime();
        int w = day.getDayOfWeek().getValue();
        JSONArray subs = w <= 5 ? table.optJSONArray(String.valueOf(w)) : null;
        Panel pn = new Panel();
        pn.hash = "#calendar";
        int cur = -1;
        boolean inClass = false;
        LocalTime lastEnd = subs == null ? null : end(periods, subs.length() - 1);
        if (subs != null && subs.length() > 0 && (lastEnd == null || t.isBefore(lastEnd))) {
            pn.title = "오늘 수업 · " + wd(day);
            for (int i = 0; i < subs.length(); i++) {
                LocalTime e = end(periods, i), s = start(periods, i);
                if (e != null && t.isBefore(e)) {
                    cur = i;
                    inClass = s != null && !t.isBefore(s);
                    break;
                }
            }
        } else {
            LocalDate d = day.plusDays(1);
            while (d.getDayOfWeek().getValue() > 5) d = d.plusDays(1);
            subs = table.optJSONArray(String.valueOf(d.getDayOfWeek().getValue()));
            pn.title = (d.equals(day.plusDays(1)) ? "내일 수업 · " : "다음 수업 · ") + wd(d);
        }
        if (subs == null || subs.length() == 0) return null;
        for (int i = 0; i < subs.length(); i++) {
            SpannableStringBuilder sb = new SpannableStringBuilder();
            sb.append(String.valueOf(i + 1)).append("  ").append(subs.optString(i));
            if (i == cur) {
                LocalTime s = start(periods, i);
                sb.append(inClass ? "  · 지금" : "  · 다음" + (s == null ? "" : " " + s));
                bold(sb, 0);
            }
            pn.rows.add(row("", sb, "#calendar"));
        }
        return pn;
    }

    private static LocalTime start(JSONArray periods, int i) {
        JSONArray pr = periods == null ? null : periods.optJSONArray(i);
        return pr == null ? null : time(pr.optString(0));
    }

    private static LocalTime end(JSONArray periods, int i) {
        JSONArray pr = periods == null || i < 0 ? null : periods.optJSONArray(i);
        return pr == null ? null : time(pr.optString(1));
    }

    // ---------- 일정 (캘린더) ----------
    static boolean occursOn(JSONObject ev, LocalDate d) {
        LocalDate s = date(ev.optString("date"));
        if (s == null || d.isBefore(s)) return false;
        JSONArray skip = ev.optJSONArray("skip");
        if (skip != null) for (int i = 0; i < skip.length(); i++) if (d.toString().equals(skip.optString(i))) return false;
        JSONObject r = ev.optJSONObject("repeat");
        String f = r == null ? "none" : r.optString("freq", "none");
        if ("none".equals(f)) return d.equals(s);
        String until = r.optString("until", "");
        if (!until.isEmpty() && d.toString().compareTo(until) > 0) return false;
        int iv = Math.max(1, r.optInt("interval", 1));
        switch (f) {
            case "daily":
                return ChronoUnit.DAYS.between(s, d) % iv == 0;
            case "weekly": {
                int dow = d.getDayOfWeek().getValue() % 7;   // 일요일 0 … 토요일 6 (사이트와 같게)
                JSONArray by = r.optJSONArray("byDay");
                boolean hit = false;
                if (by == null || by.length() == 0) hit = dow == s.getDayOfWeek().getValue() % 7;
                else for (int i = 0; i < by.length(); i++) if (by.optInt(i, -1) == dow) hit = true;
                if (!hit) return false;
                LocalDate ws = s.minusDays(s.getDayOfWeek().getValue() % 7), wdd = d.minusDays(d.getDayOfWeek().getValue() % 7);
                return (ChronoUnit.DAYS.between(ws, wdd) / 7) % iv == 0;
            }
            case "monthly":
                if (d.getDayOfMonth() != s.getDayOfMonth()) return false;
                return ((d.getYear() - s.getYear()) * 12 + d.getMonthValue() - s.getMonthValue()) % iv == 0;
            case "yearly":
                if (d.getDayOfMonth() != s.getDayOfMonth() || d.getMonthValue() != s.getMonthValue()) return false;
                return (d.getYear() - s.getYear()) % iv == 0;
            default:
                return false;
        }
    }

    private static boolean allDay(JSONObject ev) {
        return ev.optString("start", "").isEmpty();   // 사이트: 시작 시간이 없으면 종일
    }

    private static List<JSONObject> eventsOn(JSONArray evs, LocalDate d) {
        List<JSONObject> list = new ArrayList<>();
        for (int i = 0; i < evs.length(); i++) {
            JSONObject e = evs.optJSONObject(i);
            if (e != null && occursOn(e, d)) list.add(e);
        }
        Collections.sort(list, (a, b) -> {
            boolean aa = allDay(a), bb = allDay(b);
            if (aa != bb) return aa ? -1 : 1;
            return a.optString("start", "").compareTo(b.optString("start", ""));
        });
        return list;
    }

    private static String evBody(JSONObject e) {
        String loc = e.optString("location", "");
        return e.optString("title", "(제목 없음)") + (loc.isEmpty() ? "" : " · " + loc);
    }

    /** D-day 일정, 그리고 앞으로 2주 일정을 날짜 차례로 (밀어서 더 봐요). */
    private static Panel schedule(JSONArray evs, LocalDate today) {
        if (evs == null || evs.length() == 0) return null;
        Panel pn = new Panel();
        pn.title = "일정";
        pn.hash = "#calendar";
        List<long[]> dd = new ArrayList<>();
        for (int i = 0; i < evs.length(); i++) {
            JSONObject e = evs.optJSONObject(i);
            if (e == null || !e.optBoolean("dday")) continue;
            for (int n = 0; n <= 366; n++) {
                if (occursOn(e, today.plusDays(n))) {
                    dd.add(new long[]{n, i});
                    break;
                }
            }
        }
        Collections.sort(dd, (a, b) -> Long.compare(a[0], b[0]));
        for (int k = 0; k < Math.min(3, dd.size()); k++) {
            long n = dd.get(k)[0];
            SpannableStringBuilder sb = new SpannableStringBuilder(n == 0 ? "D-day" : "D-" + n);
            bold(sb, 0);
            sb.append("  ").append(evs.optJSONObject((int) dd.get(k)[1]).optString("title"));
            pn.rows.add(row("", sb, "#calendar"));
        }
        for (int n = 0; n <= 14 && pn.rows.size() < 20; n++) {
            LocalDate d = today.plusDays(n);
            String when = n == 0 ? "오늘" : n == 1 ? "내일" : md(d);
            for (JSONObject e : eventsOn(evs, d)) {
                pn.rows.add(row(when + " · " + (allDay(e) ? "종일" : e.optString("start")), evBody(e), "#calendar"));
            }
        }
        if (pn.rows.isEmpty()) {
            for (int n = 15; n <= 60; n++) {
                List<JSONObject> l = eventsOn(evs, today.plusDays(n));
                if (!l.isEmpty()) {
                    pn.rows.add(row(md(today.plusDays(n)) + " · " + (allDay(l.get(0)) ? "종일" : l.get(0).optString("start")), evBody(l.get(0)), "#calendar"));
                    break;
                }
            }
        }
        return pn;
    }

    // ---------- 학습 플랜 (오늘 요일에 정한 공부) ----------
    private static Panel plan(JSONObject plan, LocalDate today) {
        JSONArray items = plan == null ? null : plan.optJSONArray("items");
        if (items == null || items.length() == 0) return null;
        int dow = today.getDayOfWeek().getValue() % 7;   // 일요일 0 … 토요일 6 (사이트와 같게)
        JSONObject doneAll = plan.optJSONObject("done");
        JSONObject done = doneAll == null ? null : doneAll.optJSONObject(today.toString());
        Panel pn = new Panel();
        pn.hash = "#plan";
        int n = 0, ok = 0;
        List<Row> todo = new ArrayList<>(), fin = new ArrayList<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject it = items.optJSONObject(i);
            JSONArray ds = it == null ? null : it.optJSONArray("days");
            if (ds == null) continue;
            boolean hit = false;
            for (int k = 0; k < ds.length(); k++) if (ds.optInt(k, -1) == dow) hit = true;
            if (!hit) continue;
            n++;
            boolean d = done != null && done.has(it.optString("id"));
            int min = it.optInt("min");
            SpannableStringBuilder sb = new SpannableStringBuilder(d ? "✓ " : "○ ");
            int from = sb.length();
            sb.append(it.optString("title"));
            if (d) {
                ok++;
                sb.setSpan(new StrikethroughSpan(), from, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
            if (min > 0) sb.append("  ").append(String.valueOf(min)).append("분");
            (d ? fin : todo).add(row("", sb, "#plan"));
        }
        if (n == 0) return null;
        pn.title = "학습 플랜 " + ok + "/" + n + (ok == n ? " ✓" : "");
        pn.rows.addAll(todo);
        pn.rows.addAll(fin);
        return pn;
    }

    // ---------- 📒 오늘의 문제 ----------
    private static String stripPage(Object page) {
        String s = String.valueOf(page);
        return s.endsWith("쪽") ? s.substring(0, s.length() - 1) : s;
    }

    private static Row book(JSONObject days, List<String> dates, JSONObject store) {
        String today = Data.today(), bookDate = null;
        JSONObject book = null;
        for (String d : dates) {
            JSONObject x = days.optJSONObject(d);
            JSONObject b = x == null ? null : x.optJSONObject("book");
            if (b == null) continue;
            if (b.optBoolean("paused")) return null;   // 문제집 쉬는 중이면 띄우지 않아요 (사이트와 같게)
            JSONArray items = b.optJSONArray("items");
            if (items != null && items.length() > 0) {
                if (Data.ageDays(today, d) > 3) return null;
                book = b;
                bookDate = d;
                break;
            }
        }
        if (book == null) return null;
        JSONArray items = book.optJSONArray("items");
        JSONObject bookMarks = store.optJSONObject("book");
        JSONObject marks = bookMarks == null ? null : bookMarks.optJSONObject(bookDate);
        int n = items.length(), done = 0, right = 0;
        boolean selfOnly = true;
        List<String> pages = new ArrayList<>(), labels = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            JSONObject x = items.optJSONObject(i);
            if (x == null) continue;
            String key = x.optString("key", x.optString("ch") + "-" + x.optString("n"));
            JSONObject mk = marks == null ? null : marks.optJSONObject(key);
            String st = mk == null ? "" : mk.optString("status", "");
            if (!st.isEmpty()) done++;
            if ("correct".equals(st)) right++;
            if (!"self".equals(x.optString("kind")) && x.has("answer")) selfOnly = false;
            if (x.has("page")) {
                String pg = stripPage(x.opt("page"));
                if (!pages.contains(pg)) pages.add(pg);
            }
            labels.add(x.optString("label", key));
        }
        boolean review = "review".equals(book.optString("mode"));
        SpannableStringBuilder sb = new SpannableStringBuilder();
        if (done < n) sb.append(done + " / " + n + " 풀었어요" + (pages.isEmpty() ? "" : " · " + String.join("·", pages) + "쪽"));
        else if (selfOnly) sb.append("오늘 몫을 다 했어요 ✓");
        else sb.append("다 풀었어요 ✓ " + n + "개 중 " + right + "개 맞음");
        bold(sb, 0);
        sb.append("\n").append(String.join(", ", labels));
        Row r = row("📒 " + (review ? "다시 풀 문제" : "오늘의 문제") + (done < n ? (review ? " · 일요일" : " · 저녁에") : ""), sb, "#book");
        r.bg = R.drawable.row_book_bg;
        return r;
    }

    // ---------- 공부 현황 (한 가지에 한 줄) ----------
    private static Panel study(SharedPreferences p, JSONObject days, List<String> dates, JSONObject store) {
        String today = Data.today();
        JSONObject marks = store.optJSONObject("marks");
        Panel pn = new Panel();
        pn.title = "공부 현황";
        pn.hash = "#reading";
        Row bk = book(days, dates, store);
        if (bk != null) pn.rows.add(bk);

        // 📰 아침 읽기
        String rdDate = dates.isEmpty() ? null : dates.get(0);
        if (rdDate == null) {
            pn.rows.add(row("📰 아침 읽기", "아직 받은 글이 없어요", "#reading"));
        } else if (Data.ageDays(today, rdDate) > 1) {
            LocalDate d = date(rdDate);
            pn.rows.add(row("📰 아침 읽기", "새 글이 아직 안 왔어요 (마지막 " + (d == null ? rdDate : md(d)) + ")", "#reading"));
        } else {
            JSONObject day = days.optJSONObject(rdDate);
            if (day == null) day = new JSONObject();
            JSONObject m = marks == null ? null : marks.optJSONObject(rdDate);
            int nk = day.optInt("nKey"), nq = day.optInt("nQuiz"), nr = day.optInt("nRecall");
            int total = nk + nq + nr;
            int k = m == null ? 0 : m.optInt("k"), q = m == null ? 0 : m.optInt("q"), rr = m == null ? 0 : m.optInt("r");
            int qc = m == null ? 0 : m.optInt("qc"), rc = m == null ? 0 : m.optInt("rc");
            int ans = Math.min(total, k + q + rr);
            boolean done = (m != null && m.optBoolean("done")) || (total > 0 && ans >= total);
            String head = "📰 아침 읽기" + (rdDate.equals(today) ? "" : " (어제)");
            String hash = "#read-" + rdDate;
            if (done) pn.rows.add(row(head, "다 풀었어요 ✓ 뜻 " + qc + "/" + nq + " · 떠올리기 " + rc + "/" + nr, hash));
            else if (ans > 0) pn.rows.add(row(head, ans + " / " + total + " 풀었어요", hash));
            else pn.rows.add(row(head, "아직 안 풀었어요" + (total > 0 ? " · " + total + "문제" : ""), hash));
            int nRoot = day.optInt("nRoot");
            if (nRoot > 0) {
                int ro = Math.min(nRoot, m == null ? 0 : m.optInt("ro"));
                pn.rows.add(row("🧩 단어 조각", ro >= nRoot ? "다 했어요 ✓" : ro + " / " + nRoot, "#roots"));
            }
        }

        // 📝 주간 점검 (일주일 안에 나온 것)
        for (String d : dates) {
            JSONObject day = days.optJSONObject(d);
            int nt = day == null ? 0 : day.optInt("nTest");
            if (nt <= 0) continue;
            if (Data.ageDays(today, d) > 6) break;
            JSONObject m = marks == null ? null : marks.optJSONObject(d);
            JSONObject t = m == null ? null : m.optJSONObject("t");
            int done = t == null ? 0 : t.optInt("done");
            if (done >= nt) pn.rows.add(row("📝 주간 점검", "다 했어요 ✓ " + t.optInt("c") + "/" + nt + " (" + t.optInt("pct") + "%)", "#test"));
            else pn.rows.add(row("📝 주간 점검", done > 0 ? done + " / " + nt + " 풀었어요" : "아직 안 풀었어요 · " + nt + "문제", "#test"));
            break;
        }

        // 🔥 연속 · 단어장
        int streak = p.getInt("streak", -1);
        if (streak >= 0) pn.rows.add(row("🔥 연속", streak + "일째", "#reading"));
        JSONObject wb = Data.parse(p.getString("wb", "{}"));
        if (wb.length() > 0) {
            List<String> bits = new ArrayList<>();
            bits.add("외운 " + wb.optInt("known"));
            int learning = wb.optInt("learning") + wb.optInt("shaky");
            if (learning > 0) bits.add("배우는 중 " + learning);
            if (wb.optInt("expose") > 0) bits.add("익히는 중 " + wb.optInt("expose"));
            pn.rows.add(row("📚 단어장", String.join(" · ", bits), "#drill"));
        }
        return pn;
    }

    // ---------- 메모 (한 줄에 하나씩) ----------
    private static Panel memos(JSONObject store) {
        JSONArray todos = store.optJSONArray("todos");
        if (todos == null || todos.length() == 0) return null;
        Panel pn = new Panel();
        pn.title = "메모 " + todos.length() + "개";
        for (int i = 0; i < todos.length(); i++) pn.rows.add(row("", "• " + todos.optString(i), ""));
        return pn;
    }

    // ---------- 오늘의 단어 (사이트에서 '봤어요' 한 단어는 빼요) ----------
    private static Panel words(JSONObject days, List<String> dates, JSONObject store) {
        String today = Data.today();
        String homeDate = dates.isEmpty() ? null : dates.get(0);
        if (homeDate == null || Data.ageDays(today, homeDate) > 1) return null;
        JSONObject hd = days.optJSONObject(homeDate);
        JSONArray ws = hd == null ? null : hd.optJSONArray("words");
        if (ws == null) return null;
        JSONObject seenAll = store.optJSONObject("wordsSeen");
        JSONObject seen = seenAll == null ? null : seenAll.optJSONObject(homeDate);
        Panel pn = new Panel();
        pn.hash = "#read-" + homeDate;
        for (int i = 0; i < ws.length(); i++) {
            JSONObject w = ws.optJSONObject(i);
            if (w == null) continue;
            String word = w.optString("w");
            if (seen != null && seen.has(word)) continue;
            SpannableStringBuilder sb = new SpannableStringBuilder(word);
            bold(sb, 0);
            sb.append("\n").append(w.optString("ko"));
            pn.rows.add(row("", sb, pn.hash));
        }
        pn.title = "오늘의 단어 " + pn.rows.size() + "개";
        return pn;
    }

    // ---------- 오늘의 우리말 (누를 때마다 다음 말) ----------
    private static Panel kowords(SharedPreferences p, JSONObject days, List<String> dates) {
        String today = Data.today();
        JSONArray ko = null;
        for (String d : dates) {
            JSONObject x = days.optJSONObject(d);
            JSONArray k = x == null ? null : x.optJSONArray("kowords");
            if (k != null && k.length() > 0 && Data.ageDays(today, d) <= 3) {
                ko = k;
                break;
            }
        }
        if (ko == null) return null;
        int n = Math.min(3, ko.length());
        JSONObject x = ko.optJSONObject(Math.abs(p.getInt("koIdx", 0)) % n);
        if (x == null) x = new JSONObject();
        StringBuilder parts = new StringBuilder();
        JSONArray pa = x.optJSONArray("parts");
        if (pa != null) {
            for (int i = 0; i < pa.length(); i++) {
                JSONObject q = pa.optJSONObject(i);
                if (q == null) continue;
                if (parts.length() > 0) parts.append(" + ");
                parts.append(q.optString("s"));
                String m = q.optString("m");
                if (!m.isEmpty()) parts.append("(").append(m).append(")");
            }
        } else {
            parts.append(x.optString("split"));
        }
        String mean = x.optString("meaning"), en = x.optString("en");
        SpannableStringBuilder sb = new SpannableStringBuilder();
        sb.append(x.optString("word"));
        bold(sb, 0);
        if (parts.length() > 0) sb.append("  ").append(parts.toString());
        sb.append("\n").append(mean).append(en.isEmpty() ? "" : " · " + en);
        Panel pn = new Panel();
        pn.title = "오늘의 우리말 · 누르면 다음 말 (" + (Math.abs(p.getInt("koIdx", 0)) % n + 1) + "/" + n + ")";
        pn.ko = true;
        Row r = row("", sb, "");
        r.ko = true;
        pn.rows.add(r);
        return pn;
    }
}
