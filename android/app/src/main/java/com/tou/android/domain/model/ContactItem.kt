package com.tou.android.domain.model

enum class ContactVisibility {
    PUBLIC,
    CLICK,
    PRIVATE
}

enum class ContactType {
    PHONE,
    EMAIL,
    WECHAT
}

data class ContactItem(
    val type: ContactType,
    val value: String,
    val visibility: ContactVisibility
)
