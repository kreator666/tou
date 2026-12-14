package com.tou.android.ui.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tou.android.R
import com.tou.android.data.repository.AuthRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class LoginViewModel @Inject constructor(
    private val authRepository: AuthRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(LoginUiState())
    val uiState: StateFlow<LoginUiState> = _uiState

    fun onPhoneChanged(phone: String) {
        _uiState.update { it.copy(phone = phone, errorRes = null) }
    }

    fun onPasswordChanged(password: String) {
        _uiState.update { it.copy(password = password, errorRes = null) }
    }

    fun onCodeChanged(code: String) {
        _uiState.update { it.copy(code = code, errorRes = null) }
    }

    fun toggleUsePassword() {
        _uiState.update { it.copy(usePassword = !it.usePassword, errorRes = null) }
    }

    fun login() {
        val state = _uiState.value
        if (state.phone.isBlank()) {
            _uiState.update { it.copy(errorRes = R.string.phone_hint) }
            return
        }
        if (state.usePassword && state.password.isBlank()) {
            _uiState.update { it.copy(errorRes = R.string.password_hint) }
            return
        }
        if (!state.usePassword && state.code.isBlank()) {
            _uiState.update { it.copy(errorRes = R.string.sms_code_hint) }
            return
        }

        _uiState.update { it.copy(isLoading = true, errorRes = null) }
        viewModelScope.launch {
            val result = if (state.usePassword) {
                authRepository.loginByPassword(state.phone, state.password)
            } else {
                authRepository.loginBySms(state.phone, state.code)
            }
            result.fold(
                onSuccess = {
                    _uiState.update { it.copy(isLoading = false, loginSuccess = true) }
                },
                onFailure = { error ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            errorMessage = error.message ?: "登录失败"
                        )
                    }
                }
            )
        }
    }

    fun sendSmsCode() {
        val phone = _uiState.value.phone
        if (phone.isBlank()) {
            _uiState.update { it.copy(errorRes = R.string.phone_hint) }
            return
        }
        _uiState.update { it.copy(isLoading = true, errorRes = null) }
        viewModelScope.launch {
            authRepository.sendSmsCode(phone).fold(
                onSuccess = {
                    _uiState.update { it.copy(isLoading = false, codeSent = true) }
                },
                onFailure = { error ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            errorMessage = error.message ?: "发送失败"
                        )
                    }
                }
            )
        }
    }

    fun consumeLoginSuccess() {
        _uiState.update { it.copy(loginSuccess = false) }
    }

    fun consumeCodeSent() {
        _uiState.update { it.copy(codeSent = false) }
    }
}

data class LoginUiState(
    val phone: String = "",
    val password: String = "",
    val code: String = "",
    val usePassword: Boolean = false,
    val isLoading: Boolean = false,
    val loginSuccess: Boolean = false,
    val codeSent: Boolean = false,
    val errorRes: Int? = null,
    val errorMessage: String? = null
)
