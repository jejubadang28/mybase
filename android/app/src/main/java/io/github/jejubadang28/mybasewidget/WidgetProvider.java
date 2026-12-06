package io.github.jejubadang28.mybasewidget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/** 홈 화면 위젯. 그리기는 Render, 받아 오기는 Data·RefreshJob 이 해요. */
public class WidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "io.github.jejubadang28.mybasewidget.REFRESH";
    static final String ACTION_NEXT_KO = "io.github.jejubadang28.mybasewidget.NEXT_KO";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        Render.updateAll(c);
        RefreshJob.schedulePeriodic(c);
        if (Data.connected(c)) RefreshJob.now(this, c);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        Config.forget(c, ids);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle options) {
        Render.updateAll(c);
    }

    @Override
    public void onEnabled(Context c) {
        RefreshJob.schedulePeriodic(c);
    }

    @Override
    public void onDisabled(Context c) {
        RefreshJob.cancelAll(c);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent == null ? null : intent.getAction();
        if (ACTION_REFRESH.equals(a)) {
            if (!Data.connected(c)) {
                Render.updateAll(c);
                return;
            }
            Data.prefs(c).edit().putBoolean("busy", true).remove("err").apply();
            Render.updateAll(c);
            RefreshJob.schedulePeriodic(c);
            RefreshJob.now(this, c);
        } else if (ACTION_NEXT_KO.equals(a)) {
            SharedPreferences p = Data.prefs(c);
            p.edit().putInt("koIdx", p.getInt("koIdx", 0) + 1).apply();
            Render.updateAll(c);
        }
    }
}
