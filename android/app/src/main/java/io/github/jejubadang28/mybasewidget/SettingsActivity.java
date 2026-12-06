package io.github.jejubadang28.mybasewidget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.text.Editable;
import android.text.TextWatcher;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.RemoteViews;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Collections;
import java.util.function.IntConsumer;

/**
 * 위젯 꾸미기: 칸 차례·보이기·너비·높이, 글자 크기, 모서리, 바탕 비침, 칸 모양, 색, 위쪽 줄.
 * 위쪽 미리보기는 바꿀 때마다 바로 다시 그려요(안드로이드 12 이상).
 * 홈 화면에서 위젯을 길게 눌러 '설정'을 누르면 그 위젯만 고쳐요. 위젯 앱 첫 화면에서 열면 모든 위젯에 적용해요.
 */
public class SettingsActivity extends Activity {
    private static final int BRAND = 0xFF143D72, INK = 0xFF1B1F24, MUTED = 0xFF5E6670, LINE = 0xFFD5DAE0;

    private int widgetId;
    private Config cfg;
    private FrameLayout preview;
    private LinearLayout controls;
    private int boxW, boxH;

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        widgetId = getIntent() == null ? 0 : getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0);
        placing = getIntent() != null && AppWidgetManager.ACTION_APPWIDGET_CONFIGURE.equals(getIntent().getAction());
        if (widgetId > 0) {
            // 홈 화면이 위젯을 놓으면서 연 경우에도 그냥 닫으면 위젯이 놓이게 해요
            setResult(RESULT_OK, new android.content.Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId));
        } else {
            int[] ids = Render.ids(this);
            widgetId = ids.length == 1 ? ids[0] : 0;
        }
        cfg = Config.load(this, widgetId);

        DisplayMetrics dm = getResources().getDisplayMetrics();
        boxW = dm.widthPixels;
        boxH = Math.round(dm.heightPixels * 0.40f);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setFitsSystemWindows(true);   // 안드로이드 15: 위·아래 막대에 가리지 않게
        root.setBackgroundColor(Color.WHITE);

        // 미리보기 (바탕화면처럼 보이게 색을 깔아요)
        preview = new FrameLayout(this);
        GradientDrawable wall = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{0xFF8EA3BD, 0xFF52657E});
        preview.setBackground(wall);
        root.addView(preview, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, boxH));

        ScrollView sv = new ScrollView(this);
        controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.VERTICAL);
        controls.setPadding(dp(18), dp(8), dp(18), dp(24));
        sv.addView(controls);
        root.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        // 아래 단추
        LinearLayout bar = new LinearLayout(this);
        bar.setPadding(dp(14), dp(8), dp(14), dp(10));
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0xFFF3F5F7);
        TextView reset = pill("처음 모양으로", false);
        reset.setOnClickListener(v -> {
            cfg = Config.defaults();
            drawControls();
            refresh();
        });
        TextView save = pill("저장하고 위젯에 적용", true);
        save.setOnClickListener(v -> save());
        bar.addView(reset);
        View gap = new View(this);
        bar.addView(gap, new LinearLayout.LayoutParams(0, 1, 1f));
        bar.addView(save);
        root.addView(bar);

        setContentView(root);
        drawControls();
        refresh();
    }

    private void save() {
        cfg.save(this, widgetId);
        saved = true;
        Render.updateAll(getApplicationContext());
        Toast.makeText(this, widgetId > 0 ? "'" + cfg.title() + "' 위젯에 적용했어요" : "저장했어요. 새로 놓는 위젯이 이 모양으로 시작해요", Toast.LENGTH_LONG).show();
        finish();
    }

    private boolean saved;

    @Override
    protected void onDestroy() {
        super.onDestroy();
        // 위젯을 놓으면서 열렸다가 저장 없이 닫혀도, 새 위젯이 빈 채로 남지 않게 한 번 그려요
        if (!saved && placing) Render.updateAll(getApplicationContext());
    }

    private boolean placing;

    // ---------- 미리보기 ----------
    private void refresh() {
        preview.removeAllViews();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            TextView t = text("미리보기는 안드로이드 12 이상에서 보여요.\n저장하면 위젯에 바로 적용돼요.", 15, Color.WHITE);
            t.setGravity(Gravity.CENTER);
            preview.addView(t, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            return;
        }
        int[] size = widgetSize();
        int w = size[0], h = size[1];
        try {
            RemoteViews rv = Render.build(this, widgetId, cfg, true);
            View v = rv.apply(this, preview);
            float pad = dp(12);
            float scale = Math.min(1f, Math.min((boxW - 2 * pad) / w, (boxH - 2 * pad) / h));
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h);
            v.setLayoutParams(lp);
            v.setPivotX(0);
            v.setPivotY(0);
            v.setScaleX(scale);
            v.setScaleY(scale);
            v.setTranslationX((boxW - w * scale) / 2f);
            v.setTranslationY((boxH - h * scale) / 2f);
            preview.addView(v);
        } catch (RuntimeException e) {
            TextView t = text("미리보기를 그리지 못했어요. 저장하면 위젯에는 적용돼요.", 14, Color.WHITE);
            t.setGravity(Gravity.CENTER);
            preview.addView(t, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
    }

    /** 실제 위젯 크기(px). 모르면 4×4 칸쯤으로 봐요. */
    private int[] widgetSize() {
        return new int[]{dp(Render.widthDp(this, widgetId)), dp(Render.heightDp(this, widgetId))};
    }

    // ---------- 고르는 칸들 ----------
    private void drawControls() {
        controls.removeAllViews();
        String target = widgetId > 0
                ? "이 위젯에만 적용해요. 위젯을 여러 개 놓고 저마다 다르게 꾸밀 수 있어요."
                : "아직 홈 화면에 위젯이 없어요. 저장하면 새로 놓는 위젯이 이 모양으로 시작해요.";
        TextView head = text("위젯 꾸미기", 22, INK);
        head.setTypeface(Typeface.DEFAULT_BOLD);
        head.setPadding(0, dp(8), 0, 0);
        controls.addView(head);
        TextView sub = text(target, 13, MUTED);
        sub.setPadding(0, dp(2), 0, dp(4));
        controls.addView(sub);

        section("이름 (내 위젯 목록에서 구분해요)");
        EditText name = new EditText(this);
        name.setSingleLine(true);
        name.setHint(cfg.title());
        name.setText(cfg.name);
        name.setTextSize(15);
        name.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                cfg.name = s.toString().trim();
            }
        });
        controls.addView(name);

        section("빠른 시작 (칸 구성만 바꿔요)");
        controls.addView(seg(Config.PRESET_NAMES, -1, i -> {
            cfg.preset(i);
            controls.post(this::drawControls);
        }));

        section("글자 크기");
        controls.addView(seg(Config.SIZE_NAMES, cfg.size, i -> cfg.size = i));
        section("모서리");
        controls.addView(seg(Config.ROUND_NAMES, cfg.round, i -> cfg.round = i));
        section("바탕");
        controls.addView(seg(Config.BG_NAMES, cfg.bg, i -> cfg.bg = i));
        section("칸 모양");
        controls.addView(seg(Config.PANEL_NAMES, cfg.panel, i -> cfg.panel = i));
        section("제목 색");
        controls.addView(colorSeg());
        section("위쪽 줄 (MY BASE · 날짜 · ↻)");
        controls.addView(seg(new String[]{"보이기", "숨기기"}, cfg.header ? 0 : 1, i -> cfg.header = i == 0));

        section("칸 배치");
        TextView hint = text("위에서부터 차례로 놓여요. 반 칸 두 개가 이어지면 나란히, 한 줄 칸은 혼자 한 줄을 써요. 비어 있는 칸은 위젯에서 저절로 숨어요.", 13, MUTED);
        hint.setPadding(0, 0, 0, dp(6));
        controls.addView(hint);
        for (int i = 0; i < cfg.panels.size(); i++) controls.addView(panelCard(i));
    }

    private void section(String title) {
        TextView t = text(title, 15, INK);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(16), 0, dp(6));
        controls.addView(t);
    }

    private View panelCard(final int idx) {
        final Config.Panel p = cfg.panels.get(idx);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(12), dp(6), dp(8), dp(10));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(12));
        bg.setStroke(dp(1), LINE);
        bg.setColor(p.on ? Color.WHITE : 0xFFF3F5F7);
        card.setBackground(bg);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.bottomMargin = dp(8);
        card.setLayoutParams(clp);

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        CheckBox cb = new CheckBox(this);
        cb.setText((idx + 1) + ". " + Config.label(p.s));
        cb.setTextSize(16);
        cb.setTextColor(INK);
        cb.setChecked(p.on);
        cb.setOnCheckedChangeListener((b, on) -> {
            p.on = on;
            drawControls();
            refresh();
        });
        top.addView(cb, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView up = pill("↑", false), down = pill("↓", false);
        up.setContentDescription(Config.label(p.s) + " 위로");
        down.setContentDescription(Config.label(p.s) + " 아래로");
        up.setEnabled(idx > 0);
        up.setAlpha(idx > 0 ? 1f : 0.3f);
        down.setEnabled(idx < cfg.panels.size() - 1);
        down.setAlpha(idx < cfg.panels.size() - 1 ? 1f : 0.3f);
        up.setOnClickListener(v -> move(idx, -1));
        down.setOnClickListener(v -> move(idx, 1));
        top.addView(up);
        View g = new View(this);
        top.addView(g, new LinearLayout.LayoutParams(dp(6), 1));
        top.addView(down);
        card.addView(top);

        if (p.on) {
            LinearLayout opts = new LinearLayout(this);
            opts.setOrientation(LinearLayout.VERTICAL);
            opts.setPadding(dp(4), dp(4), 0, 0);
            opts.addView(labeled("너비", seg(Config.WIDTH_NAMES, p.full ? 1 : 0, i -> p.full = i == 1)));
            opts.addView(labeled("높이", seg(Config.HEIGHT_NAMES, p.h, i -> p.h = i)));
            card.addView(opts);
        }
        return card;
    }

    private View labeled(String label, View seg) {
        LinearLayout l = new LinearLayout(this);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setPadding(0, dp(4), 0, 0);
        TextView t = text(label, 13, MUTED);
        l.addView(t, new LinearLayout.LayoutParams(dp(40), ViewGroup.LayoutParams.WRAP_CONTENT));
        l.addView(seg, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return l;
    }

    private void move(int idx, int dir) {
        int j = idx + dir;
        if (j < 0 || j >= cfg.panels.size()) return;
        Collections.swap(cfg.panels, idx, j);
        drawControls();
        refresh();
    }

    /** 하나만 고르는 단추 줄. 고르면 미리보기를 다시 그려요. */
    private View seg(String[] names, int sel, IntConsumer on) {
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout row = new LinearLayout(this);
        for (int i = 0; i < names.length; i++) {
            final int k = i;
            TextView b = pill(names[i], i == sel);
            b.setOnClickListener(v -> {
                on.accept(k);
                for (int x = 0; x < row.getChildCount(); x++) style((TextView) row.getChildAt(x), x == k);
                refresh();
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(6);
            row.addView(b, lp);
        }
        hs.addView(row);
        return hs;
    }

    private View colorSeg() {
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout row = new LinearLayout(this);
        for (int i = 0; i < Config.COLOR_NAMES.length; i++) {
            final int k = i;
            TextView b = pill("●  " + Config.COLOR_NAMES[i], i == cfg.color);
            b.setTag(Config.COLORS[i][0]);
            style(b, i == cfg.color);
            b.setOnClickListener(v -> {
                cfg.color = k;
                for (int x = 0; x < row.getChildCount(); x++) style((TextView) row.getChildAt(x), x == k);
                refresh();
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(6);
            row.addView(b, lp);
        }
        hs.addView(row);
        return hs;
    }

    private TextView pill(String s, boolean on) {
        TextView b = text(s, 14, INK);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(40));
        b.setMinWidth(dp(40));
        b.setPadding(dp(14), dp(8), dp(14), dp(8));
        b.setClickable(true);
        b.setFocusable(true);
        style(b, on);
        return b;
    }

    private void style(TextView b, boolean on) {
        int color = b.getTag() instanceof Integer ? (Integer) b.getTag() : BRAND;
        GradientDrawable d = new GradientDrawable();
        d.setCornerRadius(dp(20));
        if (on) {
            d.setColor(color);
            b.setTextColor(Color.WHITE);
        } else {
            d.setColor(Color.WHITE);
            d.setStroke(dp(1), b.getTag() instanceof Integer ? color : LINE);
            b.setTextColor(b.getTag() instanceof Integer ? color : INK);
        }
        b.setBackground(d);
        b.setSelected(on);
    }

    private TextView text(String s, float sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.2f);
        return t;
    }
}
