package com.tou.android.domain.model

data class Profile(
    val profileId: Long,
    val userId: Long,
    val displayName: String,
    val title: String,
    val company: String,
    val bio: String,
    val avatar: String,
    val contacts: List<ContactItem>,
    val visibility: Map<String, VisibilityLevel>,
    val publicToken: String,
    val dynamicConfig: DynamicConfig?,
    val isDefault: Boolean,
    val updatedAt: String
)
