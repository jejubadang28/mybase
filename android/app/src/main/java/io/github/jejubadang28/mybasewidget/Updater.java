package io.github.jejubadang28.mybasewidget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.os.Build;

import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * 위젯 앱이 스스로 새 버전을 받아 설치해요.
 * - 새 버전 알아보기: 릴리스 widget 의 version.json ({code, name}) — 워크플로가 APK 다음에 올려요.
 * - 안드로이드 12 이상에서 이 앱이 직접 설치한 적이 있으면(설치한 앱이 자기 자신) 누르지 않아도 저절로 깔려요.
 * - 그 밖에는 알림("새 버전 · 눌러서 설치") → 누르면 받아서 설치 화면 → '설치' 한 번.
 */
final class Updater {
    private Updater() {}

    static final String VERSION_URL = "https://github.com/jejubadang28/pawddy/releases/download/widget/version.json";
    static final String ACTION_STATUS = "io.github.jejubadang28.mybasewidget.UPDATE_STATUS";
    static final String CHANNEL = "update";
    static final int NOTI_ID = 71;

    /** 화면(MainActivity)이 앞에 있으면 설치 확인 화면을 바로 띄워요. 아니면 알림으로. */
    static volatile boolean foreground;

    static long current(Context c) {
        try {
            android.content.pm.PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    static String currentName(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** 릴리스의 최신 버전 {code, name}. 못 받으면 null. 받은 값은 prefs 에도 적어 둬요. */
    static JSONObject latest(Context c) {
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(VERSION_URL + "?t=" + System.currentTimeMillis() / 60000L).openConnection();
            h.setInstanceFollowRedirects(true);
            h.setConnectTimeout(15000);
            h.setReadTimeout(15000);
            h.setUseCaches(false);
            if (h.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (InputStream in = h.getInputStream()) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) sb.append(new String(buf, 0, n, "UTF-8"));
            }
            JSONObject j = new JSONObject(sb.toString().trim());
            Data.prefs(c).edit().putLong("updCode", j.optLong("code")).putString("updName", j.optString("name"))
                    .putLong("updCheckAt", System.currentTimeMillis()).apply();
            return j;
        } catch (Exception e) {
            return null;
        }
    }

    static boolean newer(Context c) {
        return Data.prefs(c).getLong("updCode", 0) > current(c);
    }

    /** 이 앱을 마지막으로 설치한 앱이 자기 자신이면(한 번 스스로 업데이트한 뒤) 저절로 깔 수 있어요. */
    static boolean canSilent(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false;
        try {
            String by = c.getPackageManager().getInstallSourceInfo(c.getPackageName()).getInstallingPackageName();
            return c.getPackageName().equals(by);
        } catch (Exception e) {
            return false;
        }
    }

    /** 예약 작업에서: 6시간에 한 번 새 버전을 알아보고, 있으면 저절로 깔거나 알림을 띄워요. */
    static void background(Context c) {
        SharedPreferences p = Data.prefs(c);
        if (System.currentTimeMillis() - p.getLong("updCheckAt", 0) < 6 * 3600000L) {
            if (newer(c) && p.getLong("updNotified", 0) != p.getLong("updCode", 0)) notifyNew(c);
            return;
        }
        if (latest(c) == null || !newer(c)) return;
        if (canSilent(c)) install(c, true);
        else notifyNew(c);
    }

    /** 받아서 설치를 맡겨요. 끝나면 UpdateReceiver 가 결과를 받아요. 다른 스레드에서 불러요. */
    static String install(Context c, boolean silent) {
        PackageInstaller.Session s = null;
        try {
            PackageInstaller pi = c.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            sp.setAppPackageName(c.getPackageName());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                sp.setRequireUserAction(silent ? PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED
                        : PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
            }
            int id = pi.createSession(sp);
            s = pi.openSession(id);
            HttpURLConnection h = (HttpURLConnection) new URL(MainActivity.APK + "?t=" + System.currentTimeMillis()).openConnection();
            h.setInstanceFollowRedirects(true);
            h.setConnectTimeout(20000);
            h.setReadTimeout(60000);
            if (h.getResponseCode() != 200) throw new java.io.IOException("받기 실패 (" + h.getResponseCode() + ")");
            try (InputStream in = h.getInputStream(); OutputStream out = s.openWrite("base.apk", 0, -1)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out);
            }
            Intent cb = new Intent(c, UpdateReceiver.class).setAction(ACTION_STATUS);
            PendingIntent done = PendingIntent.getBroadcast(c, 72, cb, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
            s.commit(done.getIntentSender());
            s.close();
            s = null;
            return null;
        } catch (Exception e) {
            if (s != null) {
                try {
                    s.abandon();
                } catch (Exception ignored) {
                }
            }
            String msg = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            Data.prefs(c).edit().putString("updErr", msg).apply();
            return msg;
        }
    }

    private static void channel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "위젯 앱 업데이트", NotificationManager.IMPORTANCE_DEFAULT));
        }
    }

    static void post(Context c, String title, String text, PendingIntent tap) {
        try {
            channel(c);
            Notification.Builder b = new Notification.Builder(c, CHANNEL)
                    .setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setAutoCancel(true);
            if (tap != null) b.setContentIntent(tap);
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null) nm.notify(NOTI_ID, b.build());
        } catch (RuntimeException ignored) {
            // 알림을 허락하지 않았으면 앱 화면에서만 알려 줘요
        }
    }

    /** "새 버전 · 눌러서 설치" — 누르면 위젯 앱이 열리면서 바로 받아요. */
    static void notifyNew(Context c) {
        SharedPreferences p = Data.prefs(c);
        Intent open = new Intent(c, MainActivity.class).putExtra(MainActivity.EXTRA_UPDATE, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 73, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        post(c, "위젯 앱 새 버전 " + p.getString("updName", ""), "눌러서 설치해요", tap);
        p.edit().putLong("updNotified", p.getLong("updCode", 0)).apply();
    }

    /** 설치 결과와 '업데이트됐어요'를 받아요. */
    public static class UpdateReceiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent intent) {
            String a = intent.getAction();
            if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
                Data.prefs(c).edit().putLong("updatedAt", System.currentTimeMillis()).putBoolean("bannerOff", false)
                        .putBoolean("showNews", true).apply();
                Alarms.schedule(c);
                RefreshJob.schedulePeriodic(c);
                RefreshJob.runSoon(c);
                Render.updateAll(c);
                post(c, "위젯 앱을 " + currentName(c) + "(으)로 업데이트했어요", Changes.LOG[0][1], PendingIntent.getActivity(c, 75,
                        new Intent(c, MainActivity.class).putExtra(MainActivity.EXTRA_TAB, 2).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
                return;
            }
            if (!ACTION_STATUS.equals(a)) return;
            int st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm == null) return;
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (foreground) {
                    try {
                        c.startActivity(confirm);
                        return;
                    } catch (RuntimeException ignored) {
                    }
                }
                PendingIntent tap = PendingIntent.getActivity(c, 74, confirm, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                post(c, "위젯 앱 새 버전 " + Data.prefs(c).getString("updName", ""), "눌러서 설치해요", tap);
            } else if (st != PackageInstaller.STATUS_SUCCESS) {
                String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                Data.prefs(c).edit().putString("updErr", msg == null ? "설치하지 못했어요" : msg).apply();
                if (st != PackageInstaller.STATUS_FAILURE_ABORTED) {
                    post(c, "위젯 앱을 업데이트하지 못했어요", msg == null ? "위젯 앱에서 다시 해 주세요" : msg, null);
                }
            }
        }
    }
}
