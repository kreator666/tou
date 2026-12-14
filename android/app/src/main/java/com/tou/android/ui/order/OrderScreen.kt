package com.tou.android.ui.order

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tou.android.domain.model.Order
import com.tou.android.ui.common.ErrorMessage
import com.tou.android.ui.common.LoadingIndicator

@Composable
fun OrderScreen(
    viewModel: OrderViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        viewModel.loadOrders()
    }

    when (state) {
        is OrderUiState.Loading -> LoadingIndicator()
        is OrderUiState.Error -> ErrorMessage(
            message = (state as OrderUiState.Error).message,
            onRetry = { viewModel.loadOrders() }
        )
        is OrderUiState.Success -> {
            val orders = (state as OrderUiState.Success).orders
            if (orders.isEmpty()) {
                EmptyOrders()
            } else {
                OrderList(
                    orders = orders,
                    onMockPay = { viewModel.mockPay(it.orderId) }
                )
            }
        }
    }
}

@Composable
private fun EmptyOrders() {
    Column(
        modifier = Modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("还没有订单", style = MaterialTheme.typography.bodyLarge)
    }
}

@Composable
private fun OrderList(
    orders: List<Order>,
    onMockPay: (Order) -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        items(orders, key = { it.orderId }) { order ->
            OrderItem(order = order, onMockPay = { onMockPay(order) })
        }
    }
}

@Composable
private fun OrderItem(
    order: Order,
    onMockPay: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = order.orderNo,
                    style = MaterialTheme.typography.titleMedium
                )
                Text(
                    text = order.paymentStatus,
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "金额：¥${order.total}",
                style = MaterialTheme.typography.bodyLarge
            )
            Text(
                text = "状态：${order.fulfillmentStatus}",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (order.paymentStatus == "待支付") {
                Spacer(modifier = Modifier.height(8.dp))
                Button(onClick = onMockPay) {
                    Text("模拟支付")
                }
            }
        }
    }
}
