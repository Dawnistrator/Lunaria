package com.lunaria.core.audioengine

import com.lunaria.core.model.DeviceEqProfile

/**
 * Decides which saved device EQ profile to recall when the audio output changes.
 *
 * Contract (shared with Lunaria Eclipse for Windows): a profile is an override recalled when its
 * output connects. An output without a saved profile keeps the EQ that is already running; there is
 * no separate default EQ to fall back to. Saving a profile for that output (the phone speaker is an
 * output too) is how a user gives it its own sound. A route is acted on once per change, so edits
 * made while connected are not overwritten by later capability updates on the same output.
 */
class DeviceEqRouteSwitcher {

    private var lastRouteKey: String? = null

    /** Returns the profile to recall for [outputLabel], or null to keep the running EQ. */
    fun onRouteChanged(outputLabel: String, profiles: Map<String, DeviceEqProfile>): DeviceEqProfile? {
        val routeKey = DeviceEqProfile.normalizeDeviceKey(outputLabel)
        if (!DeviceEqProfile.isAssignableDeviceKey(routeKey) || routeKey == lastRouteKey) return null
        lastRouteKey = routeKey
        return profiles[routeKey]
    }
}
