package com.housematez.app;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.util.Log;

/** Runs ActivityAlerts.poll() off the main thread, every ~15 minutes. */
public class ActivityJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                ActivityAlerts.poll(getApplicationContext());
            } catch (Exception e) {
                Log.w("HouseMatez", "activity check failed", e);
            } finally {
                jobFinished(params, false);
            }
        }).start();
        return true;   // work continues on the thread
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
