package com.lunaria.music.legacy.di

import com.lunaria.core.audioengine.PlaybackWidgetNotifier
import com.lunaria.core.model.Track
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Inject
import javax.inject.Singleton

/** No-op widget notifier so `:app-legacy` skips Glance dependencies cleanly. */
@Singleton
class NoOpPlaybackWidgetNotifier @Inject constructor() : PlaybackWidgetNotifier {
    override fun onPlaybackStateChanged(track: Track?, isPlaying: Boolean) = Unit
}

@Module
@InstallIn(SingletonComponent::class)
abstract class LegacyAppModule {
    @Binds
    @Singleton
    abstract fun bindPlaybackWidgetNotifier(impl: NoOpPlaybackWidgetNotifier): PlaybackWidgetNotifier
}
