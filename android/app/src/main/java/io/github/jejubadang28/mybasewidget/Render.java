package io.github.jejubadang28.mybasewidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 위젯을 그려요. '위젯 꾸미기'에서 정한 차례대로 칸을 줄마다 놓아요:
 * 세로 두 열: 칸마다 왼쪽·오른쪽 열을 정하고, 열 안에서는 위에서부터 쌓아요(s0~s7 왼쪽, s8~s15 오른쪽).
 * 빈 칸은 건너뛰고, 한쪽 열이 비면 남은 열이 폭을 다 써요.
 * 안드로이드 12 이상은 칸 안의 줄을 위젯에 바로 넣고(미리보기도 같은 방법), 그 아래는 WidgetService 가 채워요.
 */
final class Render {
    private Render() {}

    static final String EXTRA_SEC = "sec";

    private static final int[] SLOT = {R.id.s0, R.id.s1, R.id.s2, R.id.s3, R.id.s4, R.id.s5, R.id.s6, R.id.s7, R.id.s8, R.id.s9, R.id.s10, R.id.s11, R.id.s12, R.id.s13, R.id.s14, R.id.s15};
    private static final int[] SLOT_T = {R.id.st0, R.id.st1, R.id.st2, R.id.st3, R.id.st4, R.id.st5, R.id.st6, R.id.st7, R.id.st8, R.id.st9, R.id.st10, R.id.st11, R.id.st12, R.id.st13, R.id.st14, R.id.st15};
    private static final int[] SLOT_L = {R.id.sl0, R.id.sl1, R.id.sl2, R.id.sl3, R.id.sl4, R.id.sl5, R.id.sl6, R.id.sl7, R.id.sl8, R.id.sl9, R.id.sl10, R.id.sl11, R.id.sl12, R.id.sl13, R.id.sl14, R.id.sl15};
    private static final int[] COL = {R.id.colL, R.id.colR};
    private static final int PER_COL = 8;
    private static final int[] BG = {R.drawable.bg_r0, R.drawable.bg_r1, R.drawable.bg_r2};
    private static final int[][] PANEL = {
            {R.drawable.panel_fill_r0, R.drawable.panel_fill_r1, R.drawable.panel_fill_r2},
            {R.drawable.panel_line_r0, R.drawable.panel_line_r1, R.drawable.panel_line_r2}};

