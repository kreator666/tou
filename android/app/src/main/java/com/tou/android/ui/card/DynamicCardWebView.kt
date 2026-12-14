package com.tou.android.ui.card

import android.annotation.SuppressLint
import android.view.ViewGroup
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.tou.android.BuildConfig

private const val DYNAMIC_CARD_HEIGHT_DP = 360

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun DynamicCardWebView(
    token: String,
    modifier: Modifier = Modifier
) {
    val url = "${BuildConfig.H5_BASE_URL}/c/$token"

    AndroidView(
        factory = { context ->
            WebView(context).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                }
                loadUrl(url)
            }
        },
        update = { webView ->
            val currentUrl = webView.url
            if (currentUrl != url) {
                webView.loadUrl(url)
            }
        },
        modifier = modifier
            .fillMaxWidth()
            .height(DYNAMIC_CARD_HEIGHT_DP.dp)
    )
}
