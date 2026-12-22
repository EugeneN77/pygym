package com.bulkcompress

import android.Manifest.permission.READ_EXTERNAL_STORAGE
import android.Manifest.permission.READ_MEDIA_IMAGES
import android.Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
import android.Manifest.permission.WRITE_EXTERNAL_STORAGE
import android.content.Context
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.os.Build

object PhotoAccess {
    /** Everything that must be granted before the app can be used. */
    fun required(sdk: Int = Build.VERSION.SDK_INT): List<String> = when {
        sdk >= Build.VERSION_CODES.TIRAMISU -> listOf(READ_MEDIA_IMAGES)
        sdk >= Build.VERSION_CODES.Q -> listOf(READ_EXTERNAL_STORAGE)
        else -> listOf(READ_EXTERNAL_STORAGE, WRITE_EXTERNAL_STORAGE)
    }

    /** What to ask for. Android 14+ also needs the partial-access permission in the request. */
    fun toRequest(sdk: Int = Build.VERSION.SDK_INT): List<String> =
        if (sdk >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) required(sdk) + READ_MEDIA_VISUAL_USER_SELECTED
        else required(sdk)

    fun isGranted(context: Context): Boolean =
        required().all { context.checkSelfPermission(it) == PERMISSION_GRANTED }

    /** The user picked "selected photos only", which is not enough to continue. */
    fun isPartial(context: Context): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
            !isGranted(context) &&
            context.checkSelfPermission(READ_MEDIA_VISUAL_USER_SELECTED) == PERMISSION_GRANTED
}
