package com.lunaria.music.eclipse.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.lunaria.core.model.AudioCapabilitiesSnapshot
import com.lunaria.core.model.AudioOutputCategory
import com.lunaria.core.model.BuiltInEqPresets
import com.lunaria.core.model.DeviceEqProfile
import com.lunaria.core.model.EqualizerPreset
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.ReplayGainMode
import com.lunaria.core.model.StandardEqFrequenciesHz
import com.lunaria.music.eclipse.R
import com.lunaria.music.eclipse.theme.Eclipse
import com.lunaria.music.eclipse.ui.components.EclipseBodeCanvas
import com.lunaria.music.eclipse.ui.components.EclipseGlassSurface
import com.lunaria.music.eclipse.ui.components.EclipseIconButton
import com.lunaria.music.eclipse.ui.components.EclipsePillTab
import com.lunaria.music.eclipse.ui.components.EclipseText
import com.lunaria.music.eclipse.ui.components.EclipseToggle
import com.lunaria.music.eclipse.ui.components.EclipseVerticalBandFader
import java.util.Locale

@Composable
fun EclipseEqualizerScreen(
    settings: EqualizerSettings,
    capabilities: AudioCapabilitiesSnapshot,
    deviceProfiles: Map<String, DeviceEqProfile>,
    bottomPadding: Dp,
    onSetEnabled: (Boolean) -> Unit,
    onApplyPreset: (EqualizerPreset) -> Unit,
    onPreviewBandGain: (Int, Float) -> Unit,
    onSetBandGain: (Int, Float) -> Unit,
    onSetPreamp: (Float) -> Unit,
    onSetReplayGainMode: (ReplayGainMode) -> Unit,
    onResetEq: () -> Unit,
    onSaveProfileForActiveDevice: () -> Unit,
    onApplyDeviceProfile: (DeviceEqProfile) -> Unit,
    onRemoveDeviceProfile: (String) -> Unit,
    onOpenBluetoothSettings: () -> Unit,
    onOpenDeveloperOptions: () -> Unit,
) {
    val colors = Eclipse.colors
    val bands = remember(settings.bandGainsDb) { settings.normalizedBandGains() }
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .verticalScroll(scrollState)
            .padding(bottom = bottomPadding),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                EclipseText(
                    text = "32-bit Float DSP",
                    style = Eclipse.type.displayTitle,
                    color = colors.textPrimary,
                )
                EclipseText(
                    text = if (settings.enabled) {
                        "Active • ${settings.activePresetName}"
                    } else {
                        "Bypassed"
                    },
                    style = Eclipse.type.monoReadout,
                    color = if (settings.enabled) colors.accent else colors.textMuted,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
            EclipseToggle(
                checked = settings.enabled,
                onCheckedChange = onSetEnabled,
                contentDescription = "Equalizer",
            )
        }

        // Output & TWS LDAC Card
        val activeKey = remember(capabilities.activeOutputSummary) {
            DeviceEqProfile.normalizeDeviceKey(capabilities.activeOutputSummary)
        }
        val hasSavedProfile = deviceProfiles.containsKey(activeKey)
        val categoryLabel = when (capabilities.outputCategory) {
            AudioOutputCategory.BLUETOOTH_A2DP -> "BLUETOOTH A2DP"
            AudioOutputCategory.USB_DAC -> "USB DAC"
            AudioOutputCategory.WIRED -> "WIRED"
            AudioOutputCategory.SPEAKER -> "SPEAKER"
            AudioOutputCategory.OTHER -> "AUDIO OUT"
        }
        val pipelineLabel = if (capabilities.outputCategory == AudioOutputCategory.BLUETOOTH_A2DP) {
            "32-bit Float → AudioFlinger • LDAC / A2DP managed by Android"
        } else {
            "32-bit Float DSP Pipeline"
        }

        EclipseGlassSurface(
            elevated = true,
            contentPadding = PaddingValues(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        EclipseText(
                            text = capabilities.activeOutputSummary,
                            style = Eclipse.type.cardTitle,
                            color = colors.textPrimary,
                            maxLines = 1,
                        )
                        EclipseText(
                            text = pipelineLabel,
                            style = Eclipse.type.caption,
                            color = colors.textSecondary,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(colors.glassSurface)
                            .border(1.dp, colors.accent.copy(alpha = 0.35f), RoundedCornerShape(8.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                    ) {
                        EclipseText(
                            text = categoryLabel,
                            style = Eclipse.type.monoBadge,
                            color = colors.accent,
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    EclipsePillTab(
                        label = if (hasSavedProfile) "Update Saved EQ" else "Save EQ for Device",
                        selected = hasSavedProfile,
                        onClick = onSaveProfileForActiveDevice,
                        modifier = Modifier.weight(1.3f),
                        role = Role.Button,
                    )
                    EclipsePillTab(
                        label = "Bluetooth",
                        selected = false,
                        onClick = onOpenBluetoothSettings,
                        role = Role.Button,
                    )
                    EclipsePillTab(
                        label = "LDAC / Dev",
                        selected = false,
                        onClick = onOpenDeveloperOptions,
                        role = Role.Button,
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Real-time Bode Frequency Response
        EclipseGlassSurface(
            elevated = true,
            contentPadding = PaddingValues(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    EclipseText(
                        text = "FREQUENCY RESPONSE (20 Hz – 20 kHz)",
                        style = Eclipse.type.monoBadge,
                        color = colors.textMuted,
                    )
                    EclipseText(
                        text = "±12 dB",
                        style = Eclipse.type.monoBadge,
                        color = colors.textMuted,
                    )
                }
                Spacer(modifier = Modifier.height(8.dp))
                EclipseBodeCanvas(settings = settings)
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Preset Pills
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(BuiltInEqPresets, key = { it.name }) { preset ->
                EclipsePillTab(
                    label = preset.name,
                    selected = settings.enabled && settings.activePresetName == preset.name,
                    onClick = { onApplyPreset(preset) },
                )
            }
            item {
                EclipsePillTab(
                    label = "Reset",
                    selected = false,
                    onClick = onResetEq,
                    role = Role.Button,
                )
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        // 10-Band Vertical Faders
        EclipseGlassSurface(
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StandardEqFrequenciesHz.forEachIndexed { index, freqHz ->
                    val label = if (freqHz >= 1_000) "${freqHz / 1_000}k" else "$freqHz"
                    val spokenLabel = if (freqHz >= 1_000) "${freqHz / 1_000} kilohertz" else "$freqHz hertz"
                    EclipseVerticalBandFader(
                        freqLabel = label,
                        accessibilityLabel = spokenLabel,
                        gainDb = bands[index],
                        enabled = settings.enabled,
                        onGainPreview = { gain -> onPreviewBandGain(index, gain) },
                        onGainCommit = { gain -> onSetBandGain(index, gain) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Preamp & ReplayGain Controls
        EclipseGlassSurface(
            contentPadding = PaddingValues(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column {
                        EclipseText(
                            text = "Preamp Gain",
                            style = Eclipse.type.cardTitle,
                            color = colors.textPrimary,
                        )
                        EclipseText(
                            text = String.format(Locale.US, "%+.1f dB", settings.preampDb),
                            style = Eclipse.type.monoReadout,
                            color = colors.accent,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StepButton(label = "-1 dB", spokenLabel = "Lower preamp by 1 decibel") {
                            onSetPreamp(settings.preampDb - 1f)
                        }
                        StepButton(label = "0 dB", spokenLabel = "Set preamp to 0 decibels") { onSetPreamp(0f) }
                        StepButton(label = "+1 dB", spokenLabel = "Raise preamp by 1 decibel") {
                            onSetPreamp(settings.preampDb + 1f)
                        }
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    EclipseText(
                        text = "ReplayGain Normalization",
                        style = Eclipse.type.cardTitle,
                        color = colors.textPrimary,
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        EclipsePillTab(
                            label = "Off",
                            selected = settings.replayGainMode == ReplayGainMode.OFF,
                            onClick = { onSetReplayGainMode(ReplayGainMode.OFF) },
                            modifier = Modifier.weight(1f),
                        )
                        EclipsePillTab(
                            label = "Track",
                            selected = settings.replayGainMode == ReplayGainMode.TRACK,
                            onClick = { onSetReplayGainMode(ReplayGainMode.TRACK) },
                            modifier = Modifier.weight(1f),
                        )
                        EclipsePillTab(
                            label = "Album",
                            selected = settings.replayGainMode == ReplayGainMode.ALBUM,
                            onClick = { onSetReplayGainMode(ReplayGainMode.ALBUM) },
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
        }

        if (deviceProfiles.isNotEmpty()) {
            Spacer(modifier = Modifier.height(14.dp))
            EclipseGlassSurface(
                contentPadding = PaddingValues(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    EclipseText(
                        text = "Saved Device Auto-EQ",
                        style = Eclipse.type.cardTitle,
                        color = colors.textPrimary,
                    )
                    deviceProfiles.values.sortedBy { it.displayName.lowercase(Locale.ROOT) }.forEach { profile ->
                        val isCurrentDevice = profile.deviceKey == activeKey
                        EclipseGlassSurface(
                            shape = RoundedCornerShape(14.dp),
                            elevated = isCurrentDevice,
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                            onClick = { onApplyDeviceProfile(profile) },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    EclipseText(
                                        text = profile.displayName,
                                        style = Eclipse.type.cardTitle,
                                        color = if (isCurrentDevice) colors.accent else colors.textPrimary,
                                        maxLines = 1,
                                    )
                                    val rgText = if (profile.replayGainMode == ReplayGainMode.OFF) {
                                        "RG Off"
                                    } else {
                                        "RG ${profile.replayGainMode.name.lowercase()}"
                                    }
                                    val eqText = if (profile.enabled) profile.presetName else "EQ Bypassed"
                                    EclipseText(
                                        text = "$eqText • $rgText",
                                        style = Eclipse.type.monoReadout,
                                        color = colors.textSecondary,
                                        maxLines = 1,
                                    )
                                }
                                EclipseIconButton(
                                    resId = R.drawable.ic_close,
                                    contentDescription = "Delete saved EQ for ${profile.displayName}",
                                    tint = colors.textMuted,
                                    onClick = { onRemoveDeviceProfile(profile.deviceKey) },
                                    // Explicit 48 dp: inside the clickable card, Compose's automatic
                                    // touch-target expansion would compete with the card itself.
                                    size = 48.dp,
                                    iconSize = 16.dp,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StepButton(
    label: String,
    spokenLabel: String,
    onClick: () -> Unit,
) {
    val colors = Eclipse.colors
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(colors.glassElevated)
            .border(1.dp, colors.glassBorderTop, RoundedCornerShape(10.dp))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                role = Role.Button,
                onClick = onClick,
            )
            .semantics { contentDescription = spokenLabel }
            .padding(horizontal = 10.dp, vertical = 6.dp),
    ) {
        EclipseText(
            text = label,
            style = Eclipse.type.monoBadge.copy(fontWeight = FontWeight.Medium),
            color = colors.textPrimary,
        )
    }
}
