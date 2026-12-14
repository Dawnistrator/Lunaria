package com.lunaria.music.eclipse.di

import com.lunaria.core.audioengine.PlaybackWidgetNotifier
import com.lunaria.core.model.Track
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Inject
import javax.inject.Singleton

/** No-op widget notifier so `:app-modern` stays independent of Glance and Material 3. */
@Singleton
class NoOpEclipseWidgetNotifier @Inject constructor() : PlaybackWidgetNotifier {
    override fun onPlaybackStateChanged(track: Track?, isPlaying: Boolean) = Unit
}

@Module
@InstallIn(SingletonComponent::class)
abstract class EclipseAppModule {
    @Binds
    @Singleton
    abstract fun bindPlaybackWidgetNotifier(impl: NoOpEclipseWidgetNotifier): PlaybackWidgetNotifier
}
