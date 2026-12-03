package io.github.jejubadang28.mybasewidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;

/** 이 폰에 저장해 둔 자료로 위젯 화면을 그려요. 사이트 홈의 공부 메모와 같은 규칙이에요. */
final class Render {
    private Render() {}

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        m.updateAppWidget(ids, build(c));
    }

    private static List<String> datesDesc(JSONObject days) {
        List<String> out = new ArrayList<>();
        Iterator<String> it = days.keys();
        while (it.hasNext()) out.add(it.next());
        Collections.sort(out, Collections.reverseOrder());
        return out;
    }

    private static String stripPage(Object page) {
        String s = String.valueOf(page);
        return s.endsWith("쪽") ? s.substring(0, s.length() - 1) : s;
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        SharedPreferences p = Data.prefs(c);
        String today = Data.today();
        JSONObject days = Data.parse(p.getString("days", "{}"));
        JSONObject store = Data.parse(p.getString("store", "{}"));
        List<String> dates = datesDesc(days);

        v.setTextViewText(R.id.date, new SimpleDateFormat("M월 d일 (E)", Locale.KOREAN).format(new Date()));

        // 📒 오늘의 문제
        String bookDate = null;
        JSONObject book = null;
        for (String d : dates) {
            JSONObject b = days.optJSONObject(d) == null ? null : days.optJSONObject(d).optJSONObject("book");
            JSONArray items = b == null ? null : b.optJSONArray("items");
            if (items != null && items.length() > 0 && Data.ageDays(today, d) <= 3) {
                book = b;
                bookDate = d;
                break;
            }
        }
        if (book == null) {
            v.setViewVisibility(R.id.row_book, View.GONE);
        } else {
            JSONArray items = book.optJSONArray("items");
            JSONObject bookMarks = store.optJSONObject("book");
            JSONObject marks = bookMarks == null ? null : bookMarks.optJSONObject(bookDate);
            int n = items.length(), done = 0, right = 0;
            boolean selfOnly = true;
            List<String> pages = new ArrayList<>(), labels = new ArrayList<>();
            for (int i = 0; i < n; i++) {
                JSONObject it = items.optJSONObject(i);
                if (it == null) continue;
                String key = it.optString("key", it.optString("ch") + "-" + it.optString("n"));
                JSONObject mk = marks == null ? null : marks.optJSONObject(key);
                String st = mk == null ? "" : mk.optString("status", "");
                if (!st.isEmpty()) done++;
                if ("correct".equals(st)) right++;
                if (!"self".equals(it.optString("kind")) && it.has("answer")) selfOnly = false;
                if (it.has("page")) {
                    String pg = stripPage(it.opt("page"));
                    if (!pages.contains(pg)) pages.add(pg);
                }
                labels.add(it.optString("label", key));
            }
            boolean review = "review".equals(book.optString("mode"));
            String title;
            if (done < n) {
                title = "📒 " + (review ? "다시 풀 문제 " : "오늘의 문제 ") + done + "/" + n
                        + (pages.isEmpty() ? "" : " · " + String.join("·", pages) + "쪽");
            } else if (selfOnly) {
                title = "📒 오늘 몫을 다 했어요 ✓";
            } else {
                title = "📒 다 풀었어요 ✓ " + n + "개 중 " + right + "개 맞음";
            }
            v.setViewVisibility(R.id.row_book, View.VISIBLE);
            v.setTextViewText(R.id.book_title, title);
            v.setTextViewText(R.id.book_sub, String.join(", ", labels) + (done < n ? (review ? " · 일요일 다시 풀기" : " · 저녁에 풀어요") : ""));
        }

        // 오늘의 단어 (사이트에서 '봤어요' 한 단어는 빼요)
        String homeDate = dates.isEmpty() ? null : dates.get(0);
        List<String> words = new ArrayList<>();
        if (homeDate != null && Data.ageDays(today, homeDate) <= 1) {
            JSONObject hd = days.optJSONObject(homeDate);
            JSONArray ws = hd == null ? null : hd.optJSONArray("words");
            JSONObject seenAll = store.optJSONObject("wordsSeen");
            JSONObject seen = seenAll == null ? null : seenAll.optJSONObject(homeDate);
            if (ws != null) {
                for (int i = 0; i < ws.length(); i++) {
                    JSONObject w = ws.optJSONObject(i);
                    if (w == null) continue;
                    String word = w.optString("w");
                    if (seen != null && seen.has(word)) continue;
                    words.add(word + " " + w.optString("ko"));
                }
            }
        }
        if (words.isEmpty()) {
            v.setViewVisibility(R.id.row_words, View.GONE);
        } else {
            v.setViewVisibility(R.id.row_words, View.VISIBLE);
            v.setTextViewText(R.id.words_h, "오늘의 단어 " + words.size() + "개");
            v.setTextViewText(R.id.words_text, String.join("  ·  ", words.subList(0, Math.min(4, words.size()))));
        }

        // 오늘의 우리말 (누를 때마다, 새로 고칠 때마다 다음 말)
        JSONArray ko = null;
        for (String d : dates) {
            JSONArray k = days.optJSONObject(d) == null ? null : days.optJSONObject(d).optJSONArray("kowords");
            if (k != null && k.length() > 0 && Data.ageDays(today, d) <= 3) {
                ko = k;
                break;
            }
        }
        if (ko == null) {
            v.setViewVisibility(R.id.row_ko, View.GONE);
        } else {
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
            String mean = x.optString("meaning");
            String en = x.optString("en");
            v.setViewVisibility(R.id.row_ko, View.VISIBLE);
            v.setTextViewText(R.id.ko_word, x.optString("word"));
            v.setTextViewText(R.id.ko_parts, parts.toString());
            v.setTextViewText(R.id.ko_mean, mean + (en.isEmpty() ? "" : " · " + en));
        }

        // 메모
        JSONArray todos = store.optJSONArray("todos");
        if (todos == null || todos.length() == 0) {
            v.setViewVisibility(R.id.memo, View.GONE);
        } else {
            v.setViewVisibility(R.id.memo, View.VISIBLE);
            v.setTextViewText(R.id.memo_h, "메모 " + todos.length() + "개");
            StringBuilder list = new StringBuilder();
            for (int i = 0; i < Math.min(8, todos.length()); i++) {
                if (list.length() > 0) list.append('\n');
                list.append("• ").append(todos.optString(i));
            }
            v.setTextViewText(R.id.memo_text, list.toString());
        }

        // 아래 줄: 상태
        String status;
        if (!Data.connected(c)) status = "MY BASE → 나 → 위젯 연결을 눌러 주세요";
        else if (p.getBoolean("busy", false)) status = "새로 고치는 중…";
        else if (p.getString("err", null) != null) status = p.getString("err", "");
        else if (p.getLong("at", 0) > 0) status = new SimpleDateFormat("HH:mm", Locale.KOREAN).format(new Date(p.getLong("at", 0))) + "에 새로 고침";
        else status = "아직 받아 온 자료가 없어요";
        v.setTextViewText(R.id.status, status);

        // 누르면
        v.setOnClickPendingIntent(R.id.header, open(c, "", 1));
        v.setOnClickPendingIntent(R.id.row_book, open(c, "#book", 2));
        v.setOnClickPendingIntent(R.id.row_words, open(c, homeDate == null ? "#reading" : "#read-" + homeDate, 3));
        v.setOnClickPendingIntent(R.id.row_ko, broadcast(c, WidgetProvider.ACTION_NEXT_KO, 4));
        v.setOnClickPendingIntent(R.id.memo, open(c, "", 5));
        if (Data.connected(c)) {
            v.setOnClickPendingIntent(R.id.refresh, broadcast(c, WidgetProvider.ACTION_REFRESH, 6));
            v.setOnClickPendingIntent(R.id.status, broadcast(c, WidgetProvider.ACTION_REFRESH, 7));
        } else {
            // 아직 연결 전이면 ↻ 와 아래 줄을 누를 때 위젯 앱을 열어 연결 방법을 보여 줘요
            v.setOnClickPendingIntent(R.id.refresh, openApp(c, 8));
            v.setOnClickPendingIntent(R.id.status, openApp(c, 9));
        }
        return v;
    }

    /** 홈 화면에 설치한 MY BASE 앱(WebAPK)이 있으면 그 앱으로 열어요. */
    static Intent siteIntent(Context c, String hash) {
        Uri uri = Uri.parse(Data.SITE + hash);
        Intent i = new Intent(Intent.ACTION_VIEW, uri);
        i.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            List<ResolveInfo> list = c.getPackageManager().queryIntentActivities(i, PackageManager.MATCH_ALL);
            for (ResolveInfo ri : list) {
                String pkg = ri.activityInfo == null ? "" : ri.activityInfo.packageName;
                if (pkg.contains("webapk")) {
                    i.setPackage(pkg);
                    break;
                }
            }
        } catch (RuntimeException ignored) {
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return i;
    }

    private static PendingIntent open(Context c, String hash, int req) {
        return PendingIntent.getActivity(c, req, siteIntent(c, hash),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openApp(Context c, int req) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent broadcast(Context c, String action, int req) {
        Intent i = new Intent(c, WidgetProvider.class).setAction(action);
        return PendingIntent.getBroadcast(c, req, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
