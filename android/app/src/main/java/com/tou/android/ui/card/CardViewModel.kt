package com.tou.android.ui.card

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tou.android.data.repository.CardRepository
import com.tou.android.domain.model.Card
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class CardViewModel @Inject constructor(
    private val cardRepository: CardRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow<CardUiState>(CardUiState.Loading)
    val uiState: StateFlow<CardUiState> = _uiState

    fun loadCards() {
        _uiState.value = CardUiState.Loading
        viewModelScope.launch {
            cardRepository.getMine()
                .fold(
                    onSuccess = { cards ->
                        _uiState.value = CardUiState.Success(cards)
                    },
                    onFailure = { error ->
                        _uiState.value = CardUiState.Error(error.message ?: "加载失败")
                    }
                )
        }
    }

    fun activateCard(id: Long) {
        viewModelScope.launch {
            cardRepository.activate(id)
                .fold(
                    onSuccess = { loadCards() },
                    onFailure = { error ->
                        _uiState.value = CardUiState.Error(error.message ?: "激活失败")
                    }
                )
        }
    }

    fun disableCard(id: Long) {
        viewModelScope.launch {
            cardRepository.disable(id)
                .fold(
                    onSuccess = { loadCards() },
                    onFailure = { error ->
                        _uiState.value = CardUiState.Error(error.message ?: "挂失失败")
                    }
                )
        }
    }
}

sealed class CardUiState {
    data object Loading : CardUiState()
    data class Success(val cards: List<Card>) : CardUiState()
    data class Error(val message: String) : CardUiState()
}
