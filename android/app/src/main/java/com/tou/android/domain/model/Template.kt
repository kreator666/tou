package com.tou.android.domain.model

data class Template(
    val templateId: Long,
    val name: String,
    val category: String,
    val themeTag: String,
    val previewUrl: String,
    val status: String
)
