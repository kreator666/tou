package com.tou.android.ui.common

import com.tou.android.BuildConfig

/**
 * 后端返回的媒体地址为相对路径（如 /uploads/202412/xxx.png），
 * 拼接完整 URL 供 Coil/WebView 加载。
 */
fun absoluteMediaUrl(path: String?): String? {
    if (path.isNullOrBlank()) return null
    return if (path.startsWith("http")) path else BuildConfig.API_BASE_URL + path
}
