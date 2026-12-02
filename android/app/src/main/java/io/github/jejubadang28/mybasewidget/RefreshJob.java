package io.github.jejubadang28.mybasewidget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** 한 시간쯤마다(폰이 정해요) 드라이브에서 새로 받아 위젯을 다시 그려요. */
public class RefreshJob extends JobService {
    private static final int PERIODIC = 1;
    private static final int NOW = 2;

    private static JobScheduler js(Context c) {
        return c.getSystemService(JobScheduler.class);
    }

    static void schedulePeriodic(Context c) {
        JobScheduler s = js(c);
        if (s == null || s.getPendingJob(PERIODIC) != null) return;
        s.schedule(new JobInfo.Builder(PERIODIC, new ComponentName(c, RefreshJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(60L * 60L * 1000L)
                .setPersisted(true)
                .build());
    }

    static void runNow(Context c) {
        JobScheduler s = js(c);
        if (s == null) return;
        s.schedule(new JobInfo.Builder(NOW, new ComponentName(c, RefreshJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .build());
    }

    static void cancelAll(Context c) {
        JobScheduler s = js(c);
        if (s == null) return;
        s.cancel(PERIODIC);
        s.cancel(NOW);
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
