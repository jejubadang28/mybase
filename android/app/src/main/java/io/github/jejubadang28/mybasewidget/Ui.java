package io.github.jejubadang28.mybasewidget;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** 알람·다이어리·업데이트 내역 화면을 코드로 그릴 때 쓰는 작은 도구들 (사이트와 같은 색). */
final class Ui {
    private Ui() {}

    static final int NAVY = 0xFF143D72;
    static final int INK = 0xFF1B1F24;
    static final int GREY = 0xFF5E6670;
    static final int LIGHT = 0xFFF7F8FA;
    static final int LINE = 0xFFDADCE0;
    static final int SOFT = 0xFFE8EEF7;
    static final int NIGHT = 0xFF0F2A4D;
    static final int SUB = 0xFFB9C7DA;
    static final int YELLOW = 0xFFFFD45C;
    static final int GREEN = 0xFF1E6B34;
    static final int GREEN_BG = 0xFFE6F4EA;
    static final int AMBER_BG = 0xFFFFF4D6;
    static final int AMBER = 0xFF7A5A00;
    static final int RED = 0xFFC5221F;

    static int dp(Context c, float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()));
    }

    static GradientDrawable round(Context c, int color, float r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(c, r));
        return g;
    }

    static GradientDrawable outline(Context c, int fill, int stroke, float width, float r) {
        GradientDrawable g = round(c, fill, r);
        g.setStroke(dp(c, width), stroke);
        return g;
    }

    static TextView text(Context c, CharSequence s, float sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setLineSpacing(0, 1.25f);
        return t;
    }

    static Button button(Context c, String s, int bg, int fg, View.OnClickListener l) {
        Button b = new Button(c);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(fg);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setBackground(round(c, bg, 16));
        b.setMinHeight(dp(c, 52));
        b.setStateListAnimator(null);
        b.setOnClickListener(l);
        return b;
    }

    static Button ghost(Context c, String s, int fg, int stroke, View.OnClickListener l) {
        Button b = new Button(c);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setTextColor(fg);
        b.setBackground(outline(c, 0x00000000, stroke, 1, 16));
        b.setMinHeight(dp(c, 48));
        b.setStateListAnimator(null);
        b.setOnClickListener(l);
        return b;
    }

    /** 고르는 단추(켜면 남색) */
    static TextView chip(Context c, String s, boolean on, View.OnClickListener l) {
        TextView t = text(c, s, 14, on ? 0xFFFFFFFF : INK, on);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(c, 12), dp(c, 8), dp(c, 12), dp(c, 8));
        t.setMinHeight(dp(c, 40));
        t.setBackground(on ? round(c, NAVY, 12) : outline(c, 0xFFFFFFFF, LINE, 1, 12));
        if (l != null) {
            t.setClickable(true);
            t.setFocusable(true);
            t.setOnClickListener(l);
        }
        return t;
    }

    /** 작은 꼬리표(보기만) */
    static TextView tag(Context c, String s, int bg, int fg) {
        TextView t = text(c, s, 12, fg, false);
        t.setPadding(dp(c, 9), dp(c, 4), dp(c, 9), dp(c, 4));
        t.setBackground(round(c, bg, 10));
        return t;
    }

    static LinearLayout col(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    static LinearLayout row(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    /** 흰 카드 */
    static LinearLayout card(Context c, int bg) {
        LinearLayout l = col(c);
        l.setBackground(round(c, bg, 18));
        l.setPadding(dp(c, 16), dp(c, 14), dp(c, 16), dp(c, 14));
        return l;
    }

    static LinearLayout.LayoutParams full(Context c, int topDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, topDp);
        return lp;
    }

    static LinearLayout.LayoutParams weight(Context c, float w, int leftDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, w);
        lp.leftMargin = dp(c, leftDp);
        return lp;
    }

    static LinearLayout.LayoutParams wrap(Context c, int leftDp, int topDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = dp(c, leftDp);
        lp.topMargin = dp(c, topDp);
        return lp;
    }

    static View space(Context c, int dpH) {
        View v = new View(c);
        v.setLayoutParams(new LinearLayout.LayoutParams(1, dp(c, dpH)));
        return v;
    }

    /** 칩을 여러 줄로 감싸 놓는 간단한 줄바꿈 상자 */
    static LinearLayout wrapRows(Context c, View[] items, int perRow) {
        LinearLayout box = col(c);
        LinearLayout line = null;
        for (int i = 0; i < items.length; i++) {
            if (i % perRow == 0) {
                line = row(c);
                box.addView(line, full(c, i == 0 ? 0 : 6));
            }
            line.addView(items[i], weight(c, 1, i % perRow == 0 ? 0 : 6));
        }
        if (line != null) {
            int rest = (perRow - items.length % perRow) % perRow;
            for (int k = 0; k < rest; k++) {
                View v = new View(c);
                line.addView(v, weight(c, 1, 6));
            }
        }
        return box;
    }
}
