package com.lunaria.music.legacy.ui

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.Track
import com.lunaria.music.legacy.R
import com.lunaria.music.legacy.artwork.LegacyArtworkLoader
import com.lunaria.music.legacy.data.LegacyLibraryFilter
import com.lunaria.music.legacy.databinding.ItemLegacyFolderBinding
import com.lunaria.music.legacy.databinding.ItemLegacyTrackBinding

class LegacyTrackAdapter(
    private val artworkLoader: LegacyArtworkLoader,
    private val rowThumbPx: Int,
    private val placeholderPaddingPx: Int,
    private val onTrackClick: (Int) -> Unit,
) : ListAdapter<Track, LegacyTrackAdapter.ViewHolder>(TrackDiffCallback) {

    private var activeTrackId: Long? = null

    fun setActiveTrackId(trackId: Long?) {
        if (activeTrackId == trackId) return
        val previousId = activeTrackId
        activeTrackId = trackId
        currentList.forEachIndexed { index, track ->
            if (track.id == previousId || track.id == trackId) {
                notifyItemChanged(index)
            }
        }
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val binding = ItemLegacyTrackBinding.inflate(
            LayoutInflater.from(parent.context),
            parent,
            false,
        )
        return ViewHolder(binding)
    }

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        holder.bind(getItem(position), position)
    }

    inner class ViewHolder(
        private val binding: ItemLegacyTrackBinding,
    ) : RecyclerView.ViewHolder(binding.root) {

        fun bind(track: Track, position: Int) {
            val ctx = binding.root.context
            val isActive = track.id == activeTrackId
            val titleColor = ContextCompat.getColor(
                ctx,
                if (isActive) R.color.lunaria_accent else R.color.lunaria_text_primary,
            )

            binding.tvTitle.text = track.title
            binding.tvTitle.setTextColor(titleColor)
            binding.tvSubtitle.text = "${track.artist} • ${track.album}"
            binding.tvCodecBadge.text = LegacyLibraryFilter.formatCompactCodecBadge(track.audioSpec)
            binding.tvDuration.text = LegacyLibraryFilter.formatDurationMs(track.durationMs)

            artworkLoader.loadInto(
                imageView = binding.ivArtwork,
                artworkUri = track.artworkUri,
                targetPx = rowThumbPx,
                placeholderPaddingPx = placeholderPaddingPx,
            )

            binding.root.setOnClickListener {
                val adapterPos = bindingAdapterPosition
                if (adapterPos != RecyclerView.NO_POSITION) {
                    onTrackClick(adapterPos)
                } else {
                    onTrackClick(position)
                }
            }
        }
    }

    private object TrackDiffCallback : DiffUtil.ItemCallback<Track>() {
        override fun areItemsTheSame(oldItem: Track, newItem: Track): Boolean = oldItem.id == newItem.id
        override fun areContentsTheSame(oldItem: Track, newItem: Track): Boolean = oldItem == newItem
    }
}

class LegacyFolderAdapter(
    private val onFolderClick: (FolderSummary) -> Unit,
) : ListAdapter<FolderSummary, LegacyFolderAdapter.ViewHolder>(FolderDiffCallback) {

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val binding = ItemLegacyFolderBinding.inflate(
            LayoutInflater.from(parent.context),
            parent,
            false,
        )
        return ViewHolder(binding)
    }

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        holder.bind(getItem(position))
    }

    inner class ViewHolder(
        private val binding: ItemLegacyFolderBinding,
    ) : RecyclerView.ViewHolder(binding.root) {

        fun bind(folder: FolderSummary) {
            binding.tvFolderName.text = folder.displayName
            binding.tvFolderPath.text = folder.path
            binding.tvFolderCount.text = if (folder.trackCount == 1) "1 track" else "${folder.trackCount} tracks"
            binding.tvFolderDuration.text = LegacyLibraryFilter.formatDurationMs(folder.totalDurationMs)
            binding.root.setOnClickListener { onFolderClick(folder) }
        }
    }

    private object FolderDiffCallback : DiffUtil.ItemCallback<FolderSummary>() {
        override fun areItemsTheSame(oldItem: FolderSummary, newItem: FolderSummary): Boolean =
            oldItem.path == newItem.path

        override fun areContentsTheSame(oldItem: FolderSummary, newItem: FolderSummary): Boolean =
            oldItem == newItem
    }
}
