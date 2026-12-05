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

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** 위젯의 틀(위쪽 줄, 칸들, 아래 줄)을 그려요. 칸 안의 줄은 WidgetService·Rows 가 채워요. */
final class Render {
    private Render() {}

    static final String EXTRA_SEC = "sec";

    // Rows.SECTIONS 와 같은 차례예요: 칸 · 칸 제목 · 칸 목록
    private static final int[] BOX = {R.id.p_classes, R.id.p_sched, R.id.p_plan, R.id.p_memo, R.id.p_study, R.id.p_words, R.id.p_ko};
    private static final int[] TITLE = {R.id.t_classes, R.id.t_sched, R.id.t_plan, R.id.t_memo, R.id.t_study, R.id.t_words, R.id.t_ko};
    private static final int[] LIST = {R.id.l_classes, R.id.l_sched, R.id.l_plan, R.id.l_memo, R.id.l_study, R.id.l_words, R.id.l_ko};
    private static final int[] ROW = {R.id.r1, R.id.r2, R.id.r3, R.id.r4};

    /** 칸들의 목록 id (위젯이 새 자료를 다시 읽게 할 때 써요) */
    static int[] listIds(Context c) {
        return LIST;
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        for (int id : ids) m.updateAppWidget(id, build(c, id));
        for (int l : listIds(c)) m.notifyAppWidgetViewDataChanged(ids, l);
    }

    static RemoteViews build(Context c, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        SharedPreferences p = Data.prefs(c);
        boolean on = Data.connected(c);

        v.setTextViewText(R.id.date, new SimpleDateFormat("M월 d일 (E)", Locale.KOREAN).format(new Date()));

        // 칸들: 빈 칸은 숨기고, 같은 줄의 다른 칸이 그 자리까지 넓어져요
        Map<String, Rows.Panel> panels = on ? safePanels(c) : new java.util.HashMap<>();
        for (int i = 0; i < Rows.SECTIONS.length; i++) {
            String sec = Rows.SECTIONS[i];
            Rows.Panel pn = panels.get(sec);
            int box = BOX[i], list = LIST[i], title = TITLE[i];
            if (pn == null) {
                v.setViewVisibility(box, View.GONE);
                continue;
            }
            v.setViewVisibility(box, View.VISIBLE);
            v.setTextViewText(title, pn.title);
            if (pn.ko) {
                v.setOnClickPendingIntent(title, koNext(c, 40));
            } else {
                v.setOnClickPendingIntent(title, open(c, pn.hash, 30 + i));
            }
            Intent svc = new Intent(c, WidgetService.class)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                    .putExtra(EXTRA_SEC, sec);
            svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
            v.setRemoteAdapter(list, svc);
            Intent tpl = new Intent(c, ClickActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setPendingIntentTemplate(list, PendingIntent.getActivity(c, 20 + i, tpl,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
        }
        boolean[] rowOn = {
                panels.containsKey("classes") || panels.containsKey("sched"),
                panels.containsKey("plan") || panels.containsKey("memo"),
                panels.containsKey("study") || panels.containsKey("words"),
                panels.containsKey("ko")};
        boolean any = false;
        for (int i = 0; i < rowOn.length; i++) {
            v.setViewVisibility(ROW[i], rowOn[i] ? View.VISIBLE : View.GONE);
            any |= rowOn[i];
        }
        v.setViewVisibility(R.id.empty, any ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.empty, on ? "↻ 를 눌러 새로 고쳐 주세요" : "MY BASE → 나 → 위젯 연결을 눌러 주세요");

        // 아래 줄: 상태
        String status;
        if (!on) status = "아직 연결 안 됨";
        else if (p.getBoolean("busy", false)) status = "새로 고치는 중…";
        else if (p.getString("err", null) != null) status = p.getString("err", "");
        else if (p.getLong("at", 0) > 0) status = new SimpleDateFormat("HH:mm", Locale.KOREAN).format(new Date(p.getLong("at", 0))) + "에 새로 고침";
        else status = "아직 받아 온 자료가 없어요";
        v.setTextViewText(R.id.status, status);

        // 누르면
        v.setOnClickPendingIntent(R.id.header, open(c, "", 1));
        if (on) {
            v.setOnClickPendingIntent(R.id.refresh, broadcast(c, WidgetProvider.ACTION_REFRESH, 6));
            v.setOnClickPendingIntent(R.id.status, broadcast(c, WidgetProvider.ACTION_REFRESH, 7));
            v.setOnClickPendingIntent(R.id.empty, broadcast(c, WidgetProvider.ACTION_REFRESH, 10));
        } else {
            // 아직 연결 전이면 위젯 앱을 열어 연결 방법을 보여 줘요
            v.setOnClickPendingIntent(R.id.refresh, openApp(c, 8));
            v.setOnClickPendingIntent(R.id.status, openApp(c, 9));
            v.setOnClickPendingIntent(R.id.empty, openApp(c, 11));
        }
        return v;
    }

    private static Map<String, Rows.Panel> safePanels(Context c) {
        try {
            return Rows.build(c);
        } catch (RuntimeException e) {
            return new java.util.HashMap<>();
        }
    }

    /** 우리말 칸 제목을 눌러도 다음 말로 넘어가요. */
    private static PendingIntent koNext(Context c, int req) {
        Intent i = new Intent(c, ClickActivity.class).putExtra(ClickActivity.EXTRA_KO, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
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
