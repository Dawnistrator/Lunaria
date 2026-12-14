package com.lunaria.music.eclipse.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.lunaria.core.model.FolderSummary
import com.lunaria.music.eclipse.theme.Eclipse
import com.lunaria.music.eclipse.ui.components.EclipseText

@Composable
fun EclipseFoldersScreen(
    folders: List<FolderSummary>,
    bottomPadding: Dp,
    onOpenFolder: (FolderSummary) -> Unit,
) {
    val colors = Eclipse.colors

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                EclipseText(
                    text = "Folders",
                    style = Eclipse.type.displayTitle,
                    color = colors.textPrimary,
                )
                EclipseText(
                    text = "${folders.size} directories indexed",
                    style = Eclipse.type.monoReadout,
                    color = colors.textMuted,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = bottomPadding),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(folders, key = { it.path }) { folder ->
                EclipseFolderRow(
                    folder = folder,
                    onClick = { onOpenFolder(folder) },
                )
            }
        }
    }
}
