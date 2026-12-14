package com.tou.android.domain.model

data class PublicProfile(
    val displayName: String,
    val title: String,
    val company: String,
    val bio: String,
    val avatar: String,
    val contacts: List<ContactItem>
)

data class PublicCard(
    val profile: PublicProfile?,
    val themeToken: String?,
    val animConfig: String?,
    val cardStatus: String?
)
