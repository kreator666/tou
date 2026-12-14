package com.tou.android.domain.model

enum class CardStatus {
    INACTIVE,
    ACTIVE,
    LOST,
    DISABLED
}

data class Card(
    val cardId: Long,
    val cardNo: String,
    val publicToken: String,
    val status: CardStatus,
    val batchNo: String?,
    val orderId: Long?,
    val boundProfileName: String?,
    val createdAt: String
)
