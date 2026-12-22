package com.bulkcompress

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewmodel.compose.viewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            AppTheme {
                Surface { Root() }
            }
        }
    }
}

/** Nothing past the access screen is reachable, or even composed, without full photo access. */
@Composable
private fun Root() {
    val context = LocalContext.current
    var granted by remember { mutableStateOf(PhotoAccess.isGranted(context)) }
    var partial by remember { mutableStateOf(PhotoAccess.isPartial(context)) }
    fun recheck() {
        granted = PhotoAccess.isGranted(context)
        partial = PhotoAccess.isPartial(context)
    }

    // Covers coming back from system Settings.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { recheck() }

    if (granted) {
        val viewModel: MainViewModel = viewModel()
        LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { viewModel.refresh() }
        MainScreen(viewModel)
        return
    }

    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { recheck() }
    val request = { launcher.launch(PhotoAccess.toRequest().toTypedArray()) }
    var askedOnOpen by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (!askedOnOpen) {
            askedOnOpen = true
            request()
        }
    }
    AccessScreen(
        partial = partial,
        onTryAgain = request,
        onOpenSettings = {
            context.startActivity(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
            )
        },
    )
}

@Composable
private fun AppTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val context = LocalContext.current
    val colors = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ->
            if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        dark -> darkColorScheme(primary = Color(0xFF80D4D6))
        else -> lightColorScheme(primary = Color(0xFF00696B))
    }
    MaterialTheme(colorScheme = colors, content = content)
}
