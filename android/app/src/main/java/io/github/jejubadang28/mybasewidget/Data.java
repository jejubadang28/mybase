package io.github.jejubadang28.mybasewidget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;

/**
 * MY BASE 드라이브(Apps Script)에서 위젯에 필요한 것만 받아 이 폰에 저장해요.
 * 사이트와 같은 방식으로 'me'(누구인지·허락된 메뉴), 'load'(그 계정의 저장 자료), 'readings'(아침 읽기),
 * 'tt'(그 계정의 학교 시간표), 'shared'(공지)를 불러요.
 * 주소와 위젯 열쇠(계정마다 따로, session)는 사이트의 '위젯 연결' 버튼이 넘겨주고, 이 앱 안에만 저장돼요.
 * 예전 방식(주인 KEY)으로 연결한 폰도 그대로 돼요.
 */
final class Data {
    static final String PREFS = "mybase";
    static final String BASE = "https://jejubadang28.github.io/pawddy/";
    static final String SITE = BASE + "index.html";
    /** 저장 모양이 바뀌면 숫자를 올려요. 예전 모양의 읽기 자료는 지우고 다시 받아요. */
    static final int SHAPE = 3;

    private Data() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean connected(Context c) {
        SharedPreferences p = prefs(c);
        return p.getString("url", null) != null && (p.getString("key", null) != null || p.getString("session", null) != null);
    }

    /** 허락된 메뉴. 예전 방식(KEY)이나 아직 모르면 모두 허락으로 봐요. */
    static boolean may(SharedPreferences p, String menu) {
        String m = p.getString("menus", null);
        if (m == null) return true;
        try {
            JSONArray a = new JSONArray(m);
            for (int i = 0; i < a.length(); i++) if (menu.equals(a.optString(i))) return true;
        } catch (JSONException ignored) {
        }
        return false;
    }

    static boolean owner(SharedPreferences p) {
        return !"friend".equals(p.getString("role", "owner"));
    }

    /** 세션(위젯 열쇠)이 있으면 그것으로, 없으면 KEY 로 보내요. */
    private static JSONObject auth(SharedPreferences p, String action) throws JSONException {
        JSONObject o = new JSONObject().put("action", action);
        String s = p.getString("session", null);
        if (s != null) o.put("session", s);
        else o.put("key", p.getString("key", ""));
        return o;
    }

