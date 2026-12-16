package io.github.jejubadang28.mybasewidget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * 예약한 알람이 오면 울릴지 정해요(일어났으면·이미 했으면 건너뛰기) → 울리는 서비스를 켜고 다음 것을 예약해요.
 * 폰을 다시 켰거나 시간·시간대가 바뀌면 다시 예약해요.
 */
public class AlarmReceiver extends BroadcastReceiver {
    static final String ACTION_FIRE = "io.github.jejubadang28.mybasewidget.ALARM_FIRE";

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent == null ? null : intent.getAction();
        if (!ACTION_FIRE.equals(a)) {
            Alarms.schedule(c);
            Render.updateAll(c);
            return;
        }
        int id = intent.getIntExtra("id", 0), min = intent.getIntExtra("min", 0);
        String mode = intent.getStringExtra("mode");
        if (mode == null) mode = "ring";
        Alarms.clearPending(c, id);
        Alarms.Alarm al = Alarms.get(c, id);
        boolean ring = al != null && (al.on || !"ring".equals(mode));
        if (ring && !Alarms.isTest(mode) && Alarms.sleptToday(c, id)) ring = false;   // 오늘은 그냥 잘래요
        if (ring && "ring".equals(mode)) {
            if (al.stopRest && Alarms.upToday(c, id)) ring = false;
            else if ("diary".equals(al.skip) && Plan.diaryWritten(c, diaryDate())) ring = false;
            else if ("study".equals(al.skip) && Plan.readingDone(c, Data.today())) ring = false;
            if (al.days == 0) {   // 한 번만 울리는 알람은 끄기
                al.on = false;
                Alarms.put(c, al);
            }
        }
        if (ring) {
            Intent svc = new Intent(c, AlarmService.class).setAction(AlarmService.ACTION_RING)
                    .putExtra("id", id).putExtra("min", min).putExtra("mode", mode);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) c.startForegroundService(svc);
                else c.startService(svc);
            } catch (RuntimeException e) {
                Updater.post(c, al.title() + " " + Alarms.hm(min), "알람을 울리지 못했어요. 위젯 앱의 알람 탭을 열어 권한을 확인해 주세요", null);
            }
        }
        Alarms.schedule(c);
        Render.updateAll(c);
    }

    /** 폰을 다시 켰거나 시간·시간대가 바뀌면 다시 예약해요 (시스템만 보내는 방송). */
    public static class Boot extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent intent) {
            Alarms.schedule(c);
            Render.updateAll(c);
        }
    }

    /** 밤 12시가 지나 새벽 4시 전이면 어제 일기로 봐요. */
    static String diaryDate() {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        if (cal.get(java.util.Calendar.HOUR_OF_DAY) < 4) cal.add(java.util.Calendar.DAY_OF_MONTH, -1);
        return Alarms.ymd(cal);
    }
}
