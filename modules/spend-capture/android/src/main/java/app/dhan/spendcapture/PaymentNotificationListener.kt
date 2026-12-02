package app.dhan.spendcapture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** Reads notifications only from the payment / bank apps the user enabled. */
class PaymentNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) {
    val ctx = applicationContext
    if (!CapturePrefs.notificationsEnabled(ctx)) return
    val pkg = sbn.packageName ?: return
    val allowed = CapturePrefs.packages(ctx)
    val isBankApp = pkg.contains("bank", ignoreCase = true) || pkg.startsWith("com.sbi") || pkg.startsWith("com.csam.icici") || pkg.startsWith("com.snapwork.hdfc") || pkg.startsWith("com.axis")
    if (pkg !in allowed && !isBankApp) return
    if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = sbn.notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
    val body = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: return
    if (!Senders.looksFinancial("${title ?: ""} $body")) return
    CaptureStore.get(ctx).enqueue("notification", pkg, title, body, sbn.postTime)
  }
}
