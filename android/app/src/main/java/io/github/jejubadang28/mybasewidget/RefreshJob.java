package io.github.jejubadang28.mybasewidget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;

/**
 * 한 시간쯤마다(폰이 정해요) 드라이브에서 새로 받아 위젯을 다시 그려요.
 * 사람이 누른 새로 고침은 예약하지 않고 바로 해요(now). 예약은 폰이 미룰 수 있어서요.
 */
public class RefreshJob extends JobService {
    private static final int PERIODIC = 1;
    private static final int NOW = 2;

    private static JobScheduler js(Context c) {
        return c.getSystemService(JobScheduler.class);
    }

    /** 예약이 막혀도(권한, 배터리 설정) 앱이 멈추지 않게 해요. */
    private static boolean schedule(Context c, JobInfo job) {
        try {
            JobScheduler s = js(c);
            return s != null && s.schedule(job) == JobScheduler.RESULT_SUCCESS;
        } catch (RuntimeException e) {
            return false;
        }
    }

    static void schedulePeriodic(Context c) {
        try {
            JobScheduler s = js(c);
            if (s == null || s.getPendingJob(PERIODIC) != null) return;
        } catch (RuntimeException e) {
            return;
        }
        schedule(c, new JobInfo.Builder(PERIODIC, new ComponentName(c, RefreshJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(60L * 60L * 1000L)
                .setPersisted(true)
                .build());
    }

    /** 폰이 알맞을 때 한 번 새로 고쳐요(위젯을 처음 놓았을 때처럼 급하지 않을 때). */
    static void runSoon(Context c) {
        schedule(c, new JobInfo.Builder(NOW, new ComponentName(c, RefreshJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .build());
    }

    /** 위젯을 눌렀을 때: 지금 바로 받아 와요. 위젯 화면은 받는 동안 '새로 고치는 중…'이에요. */
    static void now(BroadcastReceiver r, Context c) {
        final Context app = c.getApplicationContext();
        final BroadcastReceiver.PendingResult pr = r.goAsync();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Data.refresh(app);
                    Render.updateAll(app);
                    try {
                        Updater.background(app);   // 6시간에 한 번 새 버전 알아보기
                    } catch (RuntimeException ignored) {
                    }
                } finally {
                    if (pr != null) pr.finish();
                }
            }
        }).start();
    }

    static void cancelAll(Context c) {
        try {
            JobScheduler s = js(c);
            if (s == null) return;
            s.cancel(PERIODIC);
            s.cancel(NOW);
        } catch (RuntimeException ignored) {
        }
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        final Context app = getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Data.refresh(app);
                    Render.updateAll(app);
                } finally {
                    jobFinished(params, false);
                }
            }
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
