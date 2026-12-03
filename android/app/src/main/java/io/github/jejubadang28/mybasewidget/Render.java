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
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** 위젯의 틀(위쪽 줄, 목록, 아래 줄)을 그려요. 목록 칸은 WidgetService·Rows 가 채워요. */
final class Render {
    private Render() {}

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        for (int id : ids) m.updateAppWidget(id, build(c, id));
        m.notifyAppWidgetViewDataChanged(ids, R.id.list);
    }

    static RemoteViews build(Context c, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        SharedPreferences p = Data.prefs(c);
        boolean on = Data.connected(c);

        v.setTextViewText(R.id.date, new SimpleDateFormat("M월 d일 (E)", Locale.KOREAN).format(new Date()));

        // 목록
        Intent svc = new Intent(c, WidgetService.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.list, svc);
        v.setEmptyView(R.id.list, R.id.empty);
        Intent tpl = new Intent(c, ClickActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, 20, tpl,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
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
