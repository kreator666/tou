package com.tou.android.ui.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tou.android.data.repository.ProfileRepository
import com.tou.android.domain.model.Profile
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class ProfileViewModel @Inject constructor(
    private val profileRepository: ProfileRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow<ProfileUiState>(ProfileUiState.Loading)
    val uiState: StateFlow<ProfileUiState> = _uiState

    private val _createForm = MutableStateFlow(CreateProfileForm())
    val createForm: StateFlow<CreateProfileForm> = _createForm

    fun loadProfile() {
        _uiState.value = ProfileUiState.Loading
        viewModelScope.launch {
            profileRepository.getMine()
                .fold(
                    onSuccess = { profile ->
                        _uiState.value = if (profile == null) {
                            ProfileUiState.Empty
                        } else {
                            ProfileUiState.Success(profile)
                        }
                    },
                    onFailure = { error ->
                        _uiState.value = ProfileUiState.Error(error.message ?: "加载失败")
                    }
                )
        }
    }

    fun onDisplayNameChanged(value: String) {
        _createForm.update { it.copy(displayName = value, errorMessage = null) }
    }

    fun onTitleChanged(value: String) {
        _createForm.update { it.copy(title = value) }
    }

    fun onCompanyChanged(value: String) {
        _createForm.update { it.copy(company = value) }
    }

    fun onBioChanged(value: String) {
        _createForm.update { it.copy(bio = value) }
    }

    fun createProfile() {
        val form = _createForm.value
        if (form.displayName.isBlank()) {
            _createForm.update { it.copy(errorMessage = "姓名不能为空") }
            return
        }
        _createForm.update { it.copy(isSubmitting = true, errorMessage = null) }
        viewModelScope.launch {
            profileRepository.create(
                displayName = form.displayName.trim(),
                title = form.title.trim(),
                company = form.company.trim(),
                bio = form.bio.trim()
            ).fold(
                onSuccess = { profile ->
                    _createForm.value = CreateProfileForm()
                    _uiState.value = ProfileUiState.Success(profile)
                },
                onFailure = { error ->
                    _createForm.update {
                        it.copy(isSubmitting = false, errorMessage = error.message ?: "创建失败")
                    }
                }
            )
        }
    }
}

data class CreateProfileForm(
    val displayName: String = "",
    val title: String = "",
    val company: String = "",
    val bio: String = "",
    val isSubmitting: Boolean = false,
    val errorMessage: String? = null
)

sealed class ProfileUiState {
    data object Loading : ProfileUiState()
    data class Success(val profile: Profile) : ProfileUiState()
    data object Empty : ProfileUiState()
    data class Error(val message: String) : ProfileUiState()
}