    static boolean inline() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
    }

    static int[] ids(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        return ids == null ? new int[0] : ids;
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = ids(c);
        if (ids.length == 0) return;
        for (int id : ids) {
            try {
                m.updateAppWidget(id, build(c, id, Config.load(c, id), false));
            } catch (RuntimeException e) {
                // 한 위젯이 실패해도 다른 위젯은 그려요
            }
        }
        if (!inline()) for (int l : SLOT_L) m.notifyAppWidgetViewDataChanged(ids, l);
    }

    /** 위젯 높이(dp). 홈 화면이 알려 준 값, 모르면 4×4 칸쯤. 꾸미기 미리보기도 같은 값을 써요. */
    static int heightDp(Context c, int id) {
        int h = 0;
        if (id > 0) {
            try {
                h = AppWidgetManager.getInstance(c).getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            } catch (RuntimeException ignored) {
            }
        }
        return h >= 100 ? h : Math.round(widthDp(c, id) * 1.1f);
    }

    static int widthDp(Context c, int id) {
        int w = 0;
        if (id > 0) {
            try {
                w = AppWidgetManager.getInstance(c).getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            } catch (RuntimeException ignored) {
            }
        }
        if (w >= 120) return w;
        android.util.DisplayMetrics dm = c.getResources().getDisplayMetrics();
        return Math.round(dm.widthPixels / dm.density - 32f);
    }

    private static boolean night(Context c) {
        return (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** 낮·밤 색. 안드로이드 12 이상은 밤 모드가 바뀌면 저절로 바뀌어요. */
    private static void textColor(RemoteViews v, int id, int day, int night, boolean isNight) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) v.setColorInt(id, "setTextColor", day, night);
        else v.setTextColor(id, isNight ? night : day);
    }

    private static void size(RemoteViews v, int id, float sp) {
        v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, sp);
    }

    /** 칸 안의 한 줄 */
    static RemoteViews item(Context c, Rows.Row r, Config cfg) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.row_item);
        float t = cfg.text();
        size(v, R.id.row_title, Math.max(9f, t - 3f));
        size(v, R.id.row_body, t);
        v.setTextViewText(R.id.row_title, r.title);
        v.setViewVisibility(R.id.row_title, r.title.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.row_body, r.body);
        v.setViewVisibility(R.id.row_body, r.body == null || r.body.length() == 0 ? View.GONE : View.VISIBLE);
        v.setInt(R.id.row, "setBackgroundResource", r.bg);
        Intent fill = new Intent();
        if (r.ko) fill.putExtra(ClickActivity.EXTRA_KO, true);
        else fill.putExtra(ClickActivity.EXTRA_HASH, r.hash == null ? "" : r.hash);
        v.setOnClickFillInIntent(R.id.row, fill);
        return v;
    }

    /**
     * 위젯 하나를 그려요. preview 면 '위젯 꾸미기' 화면의 미리보기예요
     * (비어 있는 칸도 보여 주고, 칸 안의 줄을 바로 넣어요).
     */
    static RemoteViews build(Context c, int id, Config cfg, boolean preview) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        SharedPreferences p = Data.prefs(c);
        boolean on = Data.connected(c), isNight = night(c);
        float t = cfg.text();
        int tDay = cfg.titleColor(false), tNight = cfg.titleColor(true);

        // 바탕: 모서리와 비침
        int alpha = Config.BG_ALPHA[Config.clamp(cfg.bg, Config.BG_ALPHA.length)];
        v.setImageViewResource(R.id.bg, BG[Config.clamp(cfg.round, BG.length)]);
        v.setInt(R.id.bg, "setImageAlpha", alpha);
        v.setViewVisibility(R.id.bg, alpha == 0 ? View.GONE : View.VISIBLE);

        // 위쪽 줄
        v.setViewVisibility(R.id.header, cfg.header ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.date, new SimpleDateFormat("M월 d일 (E)", Locale.KOREAN).format(new Date()));
        size(v, R.id.brand, t + 2f);
        size(v, R.id.dot, t + 2f);
        size(v, R.id.date, Math.max(10f, t - 1f));
        size(v, R.id.refresh, t + 6f);
        textColor(v, R.id.brand, tDay, tNight, isNight);

        // 칸들
        Map<String, Rows.Panel> panels = on || preview ? safePanels(c, preview) : new HashMap<>();
        List<Config.Panel> vis = new ArrayList<>();
        for (Config.Panel cp : cfg.panels) if (cp.on && panels.containsKey(cp.s)) vis.add(cp);
        for (int s : SLOT) v.setViewVisibility(s, View.GONE);
        // 열마다 차례대로 칸에 놓아요
        List<List<Config.Panel>> cols = new ArrayList<>();
        cols.add(new ArrayList<>());
        cols.add(new ArrayList<>());
        for (Config.Panel cp : vis) {
            List<Config.Panel> l = cols.get(Config.clamp(cp.col, 2));
            if (l.size() < PER_COL) l.add(cp);
        }
        int placed = 0;
        for (int k = 0; k < 2; k++) {
            List<Config.Panel> l = cols.get(k);
            v.setViewVisibility(COL[k], l.isEmpty() ? View.GONE : View.VISIBLE);
            for (int n = 0; n < l.size(); n++) {
                Config.Panel a = l.get(n);
                place(c, v, id, k * PER_COL + n, a.s, panels.get(a.s), cfg, isNight, preview);
                placed++;
            }
        }
        int row = placed;
        boolean any = row > 0;
        v.setViewVisibility(R.id.empty, any ? View.GONE : View.VISIBLE);
        size(v, R.id.empty, t + 1f);
        v.setTextViewText(R.id.empty, !on ? "MY BASE → 나 → 위젯 연결을 눌러 주세요"
                : vis.isEmpty() && !cfg.panels.isEmpty() && !panels.isEmpty() ? "보이는 칸이 없어요. 위젯 앱 → 위젯 꾸미기에서 칸을 켜 주세요"
                : "↻ 를 눌러 새로 고쳐 주세요");

        // 아래 줄: 상태 (위쪽 줄을 숨기면 문제가 있을 때만)
        String status;
        boolean problem = true;
        if (!on) status = "아직 연결 안 됨";
        else if (p.getBoolean("busy", false)) status = "새로 고치는 중…";
        else if (p.getString("err", null) != null) status = p.getString("err", "");
        else if (p.getLong("at", 0) > 0) {
            status = new SimpleDateFormat("HH:mm", Locale.KOREAN).format(new Date(p.getLong("at", 0))) + "에 새로 고침"
                    + ("friend".equals(p.getString("role", "")) && !p.getString("name", "").isEmpty() ? " · " + p.getString("name", "") : "");
            problem = false;
        } else status = "아직 받아 온 자료가 없어요";
        if (preview && !on) status = "보기 자료예요 · 연결하면 내 자료가 나와요";
        v.setTextViewText(R.id.status, status);
        boolean statusOn = cfg.header || problem;
        v.setViewVisibility(R.id.status, statusOn ? View.VISIBLE : View.GONE);
        size(v, R.id.status, Math.max(9f, t - 3f));

        // 줄 높이(작게·보통·크게): 안드로이드 12 이상만. 줄마다 1 씩 나눠 가지는 남는 자리를 빼 두고
        // 높이를 정해서, 위젯 크기를 조금 잘못 짐작해도 칸이 넘치지 않고 비율만 조금 달라져요.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && row > 0) {
            float total = heightDp(c, id) - 14f - (cfg.header ? (t + 2f) * 1.5f + 4f : 0f) - (statusOn ? (t - 3f) * 1.5f + 2f : 0f);
            for (int k = 0; k < 2; k++) {
                List<Config.Panel> l = cols.get(k);
                if (l.isEmpty()) continue;
                float avail = Math.max(60f, total - 6f * l.size());   // 칸마다 위아래 여백 3dp
                float sum = 0f, min = Float.MAX_VALUE;
                for (Config.Panel a : l) sum += Config.HEIGHTS[Config.clamp(a.h, Config.HEIGHTS.length)];
                for (Config.Panel a : l) min = Math.min(min, avail * Config.HEIGHTS[Config.clamp(a.h, Config.HEIGHTS.length)] / sum);
                for (int n = 0; n < l.size(); n++) {
                    float w = Config.HEIGHTS[Config.clamp(l.get(n).h, Config.HEIGHTS.length)];
                    v.setViewLayoutHeight(SLOT[k * PER_COL + n], avail * w / sum - min * 0.5f, TypedValue.COMPLEX_UNIT_DIP);
                }
            }
        }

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

    private static void place(Context c, RemoteViews v, int widgetId, int slot, String sec, Rows.Panel pn,
                              Config cfg, boolean isNight, boolean preview) {
        int box = SLOT[slot], title = SLOT_T[slot], list = SLOT_L[slot];
        v.setViewVisibility(box, View.VISIBLE);
        int style = Config.clamp(cfg.panel, Config.PANEL_NAMES.length), r = Config.clamp(cfg.round, 3);
        v.setInt(box, "setBackgroundResource", style < PANEL.length ? PANEL[style][r] : 0);
        v.setTextViewText(title, pn.title);
        size(v, title, Math.max(9f, cfg.text() - 2f));
        textColor(v, title, cfg.titleColor(false), cfg.titleColor(true), isNight);
        if (pn.ko) v.setOnClickPendingIntent(title, koNext(c, 40));
        else v.setOnClickPendingIntent(title, open(c, pn.hash, 30 + slot));
        if (inline() || preview) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                RemoteViews.RemoteCollectionItems.Builder b = new RemoteViews.RemoteCollectionItems.Builder()
                        .setHasStableIds(false).setViewTypeCount(1);
                for (int k = 0; k < pn.rows.size(); k++) b.addItem(k, item(c, pn.rows.get(k), cfg));
                v.setRemoteAdapter(list, b.build());
            }
        } else {
            Intent svc = new Intent(c, WidgetService.class)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                    .putExtra(EXTRA_SEC, sec);
            svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
            v.setRemoteAdapter(list, svc);
        }
        Intent tpl = new Intent(c, ClickActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setPendingIntentTemplate(list, PendingIntent.getActivity(c, 20 + slot, tpl,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
    }

    private static Map<String, Rows.Panel> safePanels(Context c, boolean preview) {
        try {
            return Rows.build(c, preview);
        } catch (RuntimeException e) {
            return new HashMap<>();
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
        if (hash != null && hash.startsWith("app:")) {
            Intent i = new Intent(c, MainActivity.class).putExtra(MainActivity.EXTRA_TAB, "app:log".equals(hash) ? 2 : 1)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        }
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
