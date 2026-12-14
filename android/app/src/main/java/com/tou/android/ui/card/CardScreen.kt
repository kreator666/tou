package com.tou.android.ui.card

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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tou.android.domain.model.Card
import com.tou.android.domain.model.CardStatus
import com.tou.android.ui.common.ErrorMessage
import com.tou.android.ui.common.LoadingIndicator

@Composable
fun CardScreen(
    viewModel: CardViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        viewModel.loadCards()
    }

    when (state) {
        is CardUiState.Loading -> LoadingIndicator()
        is CardUiState.Error -> ErrorMessage(
            message = (state as CardUiState.Error).message,
            onRetry = { viewModel.loadCards() }
        )
        is CardUiState.Success -> {
            val cards = (state as CardUiState.Success).cards
            if (cards.isEmpty()) {
                EmptyCards()
            } else {
                CardList(
                    cards = cards,
                    onActivate = { viewModel.activateCard(it.cardId) },
                    onDisable = { viewModel.disableCard(it.cardId) }
                )
            }
        }
    }
}

@Composable
private fun EmptyCards() {
    Column(
        modifier = Modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("还没有实体透卡", style = MaterialTheme.typography.bodyLarge)
        Spacer(modifier = Modifier.height(8.dp))
        Text("下单后可在工坊查看", color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun CardList(
    cards: List<Card>,
    onActivate: (Card) -> Unit,
    onDisable: (Card) -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        items(cards, key = { it.cardId }) { card ->
            CardItem(
                card = card,
                onActivate = { onActivate(card) },
                onDisable = { onDisable(card) }
            )
        }
    }
}

@Composable
private fun CardItem(
    card: Card,
    onActivate: () -> Unit,
    onDisable: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "卡号：${card.cardNo}",
                    style = MaterialTheme.typography.titleMedium
                )
                StatusBadge(status = card.status)
            }
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "绑定名片：${card.boundProfileName ?: "未绑定"}",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.height(8.dp))
            when (card.status) {
                CardStatus.INACTIVE -> {
                    Button(onClick = onActivate) {
                        Text("激活绑定")
                    }
                }
                CardStatus.ACTIVE -> {
                    Button(onClick = onDisable) {
                        Text("挂失")
                    }
                }
                else -> {}
            }
        }
    }
}

@Composable
private fun StatusBadge(status: CardStatus) {
    val (text, color) = when (status) {
        CardStatus.INACTIVE -> "未激活" to Color.Gray
        CardStatus.ACTIVE -> "已激活" to Color(0xFF4CAF50)
        CardStatus.LOST -> "已挂失" to Color(0xFFFF9800)
        CardStatus.DISABLED -> "已停用" to Color(0xFFF44336)
    }
    Text(
        text = text,
        color = color,
        style = MaterialTheme.typography.labelLarge
    )
}
