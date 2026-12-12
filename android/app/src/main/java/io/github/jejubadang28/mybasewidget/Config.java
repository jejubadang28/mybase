package io.github.jejubadang28.mybasewidget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * '위젯 꾸미기'에서 정한 모양이에요. 위젯마다 따로 저장해요(cfg_위젯번호).
 * 새로 놓은 위젯은 마지막으로 저장한 모양(cfg)을 써요.
 */
final class Config {
    /** 칸 이름 (Rows 가 만드는 칸과 같아요) */
    static final String[] SECTIONS = {"notice", "today", "classes", "sched", "plan", "memo", "study", "words", "ko"};
    static final String[] LABELS = {"공지", "오늘 할 때", "수업", "일정", "학습 플랜", "메모", "공부 현황", "오늘의 단어", "오늘의 우리말"};

    static final String[] SIZE_NAMES = {"아주 작게", "작게", "보통", "크게", "아주 크게"};
    private static final float[] SIZES = {11f, 12.5f, 14f, 16f, 18f};
    static final String[] ROUND_NAMES = {"각지게", "살짝 둥글게", "둥글게"};
    static final String[] BG_NAMES = {"꽉 차게", "조금 비치게", "많이 비치게", "투명하게"};
    static final int[] BG_ALPHA = {255, 215, 150, 0};
    static final String[] PANEL_NAMES = {"색 칸", "테두리만", "구분 없이"};
    static final String[] COLOR_NAMES = {"남색", "초록", "보라", "주황", "분홍", "검정"};
    /** 칸 제목 색 {낮, 밤} */
    static final int[][] COLORS = {
            {0xFF143D72, 0xFFA8C7FA}, {0xFF1E6B3A, 0xFF8FD6A8}, {0xFF5B3B8C, 0xFFCDB6F5},
            {0xFFA34A00, 0xFFFFB680}, {0xFFA3285E, 0xFFF6A5C8}, {0xFF1B1F24, 0xFFE8EAED}};
    static final String[] COL_NAMES = {"왼쪽", "오른쪽"};
    static final String[] HEIGHT_NAMES = {"작게", "보통", "크게"};
    static final float[] HEIGHTS = {0.6f, 1f, 1.6f};

    static final class Panel {
        String s;
        boolean on = true;
        int col = 0;   // 0 왼쪽 열, 1 오른쪽 열
        int h = 1;

        Panel(String s, int col, int h) {
            this.s = s;
            this.col = col;
            this.h = h;
        }

        Panel copy() {
            Panel p = new Panel(s, col, h);
            p.on = on;
            return p;
        }
    }

    final List<Panel> panels = new ArrayList<>();
    int size = 2, round = 2, bg = 0, panel = 0, color = 0;
    boolean header = true;
    String name = "";

    /** 빠른 시작: 칸 구성만 바꾸고 글자·모양은 그대로 둬요. {칸, 열(0 왼쪽 · 1 오른쪽), 높이} */
    static final String[] PRESET_NAMES = {"전체", "메모", "수업·일정", "단어", "학습 플랜", "공부 현황", "오늘 할 때"};
    private static final String[][] PRESETS = {
            {},
            {"memo:0:1"},
            {"classes:0:1", "sched:1:1"},
            {"words:0:1", "ko:1:1"},
            {"plan:0:1"},
            {"study:0:1", "plan:1:1"},
            {"today:0:1", "sched:1:1"}};

    void preset(int k) {
        if (k <= 0 || k >= PRESETS.length) {
            panels.clear();
            for (Panel p : defaults().panels) panels.add(p.copy());
            return;
        }
        List<Panel> next = new ArrayList<>();
        for (String spec : PRESETS[k]) {
            String[] x = spec.split(":");
            next.add(new Panel(x[0], Integer.parseInt(x[1]), Integer.parseInt(x[2])));
        }
        for (Panel d : defaults().panels) {
            boolean has = false;
            for (Panel p : next) if (p.s.equals(d.s)) has = true;
            if (!has) {
                Panel off = d.copy();
                off.on = false;
                next.add(off);
            }
        }
        panels.clear();
        panels.addAll(next);
    }

    /** 내 위젯 목록에 보일 이름: 정한 이름, 없으면 켠 칸들 */
    String title() {
        if (name != null && !name.trim().isEmpty()) return name.trim();
        StringBuilder sb = new StringBuilder();
        for (Panel p : panels) {
            if (!p.on) continue;
            if (sb.length() > 0) sb.append("·");
            sb.append(label(p.s));
        }
        return sb.length() == 0 ? "빈 위젯" : sb.toString();
    }

