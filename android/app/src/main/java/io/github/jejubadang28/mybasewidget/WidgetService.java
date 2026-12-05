package io.github.jejubadang28.mybasewidget;

import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import java.util.ArrayList;
import java.util.List;

/** 위젯 칸 하나의 목록(그 칸 안에서 밀어서 봐요)을 채워 줘요. 줄 내용은 Rows 가 만들어요. */
public class WidgetService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(getApplicationContext(), intent.getStringExtra(Render.EXTRA_SEC));
    }

    static final class Factory implements RemoteViewsFactory {
        private final Context c;
        private final String sec;
        private List<Rows.Row> rows = new ArrayList<>();

        Factory(Context c, String sec) {
            this.c = c;
            this.sec = sec == null ? "" : sec;
        }

        @Override
        public void onCreate() {
        }

        @Override
        public void onDataSetChanged() {
            try {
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
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.row_item);
            if (i < 0 || i >= rows.size()) return v;
            Rows.Row r = rows.get(i);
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
