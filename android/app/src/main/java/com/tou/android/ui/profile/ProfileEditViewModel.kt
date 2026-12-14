package com.tou.android.ui.profile

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tou.android.data.remote.dto.ContactItemDto
import com.tou.android.data.remote.dto.toDto
import com.tou.android.data.repository.MediaRepository
import com.tou.android.data.repository.ProfileRepository
import com.tou.android.data.repository.TemplateRepository
import com.tou.android.domain.model.DynamicMode
import com.tou.android.domain.model.Profile
import com.tou.android.domain.model.Template
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import javax.inject.Inject

@HiltViewModel
class ProfileEditViewModel @Inject constructor(
    private val profileRepository: ProfileRepository,
    private val templateRepository: TemplateRepository,
    private val mediaRepository: MediaRepository,
    @ApplicationContext private val context: Context
) : ViewModel() {

    private val _uiState = MutableStateFlow<ProfileEditUiState>(ProfileEditUiState.Loading)
    val uiState: StateFlow<ProfileEditUiState> = _uiState

    private val _form = MutableStateFlow(ProfileEditForm())
    val form: StateFlow<ProfileEditForm> = _form

    private val _templates = MutableStateFlow<List<Template>>(emptyList())
    val templates: StateFlow<List<Template>> = _templates

    private val _saveSuccess = MutableStateFlow(false)
    val saveSuccess: StateFlow<Boolean> = _saveSuccess

    private var currentProfile: Profile? = null

    fun load() {
        if (_uiState.value !is ProfileEditUiState.Loading) return
        viewModelScope.launch {
            val profileResult = profileRepository.getMine()
            profileResult.fold(
                onSuccess = { profile ->
                    if (profile == null) {
                        _uiState.value = ProfileEditUiState.Error("还没有名片")
                        return@fold
                    }
                    currentProfile = profile
                    _form.value = ProfileEditForm(
                        displayName = profile.displayName,
                        title = profile.title,
                        company = profile.company,
                        bio = profile.bio,
                        avatarUrl = profile.avatar,
                        dynamicMode = profile.dynamicConfig?.mode ?: DynamicMode.CANVAS,
                        videoUrl = profile.dynamicConfig?.videoUrl ?: "",
                        templateId = profile.dynamicConfig?.templateId,
                        showPerson = profile.dynamicConfig?.showPerson ?: true
                    )
                    _uiState.value = ProfileEditUiState.Ready
                },
                onFailure = { error ->
                    _uiState.value = ProfileEditUiState.Error(error.message ?: "加载失败")
                }
            )
            templateRepository.list("dynamic").fold(
                onSuccess = { _templates.value = it },
                onFailure = { }
            )
        }
    }

    fun onDisplayNameChanged(value: String) = _form.update { it.copy(displayName = value, errorMessage = null) }
    fun onTitleChanged(value: String) = _form.update { it.copy(title = value) }
    fun onCompanyChanged(value: String) = _form.update { it.copy(company = value) }
    fun onBioChanged(value: String) = _form.update { it.copy(bio = value) }
    fun onDynamicModeChanged(mode: DynamicMode) = _form.update { it.copy(dynamicMode = mode) }
    fun onVideoUrlChanged(value: String) = _form.update { it.copy(videoUrl = value) }
    fun onTemplateSelected(templateId: String) = _form.update { it.copy(templateId = templateId) }
    fun onShowPersonChanged(show: Boolean) = _form.update { it.copy(showPerson = show) }

    fun onAvatarPicked(uri: Uri) {
        uploadPicked(uri, type = "avatar", defaultMime = "image/jpeg") { url ->
            _form.update { it.copy(avatarUrl = url) }
        }
    }

    fun onVideoPicked(uri: Uri) {
        uploadPicked(uri, type = "video", defaultMime = "video/mp4") { url ->
            _form.update { it.copy(videoUrl = url) }
        }
    }

    private fun uploadPicked(uri: Uri, type: String, defaultMime: String, onSuccess: (String) -> Unit) {
        _form.update { it.copy(isUploadingMedia = true, errorMessage = null) }
        viewModelScope.launch {
            var tempFile: File? = null
            val result = runCatching {
                tempFile = copyUriToTempFile(uri)
                val mime = context.contentResolver.getType(uri) ?: defaultMime
                mediaRepository.upload(type, tempFile!!, mime).getOrThrow()
            }
            tempFile?.delete()
            result.fold(
                onSuccess = { url ->
                    onSuccess(url)
                    _form.update { it.copy(isUploadingMedia = false) }
                },
                onFailure = { error ->
                    _form.update {
                        it.copy(isUploadingMedia = false, errorMessage = error.message ?: "上传失败")
                    }
                }
            )
        }
    }

    private fun copyUriToTempFile(uri: Uri): File {
        val input = context.contentResolver.openInputStream(uri)
            ?: throw IOException("无法读取所选文件")
        val file = File.createTempFile("upload_", ".tmp", context.cacheDir)
        file.outputStream().use { output -> input.use { it.copyTo(output) } }
        return file
    }

    fun save() {
        val form = _form.value
        val profile = currentProfile ?: return

        if (form.displayName.isBlank()) {
            _form.update { it.copy(errorMessage = "姓名不能为空") }
            return
        }

        _form.update { it.copy(isSaving = true, errorMessage = null) }
        viewModelScope.launch {
            val dynamicConfig = buildDynamicConfigJson(form)
            val contacts: List<ContactItemDto> = profile.contacts.map { it.toDto() }
            val visibility = profile.visibility.mapValues { it.value.name.lowercase() }

            profileRepository.update(
                id = profile.profileId,
                displayName = form.displayName.trim(),
                title = form.title.trim(),
                company = form.company.trim(),
                bio = form.bio.trim(),
                avatar = form.avatarUrl.trim(),
                contacts = contacts,
                visibility = visibility,
                dynamicConfig = dynamicConfig
            ).fold(
                onSuccess = {
                    _form.update { it.copy(isSaving = false) }
                    _saveSuccess.value = true
                },
                onFailure = { error ->
                    _form.update {
                        it.copy(isSaving = false, errorMessage = error.message ?: "保存失败")
                    }
                }
            )
        }
    }

    private fun buildDynamicConfigJson(form: ProfileEditForm): JsonObject = buildJsonObject {
        put("mode", form.dynamicMode.name.lowercase())
        if (form.dynamicMode == DynamicMode.VIDEO && form.videoUrl.isNotBlank()) {
            put("video_url", form.videoUrl.trim())
        }
        if (form.dynamicMode == DynamicMode.TEMPLATE) {
            form.templateId?.let { put("template_id", it) }
        }
        put("show_person", form.showPerson)
    }

    fun consumeSaveSuccess() {
        _saveSuccess.value = false
    }
}

data class ProfileEditForm(
    val displayName: String = "",
    val title: String = "",
    val company: String = "",
    val bio: String = "",
    val avatarUrl: String = "",
    val dynamicMode: DynamicMode = DynamicMode.CANVAS,
    val videoUrl: String = "",
    val templateId: String? = null,
    val showPerson: Boolean = true,
    val isUploadingMedia: Boolean = false,
    val isSaving: Boolean = false,
    val errorMessage: String? = null
)

sealed class ProfileEditUiState {
    data object Loading : ProfileEditUiState()
    data object Ready : ProfileEditUiState()
    data class Error(val message: String) : ProfileEditUiState()
}
