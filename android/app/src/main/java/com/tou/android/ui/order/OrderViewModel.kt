package com.tou.android.ui.order

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tou.android.data.repository.OrderRepository
import com.tou.android.domain.model.Order
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class OrderViewModel @Inject constructor(
    private val orderRepository: OrderRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow<OrderUiState>(OrderUiState.Loading)
    val uiState: StateFlow<OrderUiState> = _uiState

    fun loadOrders() {
        _uiState.value = OrderUiState.Loading
        viewModelScope.launch {
            orderRepository.list()
                .fold(
                    onSuccess = { orders ->
                        _uiState.value = OrderUiState.Success(orders)
                    },
                    onFailure = { error ->
                        _uiState.value = OrderUiState.Error(error.message ?: "加载失败")
                    }
                )
        }
    }

    fun mockPay(orderId: Long) {
        viewModelScope.launch {
            orderRepository.mockPay(orderId)
                .fold(
                    onSuccess = { loadOrders() },
                    onFailure = { error ->
                        _uiState.value = OrderUiState.Error(error.message ?: "支付失败")
                    }
                )
        }
    }
}

sealed class OrderUiState {
    data object Loading : OrderUiState()
    data class Success(val orders: List<Order>) : OrderUiState()
    data class Error(val message: String) : OrderUiState()
}
