package io.github.jejubadang28.mybasewidget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * 알람을 울리는 동안 켜 두는 서비스: 알림(잠금 화면 위 전체 화면), 소리(점점 크게), 진동.
 * 미션을 푸는 동안은 조용히 하고, 30초 손을 놓으면 다시 크게 울려요(AlarmActivity 가 알려 줘요).
 * '깨어 있어요?' 확인은 60초 안에 누르지 않으면 미션 알람으로 다시 울려요. 1시간이 지나면 저절로 멈춰요.
 */
public class AlarmService extends Service {
    static final String ACTION_RING = "ring", ACTION_QUIET = "quiet", ACTION_LOUD = "loud", ACTION_STOP = "stop", ACTION_NO_VIBRATE = "novib";
    static final String CHANNEL = "alarm_ring";
    static final int NOTE_ID = 77;
    static volatile int ringingId = -1;

    private final Handler h = new Handler(Looper.getMainLooper());
    private MediaPlayer mp;
    private Vibrator vib;
    private PowerManager.WakeLock wl;
    private Alarms.Alarm cur;
    private int min;
    private String mode = "ring";
    private float vol = 1f;
    private boolean vibrateOn;

    static void send(Context c, String action) {
        if (ringingId < 0 && !ACTION_STOP.equals(action)) return;
        try {
            c.startService(new Intent(c, AlarmService.class).setAction(action));
        } catch (RuntimeException ignored) {
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        if (ACTION_RING.equals(a)) {
            start(intent.getIntExtra("id", 0), intent.getIntExtra("min", 0), intent.getStringExtra("mode"));
        } else if (ACTION_QUIET.equals(a)) {
            quiet();
        } else if (ACTION_LOUD.equals(a)) {
            loud();
        } else if (ACTION_NO_VIBRATE.equals(a)) {
            vibrateOn = false;
            if (vib != null) vib.cancel();
        } else {
            stopAll();
        }
        return START_NOT_STICKY;
    }

    private void start(int id, int minute, String m) {
        silence();
        h.removeCallbacksAndMessages(null);
        cur = Alarms.get(this, id);
        if (cur == null) {
            stopAll();
            return;
        }
        min = minute;
        mode = m == null ? "ring" : m;
        ringingId = id;
        Notification n = note();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTE_ID, n);
        } catch (RuntimeException e) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.notify(NOTE_ID, n);
        }
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null) {
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mybase:alarm");
            wl.acquire(61 * 60000L);
        }
        // 화면을 바로 띄워 봐요(막히면 전체 화면 알림이 대신 띄워요)
        try {
            startActivity(screen().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException ignored) {
        }
        if ("check".equals(mode)) {
            vibrateOn = true;
            vibrate(new long[]{0, 400, 1600});
            h.postDelayed(() -> {
                // 60초 안에 '깨어 있어요'를 누르지 않았어요 → 미션 알람으로 다시
                start(cur.id, Math.max(min, cur.missionFrom), "ring");
            }, 60000L);
        } else {
            vibrateOn = cur.vibrate;
            if (cur.sound) sound(cur.ramp);
            if (cur.vibrate) vibrate(cur.sound ? new long[]{0, 800, 600} : new long[]{0, 600, 900});
        }
        h.postDelayed(this::stopAll, 60 * 60000L);
    }

    private Intent screen() {
        Class<?> cls = cur != null && "diary".equals(cur.after) && !"check".equals(mode) ? DiaryActivity.class : AlarmActivity.class;
        return new Intent(this, cls).putExtra("id", cur == null ? 0 : cur.id).putExtra("min", min).putExtra("mode", mode)
                .putExtra("fromAlarm", true);
    }

    private Notification note() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "알람", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("울리는 알람 (소리와 진동은 앱이 직접 내요)");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        PendingIntent full = PendingIntent.getActivity(this, 910, screen().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String title = "check".equals(mode) ? "깨어 있어요?" : cur.title() + "  " + Alarms.hm(min);
        String text = "check".equals(mode) ? "1분 안에 눌러 주세요. 안 누르면 다시 울려요"
                : "diary".equals(cur.after) ? "눌러서 오늘 다이어리를 써요"
                : cur.needsMission(min) ? "눌러서 미션을 풀면 꺼져요 · " + Alarms.missionName(cur.mission) : "눌러서 꺼요";
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setCategory(Notification.CATEGORY_ALARM)
                .setPriority(Notification.PRIORITY_MAX)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setContentIntent(full)
                .setFullScreenIntent(full, true);
        return b.build();
    }

    private void sound(boolean ramp) {
        Uri u = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM);
        if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            mp.setDataSource(this, u);
            mp.setLooping(true);
            mp.prepare();
            vol = ramp ? 0.15f : 1f;
            mp.setVolume(vol, vol);
            mp.start();
            if (ramp) rampUp();
        } catch (Exception e) {
            if (mp != null) mp.release();
            mp = null;
        }
    }

    private void rampUp() {
        h.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (mp == null) return;
                vol = Math.min(1f, vol + 0.03f);
                try {
                    mp.setVolume(vol, vol);
                } catch (IllegalStateException ignored) {
                }
                if (vol < 1f) h.postDelayed(this, 1000);
            }
        }, 1000);
    }

    private void vibrate(long[] pattern) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(VIBRATOR_MANAGER_SERVICE);
            vib = vm == null ? null : vm.getDefaultVibrator();
        } else {
            vib = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        }
        if (vib == null) return;
        AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
        vib.vibrate(VibrationEffect.createWaveform(pattern, 0), aa);
    }

    private void quiet() {
        try {
            if (mp != null && mp.isPlaying()) mp.pause();
        } catch (IllegalStateException ignored) {
        }
        if (vib != null) vib.cancel();
    }

    private void loud() {
        if (cur == null) return;
        try {
            if (mp != null) {
                vol = 1f;
                mp.setVolume(1f, 1f);
                mp.start();
            } else if (cur.sound) {
                sound(false);
            }
        } catch (IllegalStateException ignored) {
        }
        if (vibrateOn) vibrate(new long[]{0, 800, 600});
    }

    private void silence() {
        if (mp != null) {
            try {
                mp.stop();
            } catch (IllegalStateException ignored) {
            }
            mp.release();
            mp = null;
        }
        if (vib != null) vib.cancel();
    }

    private void stopAll() {
        silence();
        h.removeCallbacksAndMessages(null);
        if (wl != null && wl.isHeld()) wl.release();
        wl = null;
        ringingId = -1;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(NOTE_ID);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        silence();
        h.removeCallbacksAndMessages(null);
        if (wl != null && wl.isHeld()) wl.release();
        ringingId = -1;
        super.onDestroy();
    }
}
