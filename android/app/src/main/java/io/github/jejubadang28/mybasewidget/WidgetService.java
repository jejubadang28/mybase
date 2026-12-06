package io.github.jejubadang28.mybasewidget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import java.util.ArrayList;
import java.util.List;

/** 위젯 칸 하나의 목록(그 칸 안에서 밀어서 봐요)을 채워 줘요. 줄 내용은 Rows 가 만들어요. */
public class WidgetService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(getApplicationContext(), intent.getStringExtra(Render.EXTRA_SEC),
                intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0));
    }

    static final class Factory implements RemoteViewsFactory {
        private final Context c;
        private final String sec;
        private final int widgetId;
        private Config cfg;
        private List<Rows.Row> rows = new ArrayList<>();

        Factory(Context c, String sec, int widgetId) {
            this.c = c;
            this.sec = sec == null ? "" : sec;
            this.widgetId = widgetId;
            this.cfg = Config.defaults();
        }

        @Override
        public void onCreate() {
        }

        @Override
        public void onDataSetChanged() {
            try {
                cfg = Config.load(c, widgetId);
                rows = Rows.rows(c, sec);
            } catch (RuntimeException e) {
                rows = new ArrayList<>();
            }
        }

        @Override
        public void onDestroy() {
            rows.clear();
        }

        @Override
        public int getCount() {
            return rows.size();
        }

        @Override
        public RemoteViews getViewAt(int i) {
            if (i < 0 || i >= rows.size()) return new RemoteViews(c.getPackageName(), R.layout.row_item);
            return Render.item(c, rows.get(i), cfg);
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 1;
        }

        @Override
        public long getItemId(int i) {
            return i;
        }

        @Override
        public boolean hasStableIds() {
            return false;
        }
    }
}
