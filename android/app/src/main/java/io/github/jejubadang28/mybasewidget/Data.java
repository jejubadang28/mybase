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
 * 사이트와 같은 방식으로 'load'(사이트 저장 자료)와 'readings'(아침 읽기 파일)를 불러요.
 * 주소와 열쇠는 사이트의 '위젯 연결' 버튼이 넘겨주고, 이 앱 안에만 저장돼요.
 */
final class Data {
    static final String PREFS = "mybase";
    static final String SITE = "https://jejubadang28.github.io/mybase/index.html";

    private Data() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean connected(Context c) {
        SharedPreferences p = prefs(c);
        return p.getString("url", null) != null && p.getString("key", null) != null;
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
        if (!j.optBoolean("ok")) throw new IOException(j.optString("error", "드라이브 답이 없어요"));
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
        return o;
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
        return s;
    }

    /** 드라이브에서 새로 받아요. 실패해도 예전에 받은 것은 그대로 둬요. 한 번에 하나씩만 해요. */
    static synchronized void refresh(Context c) {
        SharedPreferences p = prefs(c);
        String url = p.getString("url", null), key = p.getString("key", null);
        if (url == null || key == null) {
            p.edit().putBoolean("busy", false).apply();
            return;
        }
        try {
            JSONObject load = call(url, new JSONObject().put("action", "load").put("key", key));
            JSONObject data = load.optJSONObject("data");
            if (data == null) data = new JSONObject();

            JSONObject cache = parse(p.getString("days", "{}"));
            JSONObject have = new JSONObject();
            Iterator<String> it = cache.keys();
            while (it.hasNext()) {
                String d = it.next();
                JSONObject x = cache.optJSONObject(d);
                if (x != null) have.put(d, x.optLong("u"));
            }
            JSONObject rd = call(url, new JSONObject().put("action", "readings").put("key", key)
                    .put("have", have).put("limit", 4));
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
            p.edit()
                    .putString("days", next.toString())
                    .putString("store", slimStore(data).toString())
                    .putLong("at", System.currentTimeMillis())
                    .putInt("koIdx", p.getInt("koIdx", 0) + 1)
                    .remove("err")
                    .putBoolean("busy", false)
                    .apply();
        } catch (Exception e) {
            String msg = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            if (msg.length() > 40) msg = msg.substring(0, 40);
            p.edit().putString("err", "새로 고치지 못했어요: " + msg).putBoolean("busy", false).apply();
        }
    }
}
