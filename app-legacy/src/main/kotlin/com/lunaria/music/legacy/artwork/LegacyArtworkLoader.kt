package com.lunaria.music.legacy.artwork

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.util.LruCache
import android.view.ViewOutlineProvider
import android.widget.ImageView
import com.lunaria.music.legacy.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Lightweight RGB_565 album artwork decoder and bounded LRU cache for older Android devices.
 * Decodes directly via ContentResolver streams with an optional embedded-tag fallback for Now Playing.
 */
class LegacyArtworkLoader(
    private val context: Context,
    private val scope: CoroutineScope,
) {
    private val cacheBytes = minOf(
        MAX_CACHE_BYTES,
        (Runtime.getRuntime().maxMemory() / 16L).toInt(),
    ).coerceAtLeast(MIN_CACHE_BYTES)

    private val memoryCache = object : LruCache<String, Bitmap>(cacheBytes) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.allocationByteCount.coerceAtLeast(1)
    }

    fun loadInto(
        imageView: ImageView,
        artworkUri: String?,
        targetPx: Int,
        placeholderPaddingPx: Int,
        fallbackTrackUri: String? = null,
    ) {
        val prevJob = imageView.getTag(R.id.tag_artwork_job) as? Job
        prevJob?.cancel()

        ensureRoundedOutline(imageView)

        val keySource = artworkUri ?: fallbackTrackUri
        if (keySource.isNullOrBlank()) {
            imageView.setTag(R.id.tag_artwork_key, null)
            applyPlaceholder(imageView, placeholderPaddingPx)
            return
        }

        val cacheKey = "$keySource@$targetPx"
        imageView.setTag(R.id.tag_artwork_key, cacheKey)

        val cached = memoryCache.get(cacheKey)
        if (cached != null && !cached.isRecycled) {
            applyBitmap(imageView, cached)
            return
        }

        applyPlaceholder(imageView, placeholderPaddingPx)

        val job = scope.launch {
            val bitmap = withContext(Dispatchers.IO) {
                decodeSampledBitmap(artworkUri, fallbackTrackUri, targetPx)
            }
            if (bitmap != null) {
                memoryCache.put(cacheKey, bitmap)
                if (imageView.getTag(R.id.tag_artwork_key) == cacheKey) {
                    applyBitmap(imageView, bitmap)
                }
            }
        }
        imageView.setTag(R.id.tag_artwork_job, job)
    }

    fun clearMemoryCache() {
        memoryCache.evictAll()
    }

    private fun ensureRoundedOutline(imageView: ImageView) {
        if (imageView.getTag(R.id.tag_outline_configured) == true) return
        imageView.outlineProvider = ViewOutlineProvider.BACKGROUND
        imageView.clipToOutline = true
        imageView.setTag(R.id.tag_outline_configured, true)
    }

    private fun applyPlaceholder(imageView: ImageView, paddingPx: Int) {
        imageView.setPadding(paddingPx, paddingPx, paddingPx, paddingPx)
        imageView.scaleType = ImageView.ScaleType.CENTER_INSIDE
        imageView.imageTintList = ColorStateList.valueOf(context.getColor(R.color.lunaria_text_muted))
        imageView.setImageResource(R.drawable.ic_music_note)
    }

    private fun applyBitmap(imageView: ImageView, bitmap: Bitmap) {
        imageView.setPadding(0, 0, 0, 0)
        imageView.imageTintList = null
        imageView.scaleType = ImageView.ScaleType.CENTER_CROP
        imageView.setImageBitmap(bitmap)
    }

    private fun decodeSampledBitmap(
        artworkUri: String?,
        fallbackTrackUri: String?,
        targetPx: Int,
    ): Bitmap? {
        if (!artworkUri.isNullOrBlank()) {
            decodeFromContentUri(artworkUri, targetPx)?.let { return it }
        }
        if (!fallbackTrackUri.isNullOrBlank()) {
            decodeEmbeddedArtwork(fallbackTrackUri, targetPx)?.let { return it }
        }
        return null
    }

    private fun decodeFromContentUri(rawUri: String, targetPx: Int): Bitmap? = runCatching {
        val uri = Uri.parse(rawUri)
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, bounds)
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@runCatching null

        val opts = BitmapFactory.Options().apply {
            inSampleSize = computeInSampleSize(bounds.outWidth, bounds.outHeight, targetPx)
            inPreferredConfig = Bitmap.Config.RGB_565
        }
        resolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, opts)
        }
    }.getOrNull()

    private fun decodeEmbeddedArtwork(rawTrackUri: String, targetPx: Int): Bitmap? {
        val retriever = MediaMetadataRetriever()
        return try {
            retriever.setDataSource(context, Uri.parse(rawTrackUri))
            val picture = retriever.embeddedPicture ?: return null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(picture, 0, picture.size, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
            val opts = BitmapFactory.Options().apply {
                inSampleSize = computeInSampleSize(bounds.outWidth, bounds.outHeight, targetPx)
                inPreferredConfig = Bitmap.Config.RGB_565
            }
            BitmapFactory.decodeByteArray(picture, 0, picture.size, opts)
        } catch (_: Throwable) {
            null
        } finally {
            runCatching { retriever.release() }
        }
    }

    private fun computeInSampleSize(srcWidth: Int, srcHeight: Int, targetPx: Int): Int {
        var sample = 1
        val safeTarget = targetPx.coerceAtLeast(32)
        while ((srcWidth / (sample * 2)) >= safeTarget && (srcHeight / (sample * 2)) >= safeTarget) {
            sample *= 2
        }
        return sample
    }

    private companion object {
        const val MIN_CACHE_BYTES = 1024 * 1024
        const val MAX_CACHE_BYTES = 4 * 1024 * 1024
    }
}
