package com.tou.android.domain.model

enum class DynamicMode {
    CANVAS,
    VIDEO,
    TEMPLATE
}

data class DynamicTextPos(
    val x: Float,
    val y: Float
)

data class DynamicDecoration(
    val id: String,
    val x: Float,
    val y: Float,
    val scale: Float
)

data class DynamicConfig(
    val mode: DynamicMode,
    val videoUrl: String? = null,
    val posterUrl: String? = null,
    val templateId: String? = null,
    val textPos: DynamicTextPos? = null,
    val personPos: DynamicTextPos? = null,
    val showPerson: Boolean = true,
    val decorations: List<DynamicDecoration> = emptyList()
)
