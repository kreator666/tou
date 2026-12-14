package com.tou.android.ui.workshop

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tou.android.data.repository.TemplateRepository
import com.tou.android.domain.model.Template
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class WorkshopViewModel @Inject constructor(
    private val templateRepository: TemplateRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow<WorkshopUiState>(WorkshopUiState.Loading)
    val uiState: StateFlow<WorkshopUiState> = _uiState

    private val _selectedCategory = MutableStateFlow<String?>(null)
    val selectedCategory: StateFlow<String?> = _selectedCategory

    fun selectCategory(category: String?) {
        _selectedCategory.value = category
        loadTemplates()
    }

    fun loadTemplates() {
        _uiState.value = WorkshopUiState.Loading
        viewModelScope.launch {
            templateRepository.list(_selectedCategory.value)
                .fold(
                    onSuccess = { templates ->
                        _uiState.value = WorkshopUiState.Success(templates)
                    },
                    onFailure = { error ->
                        _uiState.value = WorkshopUiState.Error(error.message ?: "加载失败")
                    }
                )
        }
    }
}

sealed class WorkshopUiState {
    data object Loading : WorkshopUiState()
    data class Success(val templates: List<Template>) : WorkshopUiState()
    data class Error(val message: String) : WorkshopUiState()
}