    static String label(String s) {
        for (int i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].equals(s)) return LABELS[i];
        return s;
    }

    /** 처음 모양: 세로 두 열(사용자: "세로로 두 열로"). 왼쪽 공지·수업·일정·학습 플랜, 오른쪽 메모·공부 현황·오늘의 단어·우리말 */
    static Config defaults() {
        Config c = new Config();
        c.panels.add(new Panel("notice", 0, 0));
        c.panels.add(new Panel("today", 0, 1));
        c.panels.add(new Panel("classes", 0, 1));
        c.panels.add(new Panel("sched", 0, 1));
        c.panels.add(new Panel("plan", 0, 1));
        c.panels.add(new Panel("memo", 1, 1));
        c.panels.add(new Panel("study", 1, 1));
        c.panels.add(new Panel("words", 1, 1));
        c.panels.add(new Panel("ko", 1, 0));
        return c;
    }

    static int defaultCol(String s) {
        Panel p = find(defaults(), s);
        return p == null ? 0 : p.col;
    }

    float text() {
        return SIZES[clamp(size, SIZES.length)];
    }

    int titleColor(boolean night) {
        return COLORS[clamp(color, COLORS.length)][night ? 1 : 0];
    }

    static int clamp(int v, int n) {
        return Math.max(0, Math.min(n - 1, v));
    }

    Config copy() {
        Config c = new Config();
        for (Panel p : panels) c.panels.add(p.copy());
        c.size = size;
        c.round = round;
        c.bg = bg;
        c.panel = panel;
        c.color = color;
        c.header = header;
        c.name = name;
        return c;
    }

    JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            JSONArray arr = new JSONArray();
            for (Panel p : panels) {
                arr.put(new JSONObject().put("s", p.s).put("on", p.on).put("col", p.col).put("h", p.h));
            }
            o.put("v", 3).put("panels", arr).put("size", size).put("round", round).put("bg", bg)
                    .put("panel", panel).put("color", color).put("header", header).put("name", name == null ? "" : name);
        } catch (JSONException ignored) {
        }
        return o;
    }

    static Config fromJson(JSONObject o) {
        Config d = defaults();
        if (o == null || o.optJSONArray("panels") == null) return d;
        Config c = new Config();
        JSONArray arr = o.optJSONArray("panels");
        for (int i = 0; i < arr.length(); i++) {
            JSONObject x = arr.optJSONObject(i);
            if (x == null) continue;
            String s = x.optString("s");
            if (find(c, s) != null || find(d, s) == null) continue;   // 모르는 칸·겹친 칸은 빼요
            // v3 부터 열(col). 예전 설정(반 칸·한 줄)은 처음 모양의 열로 옮겨요
            int col = o.optInt("v", 1) >= 3 ? clamp(x.optInt("col", 0), 2) : defaultCol(s);
            Panel p = new Panel(s, col, clamp(x.optInt("h", 1), HEIGHTS.length));
            p.on = x.optBoolean("on", true);
            c.panels.add(p);
        }
        // 새로 생긴 칸은 끝에. '오늘 할 때'는 왼쪽 열 맨 위(공지 다음)에 넣어요
        for (Panel p : d.panels) {
            if (find(c, p.s) != null) continue;
            if ("today".equals(p.s)) {
                int at = 0;
                for (int i = 0; i < c.panels.size(); i++) if ("notice".equals(c.panels.get(i).s)) at = i + 1;
                c.panels.add(at, p.copy());
            } else c.panels.add(p.copy());
        }
        c.size = clamp(o.optInt("size", 2), SIZES.length);
        c.round = clamp(o.optInt("round", 2), ROUND_NAMES.length);
        c.bg = clamp(o.optInt("bg", 0), BG_ALPHA.length);
        c.panel = clamp(o.optInt("panel", 0), PANEL_NAMES.length);
        c.color = clamp(o.optInt("color", 0), COLORS.length);
        c.header = o.optBoolean("header", true);
        c.name = o.optString("name", "");
        return c;
    }

    static Panel find(Config c, String s) {
        for (Panel p : c.panels) if (p.s.equals(s)) return p;
        return null;
    }

    /** 그 위젯의 모양. 따로 정한 것이 없으면 앞으로 놓을 위젯 모양(cfg), 그것도 없으면 처음 모양. */
    static Config load(Context ctx, int widgetId) {
        SharedPreferences p = Data.prefs(ctx);
        String s = widgetId > 0 ? p.getString("cfg_" + widgetId, null) : null;
        if (s == null) s = p.getString("cfg", null);
        return s == null ? defaults() : fromJson(Data.parse(s));
    }

    /** 그 위젯에만 저장해요. 위젯이 하나도 없을 때(widgetId 0)는 앞으로 놓을 위젯의 처음 모양으로 저장해요. */
    void save(Context ctx, int widgetId) {
        String json = toJson().toString();
        Data.prefs(ctx).edit().putString(widgetId > 0 ? "cfg_" + widgetId : "cfg", json).commit();
    }

    static void forget(Context ctx, int[] ids) {
        if (ids == null) return;
        SharedPreferences.Editor ed = Data.prefs(ctx).edit();
        for (int id : ids) ed.remove("cfg_" + id);
        ed.apply();
    }
}
