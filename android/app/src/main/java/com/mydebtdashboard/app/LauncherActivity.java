/*
 * Copyright 2020 Google Inc. All Rights Reserved.
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 *
 * Modified for DebtFree (2026-12): asks Google Play for the user's age range
 * before opening the web app, for California's Digital Age Assurance Act
 * (AB 1043, operative Jan 1, 2027). See android/README.md.
 */
package com.mydebtdashboard.app;

import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.ApplicableAgeFeaturesRequest;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.ApplicableAgeFeature;

public class LauncherActivity
        extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    private static final String TAG = "DebtFreeAge";

    /** Never hold the app back longer than this waiting for Google Play. */
    private static final long AGE_CHECK_TIMEOUT_MS = 2500;

    /** The only value passed to the web app: "adult", "minor" or null (unknown). */
    private String mAgeGroup;
    private boolean mLaunched;
    private final Handler mHandler = new Handler(Looper.getMainLooper());

    @Override
    protected boolean shouldLaunchImmediately() {
        // We launch ourselves once the age check answers (or times out).
        return false;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Setting an orientation crashes the app due to the transparent background on Android 8.0
        // Oreo and below. We only set the orientation on Oreo and above. This only affects the
        // splash screen and Chrome will still respect the orientation.
        // See https://github.com/GoogleChromeLabs/bubblewrap/issues/496 for details.
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.O) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }

        // The base class finishes early when the app is already open or is being restored.
        if (isFinishing()) return;

        mHandler.postDelayed(this::launchOnce, AGE_CHECK_TIMEOUT_MS);
        try {
            checkAge();
        } catch (RuntimeException e) {
            Log.w(TAG, "Age check could not start", e);
            launchOnce();
        }
    }

    /**
     * Asks Google Play for the age range, but only where a law makes sharing it mandatory
     * (Play reports MANDATORY_SHARING, e.g. California from Jan 1, 2027). Elsewhere nothing
     * is requested, so no one else sees a Play prompt.
     */
    private void checkAge() {
        final AgeSignalsManager manager = AgeSignalsManagerFactory.create(getApplicationContext());
        manager.getApplicableAgeFeatures(ApplicableAgeFeaturesRequest.builder().build())
                .addOnSuccessListener(features -> {
                    if (features.features() == null
                            || !features.features().contains(ApplicableAgeFeature.MANDATORY_SHARING)) {
                        launchOnce();
                        return;
                    }
                    AgeSignalsAccessRequest access = AgeSignalsAccessRequest.builder()
                            .setActivity(this)
                            .build();
                    manager.requestAgeSignalsAccess(access)
                            .addOnSuccessListener(accessResult -> {
                                Integer status = accessResult.ageSignalsStatus();
                                if (status == null || status != AgeSignalsStatus.SHARED) {
                                    launchOnce();
                                    return;
                                }
                                manager.checkAgeSignals(AgeSignalsRequest.builder().build())
                                        .addOnSuccessListener(result -> {
                                            mAgeGroup = groupFor(result.ageLower(), result.ageUpper());
                                            launchOnce();
                                        })
                                        .addOnFailureListener(this::failed);
                            })
                            .addOnFailureListener(this::failed);
                })
                .addOnFailureListener(this::failed);
    }

    /** Only adult / minor leaves this class: the least the app needs (AB 1043 1798.501(b)(4)). */
    static String groupFor(Integer ageLower, Integer ageUpper) {
        if (ageLower == null) return null;
        if (ageUpper == null) return ageLower >= 18 ? "adult" : null;
        return ageUpper < 18 ? "minor" : "adult";
    }

    private void failed(Exception e) {
        Log.w(TAG, "Age check failed", e);
        launchOnce();
    }

    private void launchOnce() {
        if (mLaunched || isFinishing()) return;
        mLaunched = true;
        mHandler.removeCallbacksAndMessages(null);
        launchTwa();
    }

    @Override
    protected void onDestroy() {
        mHandler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri uri = super.getLaunchingUrl();
        if (mAgeGroup == null || uri == null) return uri;
        if (!"mydebtdashboard.com".equalsIgnoreCase(uri.getHost())) return uri;
        return uri.buildUpon().appendQueryParameter("age", mAgeGroup).build();
    }
}
