package app.dhan.spendcapture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/** Receives new SMS, keeps only bank-like senders with money amounts, queues them. */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    if (!CapturePrefs.smsEnabled(context)) return
    val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
    // multipart SMS arrive as several PDUs from the same sender
    parts.groupBy { it.originatingAddress ?: "" }.forEach { (sender, pdus) ->
      val body = pdus.joinToString("") { it.messageBody ?: "" }
      if (sender.isNotEmpty() && Senders.isBank(sender) && Senders.looksFinancial(body)) {
        CaptureStore.get(context).enqueue("sms", sender, null, body, pdus.first().timestampMillis)
      }
    }
  }
}
