package com.tou.android.domain.model

data class User(
    val userId: Long,
    val phone: String?,
    val email: String?,
    val nickname: String,
    val avatar: String?,
    val themeId: Long?,
    val role: String,
    val status: String
)
