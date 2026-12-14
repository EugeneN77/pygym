package com.pygym.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.pygym.app.data.ThemeMode

@Composable
fun SettingsScreen(mode: ThemeMode, systemDark: Boolean, onMode: (ThemeMode) -> Unit) {
    val followSystem = mode == ThemeMode.SYSTEM
    val darkOn = when (mode) {
        ThemeMode.SYSTEM -> systemDark
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
    }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Appearance", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary)
        Card(shape = RoundedCornerShape(16.dp)) {
            SettingRow(
                title = "Dark mode",
                subtitle = if (followSystem) "Following your phone's setting" else if (darkOn) "On" else "Off",
                checked = darkOn,
                enabled = true, // flipping it switches from "follow system" to a fixed choice
                onChange = { onMode(if (it) ThemeMode.DARK else ThemeMode.LIGHT) },
                tag = "darkModeSwitch",
            )
            HorizontalDivider(Modifier.padding(horizontal = 16.dp))
            SettingRow(
                title = "Use system setting",
                subtitle = "Match your phone's light or dark theme",
                checked = followSystem,
                enabled = true,
                onChange = { onMode(if (it) ThemeMode.SYSTEM else if (systemDark) ThemeMode.DARK else ThemeMode.LIGHT) },
                tag = "systemThemeSwitch",
            )
        }
    }
}

@Composable
private fun SettingRow(
    title: String, subtitle: String, checked: Boolean, enabled: Boolean,
    onChange: (Boolean) -> Unit, tag: String,
) {
    Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium,
                color = if (enabled) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
            Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Spacer(Modifier.width(12.dp))
        Switch(checked = checked, onCheckedChange = onChange, enabled = enabled, modifier = Modifier.testTag(tag))
    }
}
