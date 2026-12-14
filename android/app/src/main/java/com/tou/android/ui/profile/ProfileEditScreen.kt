package com.tou.android.ui.profile

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.tou.android.domain.model.DynamicMode
import com.tou.android.domain.model.Template
import com.tou.android.ui.common.ErrorMessage
import com.tou.android.ui.common.LoadingIndicator
import com.tou.android.ui.common.absoluteMediaUrl

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileEditScreen(
    onBack: () -> Unit,
    onSaved: () -> Unit,
    viewModel: ProfileEditViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val form by viewModel.form.collectAsStateWithLifecycle()
    val templates by viewModel.templates.collectAsStateWithLifecycle()
    val saveSuccess by viewModel.saveSuccess.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) { viewModel.load() }
    LaunchedEffect(saveSuccess) {
        if (saveSuccess) {
            viewModel.consumeSaveSuccess()
            onSaved()
        }
    }

    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri?.let(viewModel::onAvatarPicked)
    }
    val videoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri?.let(viewModel::onVideoPicked)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("编辑名片") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "返回")
                    }
                },
                actions = {
                    TextButton(
                        onClick = viewModel::save,
                        enabled = !form.isSaving && !form.isUploadingMedia
                    ) {
                        Text(if (form.isSaving) "保存中…" else "保存")
                    }
                }
            )
        }
    ) { padding ->
        when (val s = state) {
            is ProfileEditUiState.Loading -> LoadingIndicator(Modifier.padding(padding))
            is ProfileEditUiState.Error -> ErrorMessage(
                message = s.message,
                onRetry = { viewModel.load() },
                modifier = Modifier.padding(padding)
            )
            is ProfileEditUiState.Ready -> Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp)
            ) {
                Spacer(modifier = Modifier.height(16.dp))

                // 头像
                Box(
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                    contentAlignment = Alignment.Center
                ) {
                    val avatarModel = absoluteMediaUrl(form.avatarUrl)
                    if (avatarModel != null) {
                        AsyncImage(
                            model = avatarModel,
                            contentDescription = "头像",
                            modifier = Modifier
                                .size(96.dp)
                                .clip(CircleShape)
                                .clickable { imagePicker.launch("image/*") },
                            contentScale = ContentScale.Crop
                        )
                    } else {
                        Box(
                            modifier = Modifier
                                .size(96.dp)
                                .clip(CircleShape)
                                .clickable { imagePicker.launch("image/*") },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Person,
                                contentDescription = "选择头像",
                                modifier = Modifier.size(48.dp),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    if (form.isUploadingMedia) {
                        CircularProgressIndicator()
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "点击更换头像",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.align(Alignment.CenterHorizontally)
                )

                Spacer(modifier = Modifier.height(20.dp))

                OutlinedTextField(
                    value = form.displayName,
                    onValueChange = viewModel::onDisplayNameChanged,
                    label = { Text("姓名 *") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = form.title,
                    onValueChange = viewModel::onTitleChanged,
                    label = { Text("职位") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = form.company,
                    onValueChange = viewModel::onCompanyChanged,
                    label = { Text("公司") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = form.bio,
                    onValueChange = viewModel::onBioChanged,
                    label = { Text("简介") },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3
                )

                Spacer(modifier = Modifier.height(20.dp))
                HorizontalDivider()
                Spacer(modifier = Modifier.height(16.dp))

                Text("动态展示区", style = MaterialTheme.typography.titleMedium)
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    "选择名片动态区域的表现形式",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(12.dp))

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = form.dynamicMode == DynamicMode.CANVAS,
                        onClick = { viewModel.onDynamicModeChanged(DynamicMode.CANVAS) },
                        label = { Text("像素小人") }
                    )
                    FilterChip(
                        selected = form.dynamicMode == DynamicMode.VIDEO,
                        onClick = { viewModel.onDynamicModeChanged(DynamicMode.VIDEO) },
                        label = { Text("视频") }
                    )
                    FilterChip(
                        selected = form.dynamicMode == DynamicMode.TEMPLATE,
                        onClick = { viewModel.onDynamicModeChanged(DynamicMode.TEMPLATE) },
                        label = { Text("模板") }
                    )
                }

                when (form.dynamicMode) {
                    DynamicMode.VIDEO -> {
                        Spacer(modifier = Modifier.height(12.dp))
                        OutlinedTextField(
                            value = form.videoUrl,
                            onValueChange = viewModel::onVideoUrlChanged,
                            label = { Text("视频地址（/uploads/...）") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedButton(onClick = { videoPicker.launch("video/*") }) {
                            Text("从相册选择视频")
                        }
                    }
                    DynamicMode.TEMPLATE -> {
                        Spacer(modifier = Modifier.height(12.dp))
                        if (templates.isEmpty()) {
                            Text(
                                "暂无动态模板",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            TemplatePicker(
                                templates = templates,
                                selectedId = form.templateId,
                                onSelect = viewModel::onTemplateSelected
                            )
                        }
                    }
                    DynamicMode.CANVAS -> {
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            "默认像素小人动画，无需额外配置",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("显示像素小人")
                    Switch(
                        checked = form.showPerson,
                        onCheckedChange = viewModel::onShowPersonChanged
                    )
                }

                form.errorMessage?.let { error ->
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = error,
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
                Spacer(modifier = Modifier.height(32.dp))
            }
        }
    }
}

@Composable
private fun TemplatePicker(
    templates: List<Template>,
    selectedId: String?,
    onSelect: (String) -> Unit
) {
    LazyVerticalGrid(
        columns = GridCells.Fixed(2),
        modifier = Modifier.height(240.dp),
        contentPadding = PaddingValues(0.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        userScrollEnabled = false
    ) {
        items(templates, key = { it.templateId }) { template ->
            val selected = template.themeTag == selectedId
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onSelect(template.themeTag) },
                shape = RoundedCornerShape(10.dp),
                border = CardDefaults.outlinedCardBorder().copy(
                    width = if (selected) 2.dp else 1.dp,
                    brush = androidx.compose.ui.graphics.SolidColor(
                        if (selected) MaterialTheme.colorScheme.primary else Color(0xFFE0E0E0)
                    )
                )
            ) {
                Column {
                    AsyncImage(
                        model = absoluteMediaUrl(template.previewUrl),
                        contentDescription = template.name,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(1f),
                        contentScale = ContentScale.Crop
                    )
                    Text(
                        text = template.name,
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(8.dp)
                    )
                }
            }
        }
    }
}
