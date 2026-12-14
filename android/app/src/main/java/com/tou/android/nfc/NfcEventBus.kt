package com.tou.android.nfc

import android.app.PendingIntent
import android.content.Intent
import android.nfc.NdefMessage
import android.nfc.NfcAdapter
import android.nfc.NfcManager
import android.os.Build
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class NfcEventBus @Inject constructor() {

    private val _events = MutableSharedFlow<NfcEvent>(extraBufferCapacity = 1)
    val events: SharedFlow<NfcEvent> = _events

    fun emit(event: NfcEvent) {
        _events.tryEmit(event)
    }

    fun parseToken(intent: Intent): String? {
        val uri = intent.data?.toString()
        if (!uri.isNullOrBlank()) {
            return extractToken(uri)
        }
        if (NfcAdapter.ACTION_NDEF_DISCOVERED == intent.action ||
            NfcAdapter.ACTION_TECH_DISCOVERED == intent.action ||
            NfcAdapter.ACTION_TAG_DISCOVERED == intent.action
        ) {
            val rawMessages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableArrayExtra(NfcAdapter.EXTRA_NDEF_MESSAGES, NdefMessage::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableArrayExtra(NfcAdapter.EXTRA_NDEF_MESSAGES)
            }
            rawMessages?.forEach { raw ->
                val message = raw as? NdefMessage ?: return@forEach
                message.records.forEach { record ->
                    record.toUri()?.toString()?.let { uriString ->
                        extractToken(uriString)?.let { return it }
                    }
                }
            }
        }
        return null
    }

    private fun extractToken(uri: String): String? {
        val regex = Regex("https?://[^/]+/c/([^/?#]+)")
        return regex.find(uri)?.groupValues?.getOrNull(1)
    }
}

sealed class NfcEvent {
    data class CardScanned(val token: String) : NfcEvent()
}