    static boolean validUrl(String u) {
        return u != null && u.startsWith("https://script.google.com/macros/");
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /** date 가 today 보다 며칠 전인지. 날짜를 못 읽으면 아주 큰 수. */
    static long ageDays(String today, String date) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            long a = f.parse(today).getTime(), b = f.parse(date).getTime();
            return Math.round((a - b) / 86400000.0);
        } catch (ParseException | NullPointerException e) {
            return 9999;
        }
    }

    static JSONObject parse(String s) {
        try {
            return new JSONObject(s == null ? "{}" : s);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        return out.toString("UTF-8");
    }

    /** Apps Script 는 POST 뒤에 다른 주소로 보내요(302). 그 주소는 GET 으로 받아요. */
    static String post(String url, String body) throws IOException {
        String target = url, method = "POST";
        byte[] payload = body.getBytes(StandardCharsets.UTF_8);
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection con = (HttpURLConnection) new URL(target).openConnection();
            con.setInstanceFollowRedirects(false);
            con.setConnectTimeout(15000);
            con.setReadTimeout(25000);
            con.setRequestMethod(method);
            if ("POST".equals(method)) {
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "text/plain;charset=utf-8");
                OutputStream os = con.getOutputStream();
                os.write(payload);
                os.close();
            }
            int code = con.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = con.getHeaderField("Location");
                con.disconnect();
                if (loc == null) throw new IOException("주소 이동 실패");
                target = new URL(new URL(target), loc).toString();
                if (code != 307 && code != 308) method = "GET";
                continue;
            }
            String text = read(code >= 400 ? con.getErrorStream() : con.getInputStream());
            con.disconnect();
            if (code >= 400) throw new IOException("HTTP " + code);
            return text;
        }
        throw new IOException("주소 이동이 너무 많아요");
    }

    private static JSONObject call(String url, JSONObject body) throws IOException, JSONException {
        JSONObject j = new JSONObject(post(url, body.toString()));
        if (!j.optBoolean("ok")) {
            if (j.has("auth") && !j.optBoolean("auth", true)) throw new IOException("연결이 끊겼어요. MY BASE → 나 → 위젯 연결을 다시 눌러 주세요");
            throw new IOException(j.optString("error", "드라이브 답이 없어요"));
        }
        return j;
    }

    /** 위젯에 필요한 부분만 남긴 하루치 읽기. */
    static JSONObject slimDay(JSONObject d) throws JSONException {
        JSONObject o = new JSONObject();
        o.put("u", d.optLong("u"));
        JSONObject book = d.optJSONObject("book");
        if (book != null) o.put("book", book);
        JSONArray kw = d.optJSONArray("kowords");
        if (kw != null) o.put("kowords", kw);
        JSONArray fresh = new JSONArray(), any = new JSONArray();
        JSONObject gloss = d.optJSONObject("gloss");
        if (gloss != null) {
            Iterator<String> it = gloss.keys();
            while (it.hasNext()) {
                String k = it.next();
                JSONObject g = gloss.optJSONObject(k);
                if (g == null) continue;
                JSONObject w = new JSONObject().put("w", k).put("ko", g.optString("ko", ""));
                if (g.optBoolean("isNew")) fresh.put(w);
                if (any.length() < 5) any.put(w);
            }
        }
        o.put("words", fresh.length() > 0 ? fresh : any);
        o.put("mission", missionWords(d, gloss));
        // 공부 현황용 문제 수
        int nKey = 0;
        JSONArray arts = d.optJSONArray("articles");
        if (arts != null) for (int i = 0; i < arts.length(); i++) {
            JSONObject a = arts.optJSONObject(i);
            if (a != null && a.optJSONObject("keyQ") != null) nKey++;
        }
        o.put("nKey", nKey);
        o.put("nQuiz", len(d.optJSONArray("quiz")));
        o.put("nRecall", len(d.optJSONArray("recall")));
        JSONObject rq = d.optJSONObject("rootQuiz");
        o.put("nRoot", rq == null ? 0 : len(rq.optJSONArray("en")));
        JSONObject test = d.optJSONObject("test");
        o.put("nTest", test == null ? 0 : len(test.optJSONArray("items")));
        return o;
    }

    /** 알람 '오늘의 단어' 미션용: 새 단어부터 12개까지 {w, ko, ch(헷갈리는 뜻 보기), s(글 속 문장)} */
    private static JSONArray missionWords(JSONObject d, JSONObject gloss) throws JSONException {
        JSONArray out = new JSONArray();
        if (gloss == null) return out;
        java.util.List<String> keys = new java.util.ArrayList<>();
        Iterator<String> it = gloss.keys();
        while (it.hasNext()) keys.add(it.next());
        java.util.List<String> order = new java.util.ArrayList<>();
        for (String k : keys) { JSONObject g = gloss.optJSONObject(k); if (g != null && g.optBoolean("isNew")) order.add(k); }
        for (String k : keys) if (!order.contains(k)) order.add(k);
        StringBuilder all = new StringBuilder();
        JSONArray arts = d.optJSONArray("articles");
        if (arts != null) for (int i = 0; i < arts.length(); i++) {
            JSONObject a = arts.optJSONObject(i);
            JSONArray ps = a == null ? null : a.optJSONArray("paragraphs");
            if (ps != null) for (int j = 0; j < ps.length(); j++) all.append(ps.optString(j)).append("\n");
        }
        String text = all.toString();
        for (String k : order) {
            if (out.length() >= 12) break;
            JSONObject g = gloss.optJSONObject(k);
            if (g == null || g.optString("ko", "").isEmpty()) continue;
            JSONObject w = new JSONObject().put("w", k).put("ko", g.optString("ko"));
            JSONArray ch = g.optJSONArray("choices");
            if (ch != null) w.put("ch", ch);
            String s = sentenceOf(text, k);
            if (!s.isEmpty()) w.put("s", s);
            out.put(w);
        }
        return out;
    }

    /** 글에서 {{보이는꼴|lemma}} 가 든 문장 하나를 표시 없이 꺼내요. */
    private static String sentenceOf(String text, String lemma) {
        int at = text.indexOf("|" + lemma + "}}");
        if (at < 0) return "";
        int from = Math.max(Math.max(text.lastIndexOf(". ", at), text.lastIndexOf("\n", at)), Math.max(text.lastIndexOf("? ", at), text.lastIndexOf("! ", at)));
        from = from < 0 ? 0 : from + 1;
        int to = text.length();
        for (String end : new String[]{". ", "? ", "! ", "\n"}) {
            int e = text.indexOf(end, at);
            if (e >= 0 && e + 1 < to) to = e + 1;
        }
        String s = text.substring(from, Math.min(to, text.length())).trim();
        s = s.replaceAll("\\{\\{([^|}]*)\\|[^}]*\\}\\}", "$1").replaceAll("\\{\\{([^}]*)\\}\\}", "$1");
        return s.length() > 220 ? "" : s;
    }

    private static int len(JSONArray a) {
        return a == null ? 0 : a.length();
    }

    /** {문항: {status}} 에서 [푼 수, 맞힌 수] */
    private static int[] count(JSONObject o) {
        int[] r = {0, 0};
        if (o == null) return r;
        Iterator<String> it = o.keys();
        while (it.hasNext()) {
            JSONObject x = o.optJSONObject(it.next());
            String st = x == null ? "" : x.optString("status", "");
            if (st.isEmpty()) continue;
            r[0]++;
            if ("correct".equals(st)) r[1]++;
        }
        return r;
    }

    /** 사이트 저장 자료에서 남은 메모, 문제집 기록, 본 단어만 남겨요. */
    static JSONObject slimStore(JSONObject data) throws JSONException {
        JSONObject s = new JSONObject();
        JSONArray open = new JSONArray();
        String[] lists = {"todos", "memos"};
        for (String name : lists) {
            JSONArray arr = data.optJSONArray(name);
            if (arr == null) continue;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null || t.optBoolean("done")) continue;
                String text = t.optString("text", "").trim();
                if (!text.isEmpty()) open.put(text);
            }
        }
        s.put("todos", open);
        JSONObject book = new JSONObject();
        JSONObject marks = data.optJSONObject("marks");
        if (marks != null) {
            Iterator<String> it = marks.keys();
            while (it.hasNext()) {
                String date = it.next();
                JSONObject m = marks.optJSONObject(date);
                JSONObject b = m == null ? null : m.optJSONObject("book");
                if (b != null && b.length() > 0) book.put(date, b);
            }
        }
        s.put("book", book);
        JSONObject seen = data.optJSONObject("wordsSeen");
        if (seen != null) s.put("wordsSeen", seen);

        // 날짜별 푼 기록 요약 (최근 10일)
        JSONObject sum = new JSONObject();
        if (marks != null) {
            java.util.List<String> ds = new java.util.ArrayList<>();
            Iterator<String> it = marks.keys();
            while (it.hasNext()) ds.add(it.next());
            java.util.Collections.sort(ds, java.util.Collections.reverseOrder());
            for (int i = 0; i < Math.min(10, ds.size()); i++) {
                JSONObject m = marks.optJSONObject(ds.get(i));
                if (m == null) continue;
                int[] q = count(m.optJSONObject("quiz")), k = count(m.optJSONObject("keyq")), r = count(m.optJSONObject("recall"));
                JSONObject x = new JSONObject().put("q", q[0]).put("qc", q[1]).put("k", k[0]).put("r", r[0]).put("rc", r[1])
                        .put("done", m.optLong("doneAt") > 0);
                JSONObject roots = m.optJSONObject("roots");
                x.put("ro", roots == null ? 0 : count(roots.optJSONObject("en"))[0]);
                JSONObject test = m.optJSONObject("test");
                JSONObject ts = test == null ? null : test.optJSONObject("summary");
                if (ts != null) x.put("t", ts);
                else if (test != null) {
                    int[] ti = count(test.optJSONObject("items"));
                    x.put("t", new JSONObject().put("done", ti[0]).put("c", ti[1]).put("pct", 0));
                }
                sum.put(ds.get(i), x);
            }
        }
        s.put("marks", sum);

        // 다이어리: 오늘·어제 칸만 (알람의 '바로 쓰기'가 이어 쓰고, 썼으면 알람을 건너뛰어요)
        JSONObject diary = data.optJSONObject("diary");
        if (diary != null) {
            JSONObject dy = new JSONObject();
            String t0 = today(), t1 = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(System.currentTimeMillis() - 86400000L));
            for (String k : new String[]{t0, t1}) if (diary.optJSONObject(k) != null) dy.put(k, diary.optJSONObject(k));
            s.put("diary", dy);
        }

        // 일정 (캘린더)
        JSONArray evs = data.optJSONArray("events");
        s.put("events", evs == null ? new JSONArray() : evs);

        // 학습 플랜 (요일별 할 공부 + 오늘 한 것)
        JSONObject plan = data.optJSONObject("plan");
        if (plan != null) {
            JSONObject pl = new JSONObject();
            JSONArray items = plan.optJSONArray("items");
            pl.put("items", items == null ? new JSONArray() : items);
            JSONObject done = plan.optJSONObject("done");
            String today = today();
            if (done != null && done.optJSONObject(today) != null) pl.put("done", new JSONObject().put(today, done.optJSONObject(today)));
            s.put("plan", pl);
        }
        return s;
    }

    /**
     * 다이어리 한 칸을 드라이브에 넣어요. 새 드라이브 코드(diaryPut)가 없으면 받아서 합친 뒤 통째로 저장해요.
     * 실패하면 null 대신 이유를 돌려주고, 다음 새로 고침 때 다시 보내도록 남겨 둬요.
     */
    static String diaryPut(Context c, String date, JSONObject entry) {
        SharedPreferences p = prefs(c);
        try {
            JSONObject pend = parse(p.getString("diaryPend", "{}"));
            pend.put(date, entry);
            p.edit().putString("diaryPend", pend.toString()).commit();
        } catch (JSONException ignored) {
        }
        // 이 폰에 둔 자료에도 바로 넣어요(위젯·알람 건너뛰기)
        try {
            JSONObject st = parse(p.getString("store", "{}"));
            JSONObject dy = st.optJSONObject("diary");
            if (dy == null) { dy = new JSONObject(); st.put("diary", dy); }
            JSONObject cur = dy.optJSONObject(date);
            if (cur == null) cur = new JSONObject();
            Iterator<String> it = entry.keys();
            while (it.hasNext()) { String k = it.next(); cur.put(k, entry.get(k)); }
            dy.put(date, cur);
            p.edit().putString("store", st.toString()).apply();
        } catch (JSONException ignored) {
        }
        if (!connected(c)) return "MY BASE와 아직 연결되지 않았어요";
        return flushDiary(c);
    }

    /** 남아 있는 다이어리 칸들을 보내요. 모두 보내면 null. */
    static synchronized String flushDiary(Context c) {
        SharedPreferences p = prefs(c);
        String url = p.getString("url", null);
        JSONObject pend = parse(p.getString("diaryPend", "{}"));
        if (pend.length() == 0 || url == null) return null;
        String err = null;
        java.util.List<String> sent = new java.util.ArrayList<>();
        Iterator<String> it = pend.keys();
        while (it.hasNext()) {
            String date = it.next();
            JSONObject entry = pend.optJSONObject(date);
            if (entry == null) { sent.add(date); continue; }
            try {
                try {
                    call(url, auth(p, "diaryPut").put("date", date).put("entry", entry));
                } catch (IOException e) {
                    String m = e.getMessage() == null ? "" : e.getMessage();
                    if (!m.contains("모르는 요청") && !m.contains("쓸 수 없는 기능")) throw e;
                    // 예전 드라이브 코드: 받아서 그날 칸만 바꿔 통째로 저장
                    JSONObject data = call(url, auth(p, "load")).optJSONObject("data");
                    if (data == null) data = new JSONObject();
                    JSONObject dy = data.optJSONObject("diary");
                    if (dy == null) { dy = new JSONObject(); data.put("diary", dy); }
                    JSONObject cur = dy.optJSONObject(date);
                    if (cur == null) cur = new JSONObject().put("text", "").put("mood", "");
                    Iterator<String> ks = entry.keys();
                    while (ks.hasNext()) { String k = ks.next(); cur.put(k, entry.get(k)); }
                    cur.put("at", System.currentTimeMillis());
                    dy.put(date, cur);
                    data.put("_t", System.currentTimeMillis());
                    call(url, auth(p, "save").put("data", data));
                }
                sent.add(date);
            } catch (IOException | JSONException e) {
                err = e.getMessage() == null ? "보내지 못했어요" : e.getMessage();
            }
        }
        for (String d : sent) pend.remove(d);
        p.edit().putString("diaryPend", pend.toString()).apply();
        return err;
    }

    /** 사이트의 공개 파일(위젯용 기본 시간표)을 받아요. */
    static String get(String url) throws IOException {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(20000);
        con.setUseCaches(false);
        int code = con.getResponseCode();
        String text = read(code >= 400 ? con.getErrorStream() : con.getInputStream());
        con.disconnect();
        if (code >= 400) throw new IOException("HTTP " + code);
        return text;
    }

    /** 드라이브에서 새로 받아요. 실패해도 예전에 받은 것은 그대로 둬요. 한 번에 하나씩만 해요. */
    static synchronized void refresh(Context c) {
        SharedPreferences p = prefs(c);
        String url = p.getString("url", null);
        if (!connected(c)) {
            p.edit().putBoolean("busy", false).apply();
            return;
        }
        if (p.getInt("shape", 0) < SHAPE) p.edit().remove("days").putInt("shape", SHAPE).commit();
        flushDiary(c);
        try {
            // 누구인지, 어떤 메뉴를 허락받았는지
            JSONObject me = call(url, auth(p, "me")).optJSONObject("me");
            SharedPreferences.Editor ed = p.edit();
            if (me != null) {
                JSONArray menus = me.optJSONArray("menus");
                ed.putString("role", me.optString("role", "owner"))
                        .putString("name", me.optString("name", ""))
                        .putString("menus", menus == null ? "[]" : menus.toString());
            }
            ed.commit();

            // 기본 시간표·교시 시간 (사이트 주인 반). 친구도 교시 시간이 같은 학교면 쓸 수 있게 받아 둬요
            try {
                String tt = get(BASE + "widget.json?t=" + System.currentTimeMillis() / 3600000L);
                JSONObject j = new JSONObject(tt);
                if (j.optJSONObject("timetable") != null) p.edit().putString("tt", j.toString()).apply();
            } catch (Exception ignored) {
            }

            JSONObject load = call(url, auth(p, "load"));
            JSONObject data = load.optJSONObject("data");
            if (data == null) data = new JSONObject();
            ed = p.edit();

            // 아침 읽기 (허락받았을 때만)
            if (may(p, "reading")) {
                JSONObject cache = parse(p.getString("days", "{}"));
                JSONObject have = new JSONObject();
                Iterator<String> it = cache.keys();
                while (it.hasNext()) {
                    String d = it.next();
                    JSONObject x = cache.optJSONObject(d);
                    if (x != null) have.put(d, x.optLong("u"));
                }
                JSONObject rd = call(url, auth(p, "readings").put("have", have).put("limit", 4));
                JSONArray days = rd.optJSONArray("days");
                JSONObject next = new JSONObject();
                if (days != null) {
                    for (int i = 0; i < days.length(); i++) {
                        JSONObject d = days.optJSONObject(i);
                        if (d == null) continue;
                        String date = d.optString("date", "");
                        if (date.isEmpty()) continue;
                        if (d.optBoolean("same") && cache.optJSONObject(date) != null) next.put(date, cache.getJSONObject(date));
                        else if (!d.optBoolean("same")) next.put(date, slimDay(d));
                    }
                }
                if (rd.has("streak")) ed.putInt("streak", rd.optInt("streak"));
                else ed.remove("streak");
                JSONArray wb = rd.optJSONArray("wordbook");
                if (wb != null) {
                    JSONObject st = new JSONObject();
                    for (int i = 0; i < wb.length(); i++) {
                        JSONObject w = wb.optJSONObject(i);
                        if (w == null) continue;
                        String k = w.optString("status", "learning");
                        st.put(k, st.optInt(k) + 1);
                    }
                    ed.putString("wb", st.toString());
                } else {
                    ed.remove("wb");
                }
                ed.putString("days", next.toString());
            } else {
                ed.remove("days").remove("streak").remove("wb");
            }

            // 그 계정의 시간표 (캘린더를 허락받았을 때만). 학교를 정했으면 그 학교, 주인은 나이스에서 받은 반 시간표
            if (may(p, "calendar")) {
                try {
                    JSONObject t = call(url, auth(p, "tt"));
                    JSONObject live = t.optJSONObject("tt");
                    if (live != null) ed.putString("ttLive", live.toString());
                    else ed.remove("ttLive");
                    ed.putBoolean("needSchool", t.optBoolean("needSchool"));
                } catch (IOException | JSONException ignored) {
                }
            } else {
                ed.remove("ttLive");
            }

            // 공지 (모두). 드라이브 코드가 예전 것이면 그냥 건너뛰어요
            try {
                JSONObject sh = call(url, auth(p, "shared")).optJSONObject("shared");
                JSONArray ns = sh == null ? null : sh.optJSONArray("notices");
                ed.putString("notices", ns == null ? "[]" : ns.toString());
            } catch (IOException | JSONException ignored) {
            }

            ed.putString("store", slimStore(data).toString())
                    .putLong("at", System.currentTimeMillis())
                    .putInt("koIdx", p.getInt("koIdx", 0) + 1)
                    .remove("err")
                    .putBoolean("busy", false)
                    .apply();
        } catch (Exception e) {
            String msg = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            if (msg.length() > 60) msg = msg.substring(0, 60);
            p.edit().putString("err", msg.startsWith("연결이 끊겼") ? msg : "새로 고치지 못했어요: " + msg).putBoolean("busy", false).apply();
        }
    }

    /** 위젯 열쇠로 새로 연결해요. 예전 KEY 는 지워요(폰에 주인 열쇠를 두지 않게). */
    static void connectSession(Context c, String url, String token) {
        forgetData(prefs(c).edit().putString("url", url).putString("session", token).remove("key")).commit();
    }

    static void connectKey(Context c, String url, String key) {
        forgetData(prefs(c).edit().putString("url", url).putString("key", key).remove("session")).commit();
    }

    /** 다른 계정으로 바꿔 연결할 때, 앞 계정의 자료가 남아 보이지 않게 지워요. */
    private static SharedPreferences.Editor forgetData(SharedPreferences.Editor ed) {
        return ed.remove("menus").remove("role").remove("name").remove("days").remove("store").remove("ttLive")
                .remove("notices").remove("streak").remove("wb").remove("at").remove("needSchool").remove("err");
    }
}
