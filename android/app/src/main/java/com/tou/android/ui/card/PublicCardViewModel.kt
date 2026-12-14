package com.tou.android.ui.card

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tou.android.data.repository.PublicCardRepository
import com.tou.android.domain.model.PublicCard
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class PublicCardViewModel @Inject constructor(
    private val publicCardRepository: PublicCardRepository,
    private val savedStateHandle: SavedStateHandle
) : ViewModel() {

    private val _token = MutableStateFlow(savedStateHandle.get<String>(TOKEN_ARG) ?: "")
    val token: StateFlow<String> = _token

    private val _uiState = MutableStateFlow<PublicCardUiState>(PublicCardUiState.Loading)
    val uiState: StateFlow<PublicCardUiState> = _uiState

    fun loadIfNeeded() {
        if (_uiState.value is PublicCardUiState.Loading) {
            load()
        }
    }

    fun load() {
        val tokenValue = savedStateHandle.get<String>(TOKEN_ARG)
        if (tokenValue.isNullOrBlank()) {
            _uiState.value = PublicCardUiState.Error("缺少名片 token")
            return
        }
        _uiState.value = PublicCardUiState.Loading
        viewModelScope.launch {
            publicCardRepository.getPublicCard(tokenValue)
                .fold(
                    onSuccess = { card ->
                        _uiState.value = PublicCardUiState.Success(card)
                    },
                    onFailure = { error ->
                        _uiState.value = PublicCardUiState.Error(error.message ?: "加载失败")
                    }
                )
        }
    }

    companion object {
        const val TOKEN_ARG = "token"
    }
}

sealed class PublicCardUiState {
    data object Loading : PublicCardUiState()
    data class Success(val card: PublicCard) : PublicCardUiState()
    data class Error(val message: String) : PublicCardUiState()
}
