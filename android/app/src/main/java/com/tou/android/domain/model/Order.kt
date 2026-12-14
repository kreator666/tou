package com.tou.android.domain.model

data class Order(
    val orderId: Long,
    val orderNo: String,
    val userId: Long,
    val designId: Long,
    val sku: String,
    val qty: Int,
    val amount: String,
    val freight: String,
    val total: String,
    val paymentStatus: String,
    val fulfillmentStatus: String,
    val logisticsNo: String?,
    val rejectReason: String?,
    val createdAt: String,
    val updatedAt: String
)
